using System.Collections.Concurrent;
using System.Reflection;

namespace Serenity.Extensions;

/// <summary>
/// The provider of the links that is asked last: it links a record to the dialog of its row type, whose item type is the
/// row identifier, e.g. "Northwind.Order", when the user has the read permission of the row. The client opens the dialog
/// registered for that type, as an entity grid does, when the page has it, else the page of the row by the convention of
/// Serenity, its module and name, with the record in its hash, e.g. "~/Northwind/Order#edit/11077". A row whose page is
/// elsewhere needs a provider of its own.
/// </summary>
/// <param name="rowTypeRegistry">The registry of the row types.</param>
public class DefaultEntityLinkProvider(IRowTypeRegistry rowTypeRegistry) : IEntityLinkProvider
{
    private readonly IRowTypeRegistry rowTypeRegistry = rowTypeRegistry ?? throw new ArgumentNullException(nameof(rowTypeRegistry));
    private readonly ConcurrentDictionary<string, string?> readPermissions = new(StringComparer.Ordinal);
    private Dictionary<string, Type>? byIdentifier;

    /// <inheritdoc/>
    public int Order => int.MaxValue;

    /// <inheritdoc/>
    public void Resolve(IReadOnlyList<EntityReference> references, EntityLink?[] links, IRequestContext context)
    {
        ArgumentNullException.ThrowIfNull(references);
        ArgumentNullException.ThrowIfNull(links);
        ArgumentNullException.ThrowIfNull(context);

        for (var i = 0; i < references.Count; i++)
        {
            var reference = references[i];
            if (links[i] != null || string.IsNullOrEmpty(reference?.EntityId) ||
                GetReadPermission(reference.EntityType) is not string permission ||
                !context.Permissions.HasPermission(permission))
                continue;

            links[i] = new EntityLink
            {
                DialogType = reference.EntityType,
                DialogId = reference.EntityId,
                Url = GetPageUrl(reference)
            };
        }
    }

    /// <summary>
    /// Gets the address of the page of a record by the convention of Serenity: the module and the name of its row, with
    /// the record in the hash, e.g. "~/Northwind/Order#edit/11077" for "Northwind.Order".
    /// </summary>
    /// <param name="reference">The reference of the record.</param>
    protected virtual string? GetPageUrl(EntityReference reference)
    {
        ArgumentNullException.ThrowIfNull(reference);
        if (string.IsNullOrEmpty(reference.EntityId))
            return null;

        return "~/" + reference.EntityType.Replace('.', '/') + "#edit/" + Uri.EscapeDataString(reference.EntityId);
    }

    /// <summary>
    /// Gets the row type of a row identifier, e.g. "Northwind.Order", or null.
    /// </summary>
    /// <param name="entityType">The row identifier.</param>
    protected virtual Type? GetRowType(string entityType)
    {
        byIdentifier ??= rowTypeRegistry.AllRowTypes
            .Where(x => !x.IsAbstract && x.GetConstructor(Type.EmptyTypes) != null)
            .Select(x => (type: x, identifier: ((IRow)Activator.CreateInstance(x)!).Fields.RowIdentifier))
            .GroupBy(x => x.identifier, StringComparer.Ordinal)
            // an identifier of two rows refers to neither of them
            .Where(g => g.Count() == 1)
            .ToDictionary(g => g.Key, g => g.First().type, StringComparer.Ordinal);

        return byIdentifier.TryGetValue(entityType, out var type) ? type : null;
    }

    /// <summary>
    /// Gets the read permission of the row of a row identifier, or null when there is no such row, or it has none, as
    /// the list of a row without a read permission is denied.
    /// </summary>
    /// <param name="entityType">The row identifier.</param>
    protected virtual string? GetReadPermission(string? entityType)
    {
        if (string.IsNullOrEmpty(entityType))
            return null;

        return readPermissions.GetOrAdd(entityType, key =>
            GetRowType(key)?.GetCustomAttribute<ReadPermissionAttribute>(true)?.Permission);
    }
}
