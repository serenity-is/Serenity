using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Serenity.Extensions.DependencyInjection;

/// <summary>
/// Contains the extension that registers the password hashing of this package.
/// </summary>
public static class PasswordHashingServiceCollectionExtensions
{
    /// <summary>
    /// Registers the <see cref="IPasswordHashService"/>, if there is none, so the passwords are saved with slow hashes that
    /// are hard to guess from. The <see cref="IUserPasswordValidator"/> of the application must check the passwords with
    /// the same service, else the users can't sign in after they change their passwords.
    /// </summary>
    /// <remarks>
    /// "Membership:PasswordHashIterations" in the settings changes how slow the hashes are.
    /// </remarks>
    /// <param name="services">The service collection.</param>
    public static IServiceCollection AddPasswordHashing(this IServiceCollection services)
    {
        ArgumentNullException.ThrowIfNull(services);

        services.AddOptions();
        services.TryAddSingleton<IPasswordHashService, PasswordHashService>();
        return services;
    }
}
