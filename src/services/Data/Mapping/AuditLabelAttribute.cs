namespace Serenity.Data.Mapping;

/// <summary>
/// Names the fields that tell a record in the audit log, when its name field doesn't, or it has none, e.g. the product
/// of a line of an order: <c>[AuditLabel(nameof(ProductID))]</c>. The values of the fields are joined in their order. A
/// foreign key is shown with the name of the record it refers to. The fields should be table fields, which are there
/// when a record is updated or deleted; another field is used only when the saved record has its value.
/// </summary>
/// <param name="fields">The property names of the fields.</param>
[AttributeUsage(AttributeTargets.Class, AllowMultiple = false)]
public class AuditLabelAttribute(params string[] fields) : Attribute
{
    /// <summary>
    /// Gets the property names of the fields.
    /// </summary>
    public string[] Fields { get; } = fields ?? throw new ArgumentNullException(nameof(fields));
}
