using System.Security.Claims;

namespace Serenity.Extensions;

/// <summary>
/// The link of the my account page to the page that changes the password, or sets one for a user who has none, e.g. one
/// who signs in with an external provider, see <see cref="IHasPassword"/>. It has no address for a user who can't change it
/// here, see <see cref="IPasswordChangePolicy"/>, only the reason.
/// </summary>
/// <param name="userRetriever">Gives the user definitions.</param>
/// <param name="localizer">The localizer of the texts.</param>
/// <param name="policies">Tell whether the user can change the password here.</param>
public class PasswordMyAccountLinkProvider(IUserRetrieveService userRetriever, ITextLocalizer localizer,
    IEnumerable<IPasswordChangePolicy>? policies = null) : IMyAccountLinkProvider
{
    /// <inheritdoc/>
    public virtual IEnumerable<MyAccountLink> GetLinks(ClaimsPrincipal user)
    {
        ArgumentNullException.ThrowIfNull(user);
        var definition = userRetriever.GetUserDefinition(user);
        var denial = definition == null ? null : policies.GetDenial(definition);
        var hasPassword = definition is not IHasPassword { HasPassword: false };
        var changeRequired = denial == null && definition is IHasPasswordChangeRequired { PasswordChangeRequired: true };
        yield return new MyAccountLink
        {
            Key = "Password",
            Order = 10,
            Icon = "fa fa-key",
            Title = MyAccountTexts.PasswordTitle.ToString(localizer),
            Description = denial ?? (hasPassword ? MyAccountTexts.ChangePasswordDescription : MyAccountTexts.SetPasswordDescription)
                .ToString(localizer),
            // the page sets a password for a user who has none
            Url = denial == null ? "~/Account/ChangePassword" : null,
            State = changeRequired ? MyAccountLinkState.Warning : MyAccountLinkState.None,
            StateText = changeRequired ? MyAccountTexts.ChangePasswordRequired.ToString(localizer) : null
        };
    }
}
