namespace Serenity.Extensions;

/// <summary>
/// A user row that can have the users of a directory, e.g. LDAP, see <see cref="BaseUserPasswordValidator{TUserRow}"/>.
/// </summary>
public interface IDirectoryUserRow
{
    /// <summary>The field for the source of the user, see <see cref="UserSources"/>.</summary>
    StringField SourceField { get; }

    /// <summary>The field for the time when the user was last updated from the directory.</summary>
    DateTimeField LastDirectoryUpdateField { get; }
}
