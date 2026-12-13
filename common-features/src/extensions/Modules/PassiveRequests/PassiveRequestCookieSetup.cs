using Microsoft.AspNetCore.Authentication.Cookies;

namespace Serenity.Extensions;

/// <summary>
/// Keeps a request that a page makes by itself, see <see cref="PassiveRequestAttribute"/>, from extending the sign-in
/// cookie, after the handler that the application set, if any.
/// </summary>
public class PassiveRequestCookieSetup : IPostConfigureOptions<CookieAuthenticationOptions>
{
    /// <inheritdoc/>
    public void PostConfigure(string? name, CookieAuthenticationOptions options)
    {
        ArgumentNullException.ThrowIfNull(options);

        var events = options.Events ??= new CookieAuthenticationEvents();
        var checkSlidingExpiration = events.OnCheckSlidingExpiration;
        events.OnCheckSlidingExpiration = async context =>
        {
            await checkSlidingExpiration(context).ConfigureAwait(false);
            if (context.HttpContext.IsPassiveRequest())
                context.ShouldRenew = false;
        };
    }
}
