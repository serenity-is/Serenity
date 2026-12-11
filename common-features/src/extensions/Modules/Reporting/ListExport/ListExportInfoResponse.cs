namespace Serenity.Reporting;

/// <summary>
/// The answer of <see cref="ListExportFilter"/> to a request with <c>format=info</c> in its header: how many records
/// the list request matches, and the limits that apply to exporting them. The List call runs without returning its
/// records, so the count has the filters, permissions and handler of the list.
/// </summary>
public class ListExportInfoResponse : ServiceResponse
{
    /// <summary>
    /// The number of records that the list request matches.
    /// </summary>
    public int TotalCount { get; set; }

    /// <summary>
    /// The most records that an Excel or CSV file of the list can have, see <see cref="ListExportOptions.MaxRows"/>
    /// and <see cref="ListExportAttribute.MaxRows"/>, or null when there is no limit.
    /// </summary>
    public int? MaxRows { get; set; }

    /// <summary>
    /// The most records that a List call for all the records (a take of zero) returns, by the
    /// <see cref="RequestHandlerSettings.DefaultPageSize"/> and <see cref="RequestHandlerSettings.MaxPageSize"/> of the
    /// request context, or null when there is no limit. It limits the exports that read the records with List calls,
    /// e.g. a PDF or a file that the browser writes, and not the ones of the filter. A handler that overrides its
    /// settings may return fewer, which the <see cref="ListResponse{T}.Take"/> of its response tells.
    /// </summary>
    public int? MaxListRows { get; set; }

    /// <summary>
    /// The formats that the filter writes, e.g. <c>xlsx</c> and <c>csv</c>.
    /// </summary>
    public List<string> Formats { get; set; } = [];
}
