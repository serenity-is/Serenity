using Microsoft.Extensions.DependencyInjection;

namespace Serenity.Extensions.DependencyInjection;

/// <summary>
/// Dependency injection extensions for the basic services of the accounts
/// </summary>
public static class AccountServiceCollectionExtensions
{
    /// <summary>
    /// Adds the basic services of the accounts that every application needs: the confirmation of sensitive actions
    /// (<c>AddElevationHandler</c>), the hashes of the passwords (<c>AddPasswordHashing</c>) and their rules
    /// (<c>AddPasswordStrengthValidator</c>), who can grant which permissions (<c>AddPermissionGrants</c>), the events of the
    /// accounts with their emails (<c>AddAccountEvents</c>), the page that a user who must change the password is kept to
    /// (<c>AddAccountSetup</c>), and the limit of the account requests from an address (<c>AddAccountRateLimiter</c>).
    /// </summary>
    /// <remarks>
    /// To replace one of the services, register yours before calling this. The methods can also be called one by one instead.
    /// The <see cref="IUserPasswordValidator"/> of the application must check the passwords with the
    /// <see cref="IPasswordHashService"/>, else the users can't sign in after they change their passwords. The rate limiter
    /// needs <c>app.UseRateLimiter()</c>, and sets the global limiter, so call <c>AddRateLimiter</c> after this to set another one.
    /// </remarks>
    /// <param name="services">The service collection.</param>
    public static IServiceCollection AddAccountServices(this IServiceCollection services)
    {
        ArgumentNullException.ThrowIfNull(services);

        services.AddElevationHandler();
        services.AddPasswordHashing();
        services.AddPasswordStrengthValidator();
        services.AddPermissionGrants();
        services.AddAccountEvents();
        services.AddAccountSetup();
        services.AddAccountRateLimiter();
        return services;
    }
}
