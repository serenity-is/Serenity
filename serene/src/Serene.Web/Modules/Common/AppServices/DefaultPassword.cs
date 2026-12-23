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
            DefaultPasswordHelper.IsUsedBy(user, passwordHash, cache);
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

        DefaultPasswordHelper.WarnIfInUse<MyRow>(services, user => MustChange(user, environment,
            services.GetService<IOptions<EnvironmentSettings>>()?.Value, services.GetRequiredService<IPasswordHashService>()));
    }
}
