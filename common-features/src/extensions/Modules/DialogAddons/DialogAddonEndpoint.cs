namespace Serenity.Extensions.Endpoints;

/// <summary>
/// Gives the addons of the dialogs of an entity type from the registered <see cref="IDialogAddonProvider"/>s, for
/// the signed-in user.
/// </summary>
[Route("Services/Extensions/DialogAddon/[action]")]
[ServiceAuthorize]
public class DialogAddonEndpoint : ServiceEndpoint
{
    /// <summary>
    /// Lists the addons of the dialogs of an entity type, in their order. A key that two providers give is taken
    /// from the first one.
    /// </summary>
    /// <param name="request">The request.</param>
    /// <param name="providers">The providers.</param>
    /// <param name="context">The request context.</param>
    [HttpPost]
    public DialogAddonListResponse List(DialogAddonListRequest request,
        [FromServices] IEnumerable<IDialogAddonProvider> providers, [FromServices] IRequestContext context)
    {
        ArgumentNullException.ThrowIfNull(request);
        ArgumentNullException.ThrowIfNull(providers);
        ArgumentNullException.ThrowIfNull(context);

        var response = new DialogAddonListResponse();
        if (string.IsNullOrEmpty(request.EntityType))
            return response;

        var keys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var addon in providers.SelectMany(x => x.GetAddons(request.EntityType, context) ?? []))
            if (addon != null && keys.Add(addon.Key ?? ""))
                response.Addons.Add(addon);

        response.Addons = [.. response.Addons.OrderBy(x => x.Order)];
        return response;
    }
}
