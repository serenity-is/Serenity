namespace Serenity.Extensions;

/// <summary>
/// A user definition that has what the password of the user is checked with, see <see cref="BaseUserPasswordValidator{TUserRow}"/>.
/// </summary>
public interface IPasswordUserDefinition : IUserDefinition
{
    /// <summary>The source of the user, see <see cref="UserSources"/>.</summary>
    string? Source { get; }

    /// <summary>The hash of the password.</summary>
    string? PasswordHash { get; }

    /// <summary>The salt of the hash.</summary>
    string? PasswordSalt { get; }

    /// <summary>When the user, and the copy of the password, was last updated from the directory.</summary>
    DateTime? LastDirectoryUpdate { get; }
}
