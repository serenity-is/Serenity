namespace Serenity.Extensions;

/// <summary>
/// The values of the source of a user, which tells where the password is checked.
/// </summary>
public static class UserSources
{
    /// <summary>A user that is added in the application.</summary>
    public const string Site = "site";

    /// <summary>A user who signed up.</summary>
    public const string SignUp = "sign";

    /// <summary>A user of a directory, e.g. LDAP. The application only has a copy of the password.</summary>
    public const string Directory = "ldap";
}
