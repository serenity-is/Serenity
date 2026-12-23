using Microsoft.AspNetCore.Http;
using Serene.Administration;

namespace Serene.AppServices;

public class UserPasswordValidator(ITwoLevelCache cache, ISqlConnections sqlConnections, IUserRetrieveService userRetriever,
    IPasswordHashService passwordHash,
    ILogger<UserPasswordValidator>? log = null, IDirectoryService? directoryService = null,
    IOptions<PermissionServiceOptions>? permissionOptions = null, IHttpContextAccessor? httpContextAccessor = null,
    IOptions<UserEntityOptions>? userEntityOptions = null)
    : BaseUserPasswordValidator<UserRow>(cache, sqlConnections, userRetriever, passwordHash, log,
        permissionOptions, userEntityOptions, httpContextAccessor)
{
    protected override bool HasDirectory => directoryService != null;

    protected override DirectoryUserInfo? ValidateInDirectory(string username, string password)
    {
        return directoryService?.Validate(username, password) is { } entry ? new()
        {
            Username = entry.Username,
            FirstName = entry.FirstName,
            LastName = entry.LastName,
            Email = entry.Email
        } : null;
    }

    protected override string? GetDefaultEmail(string username)
    {
        return username + "@yourdefaultdomain.com";
    }
}
