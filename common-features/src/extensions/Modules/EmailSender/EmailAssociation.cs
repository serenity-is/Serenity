namespace Serenity.Extensions;

/// <summary>
/// A record a message is about, e.g. the order of an invoice email, which the email queue keeps so that the emails of
/// the record can be listed, e.g. on a tab of its dialog.
/// </summary>
/// <param name="EntityType">The type of the record, for a row its <see cref="RowFieldsBase.RowIdentifier"/>, e.g.
/// "Northwind.Order".</param>
/// <param name="EntityId">The ID of the record, as text.</param>
public record EmailAssociation(string EntityType, string EntityId)
{
    /// <summary>
    /// An association with the record of a row type with the ID.
    /// </summary>
    /// <typeparam name="TRow">The row type.</typeparam>
    /// <param name="id">The ID of the record.</param>
    public static EmailAssociation For<TRow>(object id) where TRow : class, IRow, new()
    {
        ArgumentNullException.ThrowIfNull(id);
        return new EmailAssociation(new TRow().Fields.RowIdentifier, Convert.ToString(id, CultureInfo.InvariantCulture)!);
    }
}
