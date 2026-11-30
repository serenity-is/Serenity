namespace Serenity.Extensions;

/// <summary>
/// Turns references to records into links that open them, for the types of records it knows, e.g. one that opens the
/// order of an order line on its lines tab. Any number of them can be registered; <see cref="IEntityLinkResolver"/>
/// asks them in their <see cref="Order"/>, and each fills the links that are still missing. The
/// <see cref="DefaultEntityLinkProvider"/>, which opens the dialog of the row type, is asked last.
/// </summary>
public interface IEntityLinkProvider
{
    /// <summary>
    /// Gets the order the provider is asked in, lower first. The default provider has <see cref="int.MaxValue"/>.
    /// </summary>
    int Order => 0;

    /// <summary>
    /// Fills the links of the references that it knows, in the same index of <paramref name="links"/>, leaving the
    /// others as they are. A link that is already filled by a provider before it should be left as it is. It should only
    /// link a record that the user of the context can read.
    /// </summary>
    /// <param name="references">The references, all of them, e.g. the records of a page of a list.</param>
    /// <param name="links">The links of the references, null for the ones that no provider has filled yet.</param>
    /// <param name="context">The request context, for the permissions of the user.</param>
    void Resolve(IReadOnlyList<EntityReference> references, EntityLink?[] links, IRequestContext context);
}
