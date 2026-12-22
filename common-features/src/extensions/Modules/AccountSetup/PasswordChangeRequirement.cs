using System.Security.Claims;

namespace Serenity.Extensions;

/// <summary>
/// Requires a user to change the password, e.g. one that an administrator set, before using the application, when the
/// user definition says so (see <see cref="IHasPasswordChangeRequired"/>) and the user signed in with the password. A user
/// who can't change it here, see <see cref="IPasswordChangePolicy"/>, isn't asked to.
/// </summary>
/// <param name="userRetriever">Gives the user definitions.</param>
/// <param name="policies">Tell whether the user can change the password here.</param>
public class PasswordChangeRequirement(IUserRetrieveService userRetriever, IEnumerable<IPasswordChangePolicy>? policies = null)
    : IAccountSetupRequirement
{
    /// <inheritdoc/>
    public virtual int Order => 10;

    /// <inheritdoc/>
    public virtual string SetupUrl => "~/Account/ChangePassword";

    /// <inheritdoc/>
    public virtual bool IsRequired(ClaimsPrincipal user)
    {
        ArgumentNullException.ThrowIfNull(user);
        // a sign-in with an external provider has no password of the application to change
        return string.Equals(user.Identity?.AuthenticationType, "Password", StringComparison.OrdinalIgnoreCase) &&
            userRetriever.GetUserDefinition(user) is { } definition and IHasPasswordChangeRequired { PasswordChangeRequired: true } &&
            policies.GetDenial(definition) == null;
    }

    /// <inheritdoc/>
    public virtual string GetMessage(ITextLocalizer localizer) => AccountSetupTexts.PasswordChangeRequired.ToString(localizer);
}
