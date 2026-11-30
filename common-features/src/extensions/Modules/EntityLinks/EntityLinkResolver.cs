namespace Serenity.Extensions;

/// <summary>
/// The default <see cref="IEntityLinkResolver"/>, which asks the providers in their order, each filling the links that
/// are still missing.
/// </summary>
/// <param name="providers">The providers.</param>
public class EntityLinkResolver(IEnumerable<IEntityLinkProvider> providers) : IEntityLinkResolver
{
    private readonly IEntityLinkProvider[] providers = [.. (providers ?? throw new ArgumentNullException(nameof(providers)))
        .Select((provider, index) => (provider, index))
        // the ones with the same order in their registration order
        .OrderBy(x => x.provider.Order).ThenBy(x => x.index)
        .Select(x => x.provider)];

    /// <inheritdoc/>
    public EntityLink?[] Resolve(IReadOnlyList<EntityReference> references, IRequestContext context)
    {
        ArgumentNullException.ThrowIfNull(references);
        ArgumentNullException.ThrowIfNull(context);

        var links = new EntityLink?[references.Count];
        foreach (var provider in providers)
        {
            if (links.All(x => x != null))
                break;

            provider.Resolve(references, links, context);
        }

        return links;
    }
}
