using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using MyRow = Serene.Administration.UserRow;

namespace Serene.AppServices;

/// <summary>
/// The password that the first migration gives to the admin user. Anyone can read it in the documentation, so a user who
/// has it must change it when signing in, other than in development,
/// and not on the public demo, whose password is meant to be known.
/// </summary>
public static class DefaultPassword
{
    private const string Value = "serenity";

    /// <summary>Gets whether the user must change the password, as it is the default one.</summary>
    /// <param name="user">The user, with the source, the hash and the salt.</param>
    /// <param name="environment">The environment of the application. Without it, no change is required.</param>
    /// <param name="settings">The settings, which tell whether it is the public demo.</param>
    /// <param name="passwordHash">The service that checks the password, which takes a while on purpose.</param>
    /// <param name="cache">Keeps the answer for the hash of the user, which changes with the password.</param>
    public static bool MustChange(MyRow user, IHostEnvironment? environment, EnvironmentSettings? settings,
        IPasswordHashService passwordHash,
        IMemoryCache? cache = null)
    {
        return environment?.IsDevelopment() == false && settings?.IsPublicDemo != true &&
            IsUsedBy(user, passwordHash, cache);
    }

    /// <summary>Gets whether the user has the default password, also if it is set again with another salt.</summary>
    /// <param name="user">The user, with the source, the hash and the salt.</param>
    /// <param name="passwordHash">The service that checks the password, which takes a while on purpose.</param>
    /// <param name="cache">Keeps the answer for the hash of the user, which changes with the password.</param>
    public static bool IsUsedBy(MyRow user, IPasswordHashService passwordHash,
        IMemoryCache? cache = null)
    {
        ArgumentNullException.ThrowIfNull(passwordHash);

        // the password of a directory user is not of this application
        if (user.Source == "ldap" || string.IsNullOrEmpty(user.PasswordHash))
            return false;

        bool verify() => passwordHash.Verify(Value, user.PasswordHash, user.PasswordSalt) != PasswordVerification.Failed;

        return cache?.GetOrCreate("DefaultPassword:" + user.PasswordHash, entry =>
        {
            entry.SlidingExpiration = TimeSpan.FromHours(1);
            return verify();
        }) ?? verify();
    }

    /// <summary>
    /// Logs a warning if the first user, e.g. the admin, still has the default password while it must be changed.
    /// </summary>
    /// <param name="services">The services of the application.</param>
    public static void WarnIfInUse(IServiceProvider services)
    {
        var environment = services.GetRequiredService<IHostEnvironment>();
        if (environment.IsDevelopment())
            return;

        var log = services.GetRequiredService<ILoggerFactory>().CreateLogger(typeof(DefaultPassword));
        try
        {
            var fld = MyRow.Fields;
            var passwordHash = services.GetRequiredService<IPasswordHashService>();
            var userId = services.GetRequiredService<IOptions<UserEntityOptions>>().Value.SystemUserId;
            using var connection = services.GetRequiredService<ISqlConnections>().NewFor<MyRow>();
            var user = userId is null ? null : connection.TryById<MyRow>(userId, query => query
                .Select(fld.Username, fld.Source, fld.IsActive, fld.PasswordHash, fld.PasswordSalt));

            if (user?.IsActive == 1 && MustChange(user, environment, services.GetService<IOptions<EnvironmentSettings>>()?.Value, passwordHash))
                log.LogWarning("The user {username} still has the default password, which is public. Sign in and change it now, " +
                    "before someone else does.", user.Username);
        }
        catch (Exception ex)
        {
            // it is only a warning, the application can start without it
            log.LogError(ex, "Couldn't check whether the default password is in use.");
        }
    }
}
