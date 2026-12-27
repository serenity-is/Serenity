using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.RateLimiting;
using System.Threading.RateLimiting;

namespace Serenity.Extensions.DependencyInjection;

/// <summary>
/// Adds the limits of the account requests to the ones that the application set before, as there is only one global limiter.
/// It is a class, so that it is registered once when <c>AddAccountRateLimiter</c> is called again.
/// </summary>
internal sealed class AccountRateLimiterSetup : IConfigureOptions<RateLimiterOptions>
{
    public void Configure(RateLimiterOptions options)
    {
        var limiter = PartitionedRateLimiter.Create<HttpContext, string>(AccountRateLimiterServiceCollectionExtensions.GetPartition);
        options.GlobalLimiter = options.GlobalLimiter is { } existing ?
            PartitionedRateLimiter.CreateChained(existing, limiter) : limiter;
        options.OnRejected ??= AccountRateLimiterServiceCollectionExtensions.OnRejected;
    }
}
