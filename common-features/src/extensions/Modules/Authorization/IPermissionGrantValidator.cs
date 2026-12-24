namespace Serenity.Extensions;

/// <summary>
/// Checks whether the current user can grant or revoke permissions, by the <see cref="PermissionGrantOptions"/>, and can
/// change the account of a user, which only someone who could have granted all the permissions of the user can, so an
/// administrator can't take over the account of someone with more rights, e.g. by setting its password.
/// </summary>
public interface IPermissionGrantValidator
{
    /// <summary>
    /// Whether the current user is a super admin, who can grant anything and change any account.
    /// </summary>
    bool IsSuperAdmin { get; }

    /// <summary>
    /// Gets why the current user can't grant or revoke a permission, also checking the permissions that it implies, or
    /// null when the user can.
    /// </summary>
    /// <param name="permissionKey">The permission key.</param>
    /// <returns>The reason, or null.</returns>
    PermissionGrantDenial? GetDenial(string permissionKey);

    /// <summary>
    /// Gets which of the permissions the current user can't grant or revoke, and why, see <see cref="GetDenial"/>. Use it
    /// for many permissions, as the default validator reads the permissions of the user once at most for all of them.
    /// </summary>
    /// <param name="permissionKeys">The permission keys.</param>
    /// <returns>The reasons by the permission key, ignoring its case, only of the ones that are denied.</returns>
    IReadOnlyDictionary<string, PermissionGrantDenial> GetDenials(IEnumerable<string> permissionKeys)
    {
        var denials = new Dictionary<string, PermissionGrantDenial>(StringComparer.OrdinalIgnoreCase);
        foreach (var key in (permissionKeys ?? []).Distinct(StringComparer.OrdinalIgnoreCase))
            if (GetDenial(key) is PermissionGrantDenial denial)
                denials[key] = denial;

        return denials;
    }

    /// <summary>
    /// Whether a permission is sensitive: one that is not grantable by anyone who manages permissions, by itself or by a
    /// permission that it implies, which needs the user to confirm the password to grant or revoke (see
    /// <see cref="IElevationHandler"/>), also a super admin.
    /// </summary>
    /// <param name="permissionKey">The permission key.</param>
    bool IsSensitive(string permissionKey);

    /// <summary>
    /// Throws a validation error when the current user can't grant or revoke one of the permissions, or, when one of them
    /// is sensitive (see <see cref="IsSensitive"/>), has not confirmed the password lately, with the "RequiresElevation"
    /// code, which a page handles by asking for the password and calling the service again.
    /// </summary>
    /// <param name="permissionKeys">The permissions that change, e.g. the ones granted to a role and the ones removed. When a
    /// role is given or taken, they are its permissions and its key, e.g. "Role:Board", which its members have.</param>
    void ValidateGrants(IEnumerable<string> permissionKeys);

    /// <summary>
    /// Throws a validation error when one of the permissions is not one that the application lists with its
    /// <see cref="IPermissionKeyLister"/>, e.g. a private one like "ImpersonateAs" that the permission service decides by
    /// itself, a marker like "*", a role key like "Role:Administrators", which would give the permissions of a role without
    /// being a member, or a typo. It applies to super admins too. Only the permissions that are added need it, so ones that
    /// are no longer listed, e.g. of a removed module, can still be removed.
    /// </summary>
    /// <param name="permissionKeys">The permissions that are added, e.g. to a role.</param>
    void ValidateListed(IEnumerable<string> permissionKeys);

    /// <summary>
    /// Gets why the current user can't change the account of a user, e.g. its password, two-factor authentication,
    /// username, email or status, or null when the user can: the account of the current user, or of a user whose
    /// permissions the current user could have granted all.
    /// </summary>
    /// <param name="user">The user whose account it is.</param>
    /// <returns>The reason, or null.</returns>
    PermissionGrantDenial? GetUserDenial(IUserDefinition user);

    /// <summary>
    /// Throws a validation error when the current user can't change the account of a user.
    /// </summary>
    /// <param name="user">The user whose account it is.</param>
    void ValidateUser(IUserDefinition user);
}
