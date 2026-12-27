using Microsoft.Extensions.DependencyInjection;

namespace Serenity.Extensions.DependencyInjection;

/// <summary>
/// Dependency injection extensions for the basic services of the accounts
/// </summary>
public static class AccountServiceCollectionExtensions
{
    /// <summary>
    /// Adds the basic services of the accounts that every application needs: the confirmation of sensitive actions
    /// (<c>AddElevationHandler</c>), the password rules (<c>AddPasswordStrengthValidator</c>), who can grant which
    /// permissions (<c>AddPermissionGrants</c>), the events of the accounts with their emails (<c>AddAccountEvents</c>), and the
    /// page that a user who must change the password is kept to (<c>AddAccountSetup</c>).
    /// </summary>
    /// <remarks>
    /// To replace one of the services, register yours before calling this. The methods can also be called one by one instead.
    /// It does not include what an application chooses, or has to match, e.g. <c>AddPasswordHashing</c>, which the
    /// <see cref="IUserPasswordValidator"/> of the application must use too, and <c>AddAccountRateLimiter</c>, which needs
    /// <c>app.UseRateLimiter()</c>.
    /// </remarks>
    /// <param name="services">The service collection.</param>
    public static IServiceCollection AddAccountServices(this IServiceCollection services)
    {
        ArgumentNullException.ThrowIfNull(services);

        services.AddElevationHandler();
        services.AddPasswordStrengthValidator();
        services.AddPermissionGrants();
        services.AddAccountEvents();
        services.AddAccountSetup();
        return services;
    }
}
