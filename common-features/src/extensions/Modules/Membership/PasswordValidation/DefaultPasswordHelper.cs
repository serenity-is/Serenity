using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Serenity.Extensions;

/// <summary>
/// Finds out whether a user still has the password that the first migration of the templates gives to the admin user.
/// Anyone can read it in the documentation. The application decides who must change it.
/// </summary>
public static class DefaultPasswordHelper
{
    /// <summary>The default password.</summary>
    public const string DefaultPassword = "serenity";

    /// <summary>Gets whether a user has the default password, also if it is set again with another salt.</summary>
    /// <typeparam name="TUserRow">User row type</typeparam>
    /// <param name="user">The user, with the hash, the salt, and the source if the row has it</param>
    /// <param name="passwordHash">The service that checks the password, which takes a while on purpose</param>
    /// <param name="cache">Keeps the answer for the hash of the user, which changes with the password</param>
    public static bool IsUsedBy<TUserRow>(TUserRow user, IPasswordHashService passwordHash, IMemoryCache? cache = null)
        where TUserRow : class, IRow, IPasswordRow
    {
        ArgumentNullException.ThrowIfNull(user);
        ArgumentNullException.ThrowIfNull(passwordHash);

        var hash = user.PasswordHashField[user];

        // the password of a directory user is not of this application
        if (string.IsNullOrEmpty(hash) || (user as IDirectoryUserRow)?.SourceField[user] == UserSources.Directory)
            return false;

        bool verify() => passwordHash.Verify(DefaultPassword, hash, user.PasswordSaltField[user]) != PasswordVerification.Failed;

        return cache?.GetOrCreate("DefaultPassword:" + hash, entry =>
        {
            entry.SlidingExpiration = TimeSpan.FromHours(1);
            return verify();
        }) ?? verify();
    }

    /// <summary>
    /// Logs a warning if the first user, see <see cref="UserEntityOptions.SystemUserId"/>, is active and must change the
    /// default password.
    /// </summary>
    /// <typeparam name="TUserRow">User row type</typeparam>
    /// <param name="services">The services of the application</param>
    /// <param name="mustChange">Tells whether the user, who has the fields that <see cref="IsUsedBy"/> needs, must change
    /// the password</param>
    public static void WarnIfInUse<TUserRow>(IServiceProvider services, Func<TUserRow, bool> mustChange)
        where TUserRow : class, IRow, IIdRow, INameRow, IPasswordRow, new()
    {
        ArgumentNullException.ThrowIfNull(services);
        ArgumentNullException.ThrowIfNull(mustChange);

        var log = services.GetRequiredService<ILoggerFactory>().CreateLogger(typeof(DefaultPasswordHelper));
        try
        {
            if (services.GetRequiredService<IOptions<UserEntityOptions>>().Value.SystemUserId is not { } userId)
                return;

            using var connection = services.GetRequiredService<ISqlConnections>().NewFor<TUserRow>();
            var user = connection.TryById<TUserRow>(userId, query =>
            {
                var row = new TUserRow();
                query.Select(row.NameField!, row.PasswordHashField, row.PasswordSaltField);
                if (row is IDirectoryUserRow directoryUser)
                    query.Select(directoryUser.SourceField);
                if (row is IIsActiveRow isActive)
                    query.Select(isActive.IsActiveField);
            });

            if (user != null && (user is not IIsActiveRow active || active.IsActiveField[user] == 1) && mustChange(user))
                log.LogWarning("The user {username} still has the default password, which is public. Sign in and change it now, " +
                    "before someone else does.", user.NameField!.AsObject(user));
        }
        catch (Exception ex)
        {
            // it is only a warning, the application can start without it
            log.LogError(ex, "Couldn't check whether the default password is in use.");
        }
    }
}
