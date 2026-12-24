using System.Collections;
using System.Security.Claims;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;

namespace Serenity.Services;

/// <summary>
/// Behavior for the rows with a <see cref="SharedLocalizationAttribute"/>, whose translations are in the shared
/// <see cref="DataTranslationTable"/>: returns them on retrieve when the request includes the "Localizations" column,
/// saves the ones in <c>SaveRequest.Localizations</c>, and removes them when a record is deleted, unless it is soft deleted.
/// </summary>
/// <param name="userEntityOptions">The options of the user row, for the type of the user ID that changed a translation,
/// or null for an integer ID.</param>
/// <param name="timeProvider">The clock, or null for the system one.</param>
public class SharedLocalizationBehavior(IOptions<UserEntityOptions>? userEntityOptions = null, TimeProvider? timeProvider = null)
    : BaseSaveDeleteBehaviorAsync, ISaveBehaviorSync, IDeleteBehaviorSync, IRetrieveBehaviorSync, IRetrieveBehaviorAsync,
    IImplicitBehavior
{
    private const string LocalizationsColumn = "Localizations";
    private static readonly Regex LanguageIdRegex = new(@"^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$", RegexOptions.CultureInvariant);

    private SharedLocalizationInfo info = null!;
    private Func<IDictionary> dictionaryFactory = null!;

    /// <inheritdoc/>
    public bool ActivateFor(IRow row)
    {
        if (SharedLocalizationInfo.For(row.GetType()) is not { } info)
            return false;

        this.info = info;
        var dictionaryType = typeof(Dictionary<,>).MakeGenericType(typeof(string), row.GetType());
        dictionaryFactory = () => (IDictionary)Activator.CreateInstance(dictionaryType)!;
        return true;
    }

    private static bool WantsLocalizations(IRetrieveRequestHandler handler)
    {
        return handler.Request?.IncludeColumns?.Contains(LocalizationsColumn) == true;
    }

    private object? GetId(IRow row) => info.IdField.AsObject(row);

    /// <inheritdoc/>
    public virtual void OnReturn(IRetrieveRequestHandler handler)
    {
        if (!WantsLocalizations(handler) || GetId(handler.Row) is not { } id)
            return;

        handler.Response.Localizations = ToLocalizations(handler, id, DataTranslationStore.Load(handler.Connection, info, id));
    }

    /// <inheritdoc/>
    public virtual async Task OnReturnAsync(IRetrieveRequestHandler handler, CancellationToken cancellationToken = default)
    {
        if (!WantsLocalizations(handler) || GetId(handler.Row) is not { } id)
            return;

        handler.Response.Localizations = ToLocalizations(handler, id,
            await DataTranslationStore.LoadAsync(handler.Connection, info, id, cancellationToken).ConfigureAwait(false));
    }

    private IDictionary ToLocalizations(IRetrieveRequestHandler handler, object id, List<DataTranslation> translations)
    {
        var dictionary = dictionaryFactory();
        foreach (var translation in translations)
        {
            if (info.FindField(translation.FieldName) is not { } field ||
                !handler.AllowSelectField(field))
                continue;

            if (dictionary[translation.LanguageId] is not IRow localized)
            {
                localized = handler.Row.CreateNew();
                localized.TrackAssignments = true;
                info.IdField.AsObject(localized, id);
                dictionary[translation.LanguageId] = localized;
            }

            field.AsObject(localized, translation.Value);
        }

        return dictionary;
    }

    /// <summary>
    /// Determines whether the field may be edited by the current user for the current operation, like the save handler
    /// does. A translation is only saved for such a field, so that the field permissions can't be bypassed by sending
    /// values under <c>SaveRequest.Localizations</c>.
    /// </summary>
    /// <param name="handler">The save request handler.</param>
    /// <param name="field">The field.</param>
    protected virtual bool IsFieldEditable(ISaveRequestHandler handler, Field field)
    {
        var flag = handler.IsCreate ? FieldFlags.Insertable : FieldFlags.Updatable;
        if ((field.Flags & flag) != flag)
            return false;

        var permission = handler.IsCreate ? field.InsertPermission : field.UpdatePermission;
        return permission is null || handler.Context.Permissions.HasPermission(permission);
    }

    /// <summary>
    /// Gets who changes the translations and when.
    /// </summary>
    /// <param name="handler">The save request handler.</param>
    protected virtual DataTranslationAudit GetAudit(ISaveRequestHandler handler)
    {
        var user = handler.Context.User;
        var username = ((user?.Identity as ClaimsIdentity)?.Actor?.Name ?? user?.Identity?.Name)?.TrimToNull();
        if (username?.Length > DataTranslationTable.UpdateUsernameSize)
            username = username[..DataTranslationTable.UpdateUsernameSize];

        return new DataTranslationAudit((timeProvider ?? TimeProvider.System).GetUtcNow().UtcDateTime,
            ConvertUserId(user.GetAuditIdentifier()), username);
    }

    private object? ConvertUserId(string? userId)
    {
        if (string.IsNullOrEmpty(userId))
            return null;

        var idFieldType = userEntityOptions?.Value?.IdFieldType ?? typeof(Int32Field);
        if (idFieldType == typeof(StringField))
            return userId;
        if (idFieldType == typeof(GuidField))
            return Guid.TryParse(userId, out var guid) ? guid : null;
        if (idFieldType == typeof(Int64Field))
            return long.TryParse(userId, NumberStyles.Integer, CultureInfo.InvariantCulture, out var l) ? l : null;
        return int.TryParse(userId, NumberStyles.Integer, CultureInfo.InvariantCulture, out var i) ? i : null;
    }

    private record PendingTranslation(string FieldName, string LanguageId, string? Value, Field Field);

    /// <summary>
    /// Validates the localizations of the request and gives the translations in it; <paramref name="needsExisting"/> tells
    /// whether one of them is for a field the user can't edit, which is checked against the stored translations.
    /// </summary>
    private List<PendingTranslation> GetPending(ISaveRequestHandler handler, out bool needsExisting)
    {
        needsExisting = false;
        var pending = new List<PendingTranslation>();
        if (handler.Request.Localizations is not { } localizations)
            return pending;

        LocalizationBehavior.ValidateLanguageCount(localizations);

        foreach (DictionaryEntry pair in localizations)
        {
            var languageId = Convert.ToString(pair.Key, CultureInfo.InvariantCulture)?.Trim();
            if (string.IsNullOrEmpty(languageId) || languageId.Length > DataTranslationTable.LanguageIdSize ||
                !LanguageIdRegex.IsMatch(languageId))
                throw new ValidationError("InvalidLocalization", null, string.Format(CultureInfo.InvariantCulture,
                    "'{0}' is not a valid language for a localization!", languageId));

            if (pair.Value is not IRow row)
                throw new ValidationError("InvalidLocalization", null, string.Format(CultureInfo.InvariantCulture,
                    "Localization value for culture '{0}' is not valid!", languageId));

            foreach (var field in row.GetFields())
            {
                if (ReferenceEquals(field, info.IdField) || !row.IsAssigned(field))
                    continue;

                var fieldName = info.GetFieldName(field) ?? throw new ValidationError("CantLocalize", field.Name,
                    string.Format(CultureInfo.InvariantCulture, "{0} field is not localizable!", field.PublicName));

                var value = field.AsObject(row) as string;
                var item = new PendingTranslation(fieldName, languageId, string.IsNullOrWhiteSpace(value) ? null : value, field);
                if (!IsFieldEditable(handler, field))
                    needsExisting = true;

                pending.Add(item);
            }
        }

        return pending;
    }

    private List<PendingTranslation> ApplyPermissions(ISaveRequestHandler handler, List<PendingTranslation> pending,
        List<DataTranslation>? existing)
    {
        var result = new List<PendingTranslation>();
        foreach (var item in pending)
        {
            if (IsFieldEditable(handler, item.Field))
            {
                result.Add(item);
                continue;
            }

            // a field that can't be edited may be sent back as it is, e.g. by a dialog that sends all the fields,
            // but only if the user can see it
            var old = existing?.FirstOrDefault(x => string.Equals(x.FieldName, item.FieldName, StringComparison.OrdinalIgnoreCase) &&
                string.Equals(x.LanguageId, item.LanguageId, StringComparison.OrdinalIgnoreCase))?.Value;
            if (!handler.CanRead(item.Field) || handler.IsNeverSelected(item.Field) ||
                !string.Equals(old.TrimToNull(), item.Value.TrimToNull(), StringComparison.Ordinal))
                throw DataValidation.ReadOnlyError(item.Field, handler.Context.Localizer);
        }

        return result;
    }

    /// <inheritdoc/>
    public virtual void OnAfterSave(ISaveRequestHandler handler)
    {
        var pending = GetPending(handler, out var needsExisting);
        if (pending.Count == 0 || GetId(handler.Row) is not { } id)
            return;

        var connection = handler.UnitOfWork.Connection;
        var existing = needsExisting && !handler.IsCreate ? DataTranslationStore.Load(connection, info, id) : null;
        var audit = GetAudit(handler);
        foreach (var item in ApplyPermissions(handler, pending, existing))
            DataTranslationStore.Set(connection, info, id, item.FieldName, item.LanguageId, item.Value, audit);
    }

    /// <inheritdoc/>
    public override async Task OnAfterSaveAsync(ISaveRequestHandler handler, CancellationToken cancellationToken = default)
    {
        var pending = GetPending(handler, out var needsExisting);
        if (pending.Count == 0 || GetId(handler.Row) is not { } id)
            return;

        var connection = handler.UnitOfWork.Connection;
        var existing = needsExisting && !handler.IsCreate ?
            await DataTranslationStore.LoadAsync(connection, info, id, cancellationToken).ConfigureAwait(false) : null;
        var audit = GetAudit(handler);
        foreach (var item in ApplyPermissions(handler, pending, existing))
            await DataTranslationStore.SetAsync(connection, info, id, item.FieldName, item.LanguageId, item.Value, audit,
                cancellationToken).ConfigureAwait(false);
    }

    /// <inheritdoc/>
    public virtual void OnBeforeDelete(IDeleteRequestHandler handler)
    {
        if (ServiceQueryHelper.UseSoftDelete(handler.Row) || GetId(handler.Row) is not { } id)
            return;

        DataTranslationStore.DeleteAll(handler.UnitOfWork.Connection, info, id);
    }

    /// <inheritdoc/>
    public override async Task OnBeforeDeleteAsync(IDeleteRequestHandler handler, CancellationToken cancellationToken = default)
    {
        if (ServiceQueryHelper.UseSoftDelete(handler.Row) || GetId(handler.Row) is not { } id)
            return;

        await DataTranslationStore.DeleteAllAsync(handler.UnitOfWork.Connection, info, id, cancellationToken).ConfigureAwait(false);
    }
}
