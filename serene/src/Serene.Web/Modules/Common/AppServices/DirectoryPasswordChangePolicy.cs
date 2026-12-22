namespace Serene.AppServices;

/// <summary>
/// Refuses to change the password of a user of the directory here, as <see cref="UserPasswordValidator"/> asks the directory
/// for it, and only keeps a copy for an hour. Without a directory service the copy is the password, which can be changed.
/// </summary>
public class DirectoryPasswordChangePolicy(ITextLocalizer localizer, IDirectoryService? directoryService = null) : IPasswordChangePolicy
{
    public string? GetDenial(IUserDefinition user)
    {
        return directoryService != null && user is UserDefinition { Source: "ldap" } ?
            ChangePasswordValidationTexts.PasswordManagedByDirectory.ToString(localizer) : null;
    }
}
