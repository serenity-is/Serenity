namespace Serenity.Extensions;

/// <summary>Links a line to its order, like an application links a detail record to its master.</summary>
internal sealed class EntityLinkTestLineProvider : IEntityLinkProvider
{
    public int Order => -1;

    public int Calls { get; private set; }

    public void Resolve(IReadOnlyList<EntityReference> references, EntityLink?[] links, IRequestContext context)
    {
        Calls++;
        for (var i = 0; i < references.Count; i++)
        {
            if (links[i] == null && references[i].EntityType == "Test.OrderLine")
                links[i] = new EntityLink { DialogType = "Test.Order", DialogId = 10, DialogTab = "Lines" };
        }
    }
}
