namespace Serenity.Extensions;

/// <summary>
/// Turns references to records into links that open them, with the registered <see cref="IEntityLinkProvider"/>s.
/// </summary>
public interface IEntityLinkResolver
{
    /// <summary>
    /// Gets the links of references, null for a reference that no provider can open, or that the user can't read.
    /// </summary>
    /// <param name="references">The references, e.g. the records of a page of a list, which are resolved together, so that
    /// a provider can load what it needs for all of them at once.</param>
    /// <param name="context">The request context, for the permissions of the user.</param>
    /// <returns>The links, in the order of the references.</returns>
    EntityLink?[] Resolve(IReadOnlyList<EntityReference> references, IRequestContext context);
}
