using Microsoft.Extensions.DependencyInjection;

namespace Serenity.Extensions;

/// <summary>
/// Asks the <see cref="IPasswordChangePolicy"/>s whether a user can change or reset the password in the application.
/// </summary>
public static class PasswordChangePolicyExtensions
{
    /// <summary>The error code of a password change that a policy refuses.</summary>
    public const string PasswordChangeDeniedCode = "PasswordChangeDenied";

    /// <summary>
    /// Gets why a user can't change the password here, from the first policy that refuses it, or null when the user can.
    /// </summary>
    /// <param name="services">The services, with the policies.</param>
    /// <param name="user">The user. Null is not refused.</param>
    /// <returns>The message, or null.</returns>
    public static string? GetPasswordChangeDenial(this IServiceProvider services, IUserDefinition? user)
    {
        ArgumentNullException.ThrowIfNull(services);
        return user == null ? null : services.GetServices<IPasswordChangePolicy>().GetDenial(user);
    }

    /// <summary>
    /// Gets why a user can't change the password here, by the ID of the user, see
    /// <see cref="GetPasswordChangeDenial(IServiceProvider, IUserDefinition?)"/>.
    /// </summary>
    /// <param name="services">The services, with the policies.</param>
    /// <param name="userId">The ID of the user.</param>
    /// <returns>The message, or null.</returns>
    public static string? GetPasswordChangeDenial(this IServiceProvider services, string? userId)
    {
        ArgumentNullException.ThrowIfNull(services);
        if (string.IsNullOrEmpty(userId))
            return null;

        var policies = services.GetServices<IPasswordChangePolicy>().ToArray();
        return policies.Length > 0 && services.GetService<IUserRetrieveService>()?.ById(userId) is { } user ?
            policies.GetDenial(user) : null;
    }

    /// <summary>
    /// Checks that the password of a user can be changed here, e.g. by an administrator.
    /// </summary>
    /// <param name="policies">The policies.</param>
    /// <param name="user">The user.</param>
    /// <param name="field">The name of the field with the password, for the error.</param>
    /// <param name="localizer">The localizer of the message.</param>
    /// <exception cref="ValidationError">A policy refuses it.</exception>
    public static void ValidatePasswordChange(this IEnumerable<IPasswordChangePolicy>? policies, IUserDefinition user, string field,
        ITextLocalizer? localizer)
    {
        ArgumentNullException.ThrowIfNull(user);
        // the message of the policy is for the user
        if (policies.GetDenial(user) != null)
            throw new ValidationError(PasswordChangeDeniedCode, field, ChangePasswordValidationTexts.UserPasswordNotChangeable.ToString(localizer));
    }

    internal static string? GetDenial(this IEnumerable<IPasswordChangePolicy>? policies, IUserDefinition user)
    {
        foreach (var policy in policies ?? [])
            if (policy.GetDenial(user) is string denial)
                return denial;

        return null;
    }
}
