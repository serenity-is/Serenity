namespace Serenity.Extensions;

/// <summary>
/// What a directory, e.g. LDAP, knows about a user, see <see cref="BaseUserPasswordValidator{TUserRow}"/>.
/// </summary>
public class DirectoryUserInfo
{
    /// <summary>The username, as it is written in the directory.</summary>
    public string? Username { get; set; }

    /// <summary>The first name.</summary>
    public string? FirstName { get; set; }

    /// <summary>The last name.</summary>
    public string? LastName { get; set; }

    /// <summary>The email address.</summary>
    public string? Email { get; set; }
}
