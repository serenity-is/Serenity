using System.Reflection;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using System.IO;

namespace Serenity.Reporting;

/// <summary>
/// Turns a List call into an Excel or CSV file of the records it returns, when the request has the
/// <see cref="HeaderName"/> header. The List action runs as it is, with its own request type, handler, permissions
/// and filters, so the file has the records that the list shows. A request for all records (a Take of zero), or for
/// more than <see cref="ListExportOptions.MaxRows"/>, is limited to that, and an export that has more is refused. The
/// paging limits of the request handler, e.g. <see cref="RequestHandlerSettings.MaxPageSize"/>, do not apply to an
/// export, as its own limit replaces them.
/// </summary>
/// <remarks>
/// The header has the options of the export in the form of a query string:
/// <list type="bullet">
/// <item><c>format</c>: <c>xlsx</c> or <c>csv</c>, or <c>info</c> to run the List call without returning its
/// records, and get how many records it matches and the limits of the export, see
/// <see cref="ListExportInfoResponse"/>.</item>
/// <item><c>columns</c>: the key of the columns script of the list, e.g. <c>Northwind.Order</c>, whose
/// columns type gives the titles, formats and types of the columns. The user must have the permission of
/// the script. Optional for <c>info</c>.</item>
/// <item><c>fileName</c>: the name of the file, without its extension; optional.</item>
/// <item><c>header</c>: <c>false</c> for a CSV without the line of the titles; optional.</item>
/// <item><c>timeZone</c>: the time zone of the user, e.g. <c>Europe/Istanbul</c>, that the UTC dates of an Excel file are
/// written in; optional. The one of the request is used when it is not given.</item>
/// </list>
/// The columns, in their order, are the <see cref="ListRequest.ExportColumns"/> of the request, or all the columns
/// of the columns type when it has none. The columns whose <see cref="ReadPermissionAttribute"/> the user doesn't have are
/// left out. A column that the columns type does not have, or the user can't read, is an error. They are added to
/// the <see cref="ListRequest.IncludeColumns"/>, and removed from its <see cref="ListRequest.ExcludeColumns"/>. The
/// row of the columns type, see <see cref="BasedOnRowAttribute"/>, must be of the table of the records that the List
/// action returns, when both are known, so that the columns of one list can't read the properties of another.
/// </remarks>
/// <param name="options">The options.</param>
/// <param name="columnsTypes">Finds the columns types by their keys.</param>
/// <param name="permissions">The permission service.</param>
/// <param name="localizer">The text localizer.</param>
public class ListExportFilter(IOptions<ListExportOptions> options, ListExportColumnsTypes columnsTypes,
    IPermissionService permissions, ITextLocalizer localizer) : IAsyncActionFilter
{
    /// <summary>
    /// The name of the header that asks for an export.
    /// </summary>
    public const string HeaderName = "X-Serenity-Export";

    /// <summary>
    /// The key of the number of the records of an export in the items of the HTTP context, e.g. for an audit log.
    /// </summary>
    public const string RowCountItemKey = "Serenity.ListExport.RowCount";

    /// <summary>
    /// The order that <see cref="Serenity.Extensions.DependencyInjection.ReportingServiceCollectionExtensions.AddListExport"/> adds the filter with, so
    /// that it runs after the action filters of zero order, e.g. [JsonRequest], which reads the request of a
    /// service endpoint, and sees the result before them.
    /// </summary>
    public const int FilterOrder = 1000;

    private readonly ListExportOptions options = options?.Value ?? throw new ArgumentNullException(nameof(options));
    private readonly ListExportColumnsTypes columnsTypes = columnsTypes ?? throw new ArgumentNullException(nameof(columnsTypes));
    private readonly IPermissionService permissions = permissions ?? throw new ArgumentNullException(nameof(permissions));
    private readonly ITextLocalizer localizer = localizer ?? throw new ArgumentNullException(nameof(localizer));

    /// <inheritdoc/>
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(next);

        var header = context.HttpContext.Request.Headers[HeaderName].ToString();
        if (string.IsNullOrEmpty(header))
        {
            await next().ConfigureAwait(false);
            return;
        }

        var query = QueryHelpers.ParseQuery(header.StartsWith('?') ? header : "?" + header);
        string Get(string name) => query.TryGetValue(name, out var value) ? value.ToString().Trim() : "";

        var format = Get("format").ToLowerInvariant();
        var info = format == "info";
        if (format != "xlsx" && format != "csv" && !info)
            throw new ValidationError("ListExportFormat", "format", string.Format(CultureInfo.CurrentCulture,
                ListExportTexts.UnknownFormat.ToString(localizer), format));

        var attr = FindAttribute(context.ActionDescriptor);
        if (!options.Enabled || attr?.Enabled == false)
            throw new ValidationError(localizer, "ListExportNotAllowed", ListExportTexts.NotAllowed);

        if (!string.IsNullOrEmpty(options.Permission))
            permissions.ValidatePermission(options.Permission, localizer);
        if (!string.IsNullOrEmpty(attr?.Permission))
            permissions.ValidatePermission(attr.Permission, localizer);

        var columnsKey = Get("columns");
        Type? columnsType = null;
        if (!info || columnsKey.Length > 0)
        {
            columnsType = columnsTypes.Find(columnsKey, out var columnsPermission) ??
                throw new ValidationError("ListExportColumns", "columns", string.Format(CultureInfo.CurrentCulture,
                    ListExportTexts.UnknownColumns.ToString(localizer), columnsKey));
            // the columns of the list are its columns script, which the user must be able to see
            if (columnsPermission != null)
                permissions.ValidatePermission(columnsPermission, localizer);
        }

        var request = context.ActionArguments.Values.OfType<ListRequest>().FirstOrDefault() ??
            throw new ValidationError(localizer, "ListExportNotAList", ListExportTexts.NotAList);

        if (columnsType != null && !IsColumnsOfList(columnsType, context.ActionDescriptor))
            throw new ValidationError("ListExportColumns", "columns", string.Format(CultureInfo.CurrentCulture,
                ListExportTexts.ColumnsOfAnotherList.ToString(localizer), columnsKey));

        var services = context.HttpContext.RequestServices;
        List<ReportColumn>? columns = null;
        if (!info)
        {
            var exportColumns = request.ExportColumns is { Count: > 0 } ? request.ExportColumns : null;
            columns = TabularDataReport.GetColumnListFor(columnsType!, exportColumns, services);
            // the columns that the grid doesn't show to the user, see ReadPermissionAttribute
            var denied = TabularDataReport.GetPropertyItemsFor(columnsType!, services)
                .Where(x => x.Name != null && !string.IsNullOrEmpty(x.ReadPermission) && !permissions.HasPermission(x.ReadPermission))
                .Select(x => x.Name).ToHashSet();
            columns.RemoveAll(x => x.Name != null && denied.Contains(x.Name));
            var unknown = exportColumns?.FirstOrDefault(x => !columns.Any(c => c.Name == x));
            if (unknown != null)
                throw new ValidationError("ListExportColumns", "ExportColumns", string.Format(CultureInfo.CurrentCulture,
                    ListExportTexts.UnknownColumn.ToString(localizer), unknown));
            if (columns.Count == 0)
                throw new ValidationError(localizer, "ListExportColumns", ListExportTexts.NoColumns);
        }

        var maxRows = attr?.MaxRows > 0 ? attr.MaxRows : options.MaxRows;
        if (info)
            PrepareInfoRequest(request);
        else
            PrepareRequest(request, maxRows, columns!);

        var executed = await next().ConfigureAwait(false);
        if (executed.Exception != null && !executed.ExceptionHandled)
            return;

        // an error of the list, or one that a filter of the endpoint turned into a result, is left as it is
        if (executed.Result is ObjectResult { Value: ServiceResponse { Error: not null } })
            return;

        if (executed.Result is not ObjectResult { Value: IListResponse response })
            throw new ValidationError(localizer, "ListExportNotAList", ListExportTexts.NotAList);

        if (info)
        {
            var settings = (context.HttpContext.RequestServices.GetService<IRequestContext>() as IHasHandlerSettings)?
                .HandlerSettings ?? RequestHandlerSettings.Default;
            // the page that the paging limits turn a request for all the records into, see ApplyPagingLimits
            var listRows = settings.DefaultPageSize > 0 ? settings.DefaultPageSize : 0;
            if (settings.MaxPageSize > 0 && (listRows == 0 || listRows > settings.MaxPageSize))
                listRows = settings.MaxPageSize;
            executed.Result = new ObjectResult(new ListExportInfoResponse
            {
                TotalCount = response.TotalCount,
                MaxRows = maxRows > 0 ? maxRows : null,
                MaxListRows = listRows > 0 ? listRows : null,
                Formats = ["xlsx", "csv"]
            });
            return;
        }

        var entities = response.Entities ?? new List<object>();
        if (maxRows > 0 && entities.Count > maxRows)
            throw new ValidationError("ListExportTooManyRows", null, string.Format(CultureInfo.CurrentCulture,
                ListExportTexts.TooManyRows.ToString(localizer), maxRows));

        byte[] bytes;
        string contentType;
        if (format == "xlsx")
        {
            var timeZone = Get("timeZone") is { Length: > 0 } id ? id : request.TimeZone?.Trim();
            if (!string.IsNullOrEmpty(timeZone) && TimeZoneInfo.TryFindSystemTimeZoneById(timeZone, out var zone))
                context.HttpContext.Items[DataReportExcelRenderer.TimeZoneItemKey] = zone;

            bytes = services.GetRequiredService<IExcelExporter>().Export(entities, columns!);
            contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        }
        else
        {
            var csvExporter = services.GetService<ICsvExporter>() ?? new CsvExporter();
            bytes = csvExporter.Export(entities, columns!, new CsvExportOptions
            {
                IncludeHeader = !string.Equals(Get("header"), "false", StringComparison.OrdinalIgnoreCase)
            });
            contentType = "text/csv";
        }

        context.HttpContext.Items[RowCountItemKey] = entities.Count;
        executed.Result = new FileContentResult(bytes, contentType)
        {
            FileDownloadName = GetFileName(Get("fileName"), columnsKey) + "." + format
        };
    }

    /// <summary>
    /// Changes the request of the List call for the export: all the records up to the limit, one more to tell
    /// when there are more, and the columns of the export.
    /// </summary>
    /// <param name="request">The request.</param>
    /// <param name="maxRows">The most rows of the export, zero or less for no limit.</param>
    /// <param name="columns">The columns of the export.</param>
    protected virtual void PrepareRequest(ListRequest request, int maxRows, IReadOnlyList<ReportColumn> columns)
    {
        ArgumentNullException.ThrowIfNull(request);

        // a page that the caller asked for is kept, within the limit
        if (maxRows > 0 && (request.Take <= 0 || request.Take > maxRows))
            request.Take = maxRows == int.MaxValue ? maxRows : maxRows + 1;

        request.ExcludeEntities = false;
        request.ExcludeTotalCount = true;
        request.IncludeMore = false;
        // the limit of the export replaces the paging limits of the handler, which would cut it short
        request.SuppressPagingLimits();

        ArgumentNullException.ThrowIfNull(columns);
        // the columns of the export are read, also the ones a list does not read by default
        foreach (var column in columns)
        {
            if (string.IsNullOrEmpty(column.Name))
                continue;
            (request.IncludeColumns ??= []).Add(column.Name);
            request.ExcludeColumns?.Remove(column.Name);
        }
    }

    /// <summary>
    /// Whether the columns type is of the list that the action returns: the row of the columns type, see
    /// <see cref="BasedOnRowAttribute"/>, and the row of the <see cref="ListResponse{T}"/> of the action are the same
    /// type or have the same table. True when one of them is not known.
    /// </summary>
    /// <param name="columnsType">The columns type.</param>
    /// <param name="descriptor">The descriptor of the action.</param>
    protected virtual bool IsColumnsOfList(Type columnsType, Microsoft.AspNetCore.Mvc.Abstractions.ActionDescriptor descriptor)
    {
        ArgumentNullException.ThrowIfNull(columnsType);

        if (descriptor is not ControllerActionDescriptor action)
            return true;

        return columnsOfList.GetOrAdd((columnsType, action.MethodInfo), key => ColumnsMatch(key.columnsType, key.method));
    }

    private static readonly System.Collections.Concurrent.ConcurrentDictionary<(Type columnsType, MethodInfo method), bool>
        columnsOfList = new();

    private static bool ColumnsMatch(Type columnsType, MethodInfo method)
    {
        var columnsRow = columnsType.GetCustomAttribute<BasedOnRowAttribute>()?.RowType;
        if (columnsRow == null)
            return true;

        var returnType = method.ReturnType;
        while (returnType.IsGenericType && returnType.GetGenericTypeDefinition() is var definition &&
            (definition == typeof(Task<>) || definition == typeof(ValueTask<>) || definition == typeof(ActionResult<>)))
            returnType = returnType.GetGenericArguments()[0];

        // the ListResponse<T> of the action, also when it returns a type that derives from it
        Type? listRow = null;
        for (var type = returnType; type != null && listRow == null; type = type.BaseType)
            if (type.IsGenericType && type.GetGenericTypeDefinition() == typeof(ListResponse<>))
                listRow = type.GetGenericArguments()[0];

        if (listRow == null || !typeof(IRow).IsAssignableFrom(listRow) || listRow.IsAssignableFrom(columnsRow) ||
            columnsRow.IsAssignableFrom(listRow))
            return true;

        if (!typeof(IRow).IsAssignableFrom(columnsRow) || columnsRow.IsAbstract || listRow.IsAbstract)
            return true;

        var columnsTable = TableOf(columnsRow);
        var listTable = TableOf(listRow);
        return columnsTable == null || listTable == null ||
            string.Equals(columnsTable, listTable, StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>The name of the table of a row, without its schema and quotes, e.g. Customers for [dbo].[Customers].</summary>
    private static string? TableOf(Type rowType)
    {
        string? table;
        try
        {
            table = (Activator.CreateInstance(rowType) as IRow)?.Table;
        }
        catch
        {
            return null;
        }

        if (string.IsNullOrWhiteSpace(table))
            return null;

        var name = table.Trim();
        var dot = name.LastIndexOf('.');
        if (dot >= 0)
            name = name[(dot + 1)..];
        return name.Trim().Trim('[', ']', '"', '`').Trim();
    }

    /// <summary>
    /// Changes the request of the List call for <c>format=info</c>: the total count of the records, without the
    /// records, and only their keys.
    /// </summary>
    /// <param name="request">The request.</param>
    protected virtual void PrepareInfoRequest(ListRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);

        request.ExcludeEntities = true;
        request.ExcludeTotalCount = false;
        request.IncludeMore = false;
        request.ColumnSelection = ColumnSelection.KeyOnly;
        request.IncludeColumns = null;
    }

    private static ListExportAttribute? FindAttribute(Microsoft.AspNetCore.Mvc.Abstractions.ActionDescriptor descriptor)
    {
        if (descriptor is not ControllerActionDescriptor action)
            return null;

        return action.MethodInfo.GetCustomAttribute<ListExportAttribute>(inherit: true) ??
            action.ControllerTypeInfo.GetCustomAttribute<ListExportAttribute>(inherit: true);
    }

    /// <summary>
    /// Gets a file name that is safe to use, from the name that the caller asked for, or from the columns key and
    /// the current time when it did not ask for one.
    /// </summary>
    /// <param name="fileName">The name that the caller asked for, without an extension.</param>
    /// <param name="columnsKey">The columns key of the export.</param>
    public static string GetFileName(string? fileName, string? columnsKey)
    {
        // the characters that Windows does not allow, also on a server whose own file names allow them
        var invalid = Path.GetInvalidFileNameChars().Concat(['\\', '/', ':', '*', '?', '<', '>', '|']).ToHashSet();
        var name = new string([.. (fileName ?? "").Where(c => !invalid.Contains(c) && c != '"' && !char.IsControl(c))]).Trim(' ', '.');
        if (name.Length > 100)
            name = name[..100].TrimEnd(' ', '.');

        if (name.Length == 0)
        {
            var key = columnsKey ?? "";
            key = key[(key.LastIndexOf('.') + 1)..];
            name = (key.Length > 0 && key.All(char.IsLetterOrDigit) ? key : "Export") + "_" +
                DateTime.Now.ToString("yyyyMMdd_HHmmss", CultureInfo.InvariantCulture);
        }

        return name;
    }
}
