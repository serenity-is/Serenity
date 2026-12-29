namespace Serenity.Data;

/// <summary>
/// Global settings for entities.
/// </summary>
public static class EntitySettings
{
    private static bool allowFieldNamesInRequests;
    private static readonly AsyncLocal<bool?> localAllowFieldNamesInRequests = new();

    /// <summary>
    /// Gets or sets whether requests can give a field by its column or field name, e.g. <c>customer_name</c>, even
    /// if it has a property, e.g. <c>CustomerName</c>. It is for the criteria, equality filters, sort orders, distinct
    /// fields and the quick search field of the list requests, and for the rows that are read from JSON. Default is
    /// false, so only the property name is accepted for such fields. Turn it on for an application that has stored
    /// criteria, reports or scripts with column names.
    /// </summary>
    /// <remarks>
    /// The permissions and flags of the field are checked in both cases, but your own code that compares the names in
    /// a request with property names would not recognize a column name. This should only be set on application start.
    /// Use <see cref="SetLocalAllowFieldNamesInRequests"/> for unit tests.
    /// </remarks>
    public static bool AllowFieldNamesInRequests
    {
        get => localAllowFieldNamesInRequests.Value ?? allowFieldNamesInRequests;
        set => allowFieldNamesInRequests = value;
    }

    /// <summary>
    /// Sets <see cref="AllowFieldNamesInRequests"/> for the current thread and async context. Useful for unit tests.
    /// </summary>
    /// <param name="value">The value, or null to use the global one.</param>
    /// <returns>The old local value, if any.</returns>
    public static bool? SetLocalAllowFieldNamesInRequests(bool? value)
    {
        var old = localAllowFieldNamesInRequests.Value;
        localAllowFieldNamesInRequests.Value = value;
        return old;
    }
}
