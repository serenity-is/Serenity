namespace Serenity.Data;

/// <summary>
/// Lets the users find the records of the entity with the search box of the application, e.g. the one in the sidebar. The
/// records are searched with the list handler of the row, by its quick search fields, for the users who have its read
/// permission. Don't add it to a row whose endpoint has rules that its list handler doesn't have, e.g. another permission,
/// as they don't apply to the search box.
/// This feature is only available in premium app.
/// </summary>
[AttributeUsage(AttributeTargets.Class, AllowMultiple = false)]
public class GlobalSearchAttribute : Attribute
{
    /// <summary>
    /// Gets or sets the property names of a few fields that are shown under the name of a record, to tell it from the others,
    /// e.g. nameof(CustomerCompanyName) and nameof(OrderDate). They are only shown: the records are searched by the fields with
    /// <see cref="QuickSearchAttribute"/>. Up to two of those are shown if none is given.
    /// </summary>
    public string[] DisplayFields { get; set; } = [];

    /// <summary>
    /// Gets or sets the property name of the field that is shown at the end of a record, e.g. the total of an order.
    /// </summary>
    public string? ValueField { get; set; }

    /// <summary>
    /// Gets or sets the CSS classes of the icon of the entity, e.g. "fa fa-shopping-cart", if it should not be the one that
    /// its page has in the navigation.
    /// </summary>
    public string? Icon { get; set; }

    /// <summary>
    /// Gets or sets whether the search box has a command that creates a record, for the users who can, true by default.
    /// </summary>
    public bool CanCreate { get; set; } = true;

    /// <summary>
    /// Gets or sets the address of the page of the entity, which is "~/Module/Name" by default, e.g. "~/Northwind/Order".
    /// </summary>
    public string? Page { get; set; }
}
