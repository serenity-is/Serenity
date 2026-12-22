using Microsoft.Extensions.Hosting;
using MyRow = Serene.Administration.UserRow;

namespace Serene.AppServices;

public class UserRetrieveService(ITwoLevelCache cache, ISqlConnections sqlConnections,
    IHostEnvironment? environment = null, IOptions<EnvironmentSettings>? environmentSettings = null,
    IPasswordHashService? passwordHash = null)
    : BaseUserRetrieveService<MyRow>(cache, sqlConnections)
{
    private readonly IPasswordHashService passwordHash = passwordHash ?? new PasswordHashService();
    private readonly Microsoft.Extensions.Caching.Memory.IMemoryCache memoryCache = cache.Memory;

    protected override UserDefinition ToUserDefinition(MyRow user)
    {
        return new UserDefinition
        {
            UserId = user.UserId!.Value,
            Username = user.Username!,
            Email = user.Email!,
            UserImage = user.UserImage,
            DisplayName = user.DisplayName!,
            IsActive = user.IsActive!.Value,
            Source = user.Source!,
            PasswordHash = user.PasswordHash,
            PasswordSalt = user.PasswordSalt,
            UpdateDate = user.UpdateDate,
            LastDirectoryUpdate = user.LastDirectoryUpdate,
            HasDefaultPassword = new(() => DefaultPassword.MustChange(user, environment, environmentSettings?.Value, passwordHash, memoryCache))
        };
    }
}