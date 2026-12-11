namespace Serenity.Reporting;

/// <summary>
/// Changes how <see cref="ListExportFilter"/> exports the List calls of an endpoint or of one of its actions, e.g.
/// <c>[ListExport(false)]</c> to not allow it, or <c>[ListExport(Permission = "Northwind:Export")]</c> to require
/// a permission for it. One on an action is used instead of one on its endpoint.
/// </summary>
/// <param name="enabled">Whether the List calls can be exported.</param>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, AllowMultiple = false, Inherited = true)]
public sealed class ListExportAttribute(bool enabled = true) : Attribute
{
    /// <summary>
    /// Whether the List calls can be exported.
    /// </summary>
    public bool Enabled { get; } = enabled;

    /// <summary>
    /// A permission that an export requires, in addition to the ones of the List call and of its columns.
    /// </summary>
    public string? Permission { get; set; }

    /// <summary>
    /// The most rows an export can have, instead of <see cref="ListExportOptions.MaxRows"/>. Zero, the default,
    /// uses the options.
    /// </summary>
    public int MaxRows { get; set; }
}
