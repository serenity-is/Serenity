using Microsoft.AspNetCore.Authentication;
using Serene.Membership.Pages;

namespace Serene.Membership;

/// <summary>
/// A GET ends the session only when the browser opens the address as a page.
/// </summary>
public class SignoutTests
{
    /// <remarks>
    /// Without a destination it is a client that isn't a browser, or a browser at an address with http.
    /// </remarks>
    [Theory]
    [InlineData(null, "*/*", true, "POST")]
    [InlineData(null, "application/json", true, "POST")]
    [InlineData("document", "text/html,*/*;q=0.8", true)]
    [InlineData("iframe", "text/html,*/*;q=0.8", true)]
    [InlineData("frame", "text/html,*/*;q=0.8", true)]
    [InlineData("empty", "*/*", true)]
    [InlineData("image", "image/avif,image/webp,*/*;q=0.8", false)]
    [InlineData("style", "text/css,*/*;q=0.1", false)]
    [InlineData("font", "*/*", false)]
    [InlineData("image", null, false)]
    [InlineData(null, null, true)]
    [InlineData(null, "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", true)]
    [InlineData(null, "image/avif,image/webp,*/*;q=0.8", false)]
    [InlineData(null, "text/css,*/*;q=0.1", false)]
    [InlineData(null, "*/*", false)]
    public async Task Ends_The_Session_Only_For_A_Page_Or_A_Script(string? destination, string? accept, bool ends, string method = "GET")
    {
        var signOuts = new SignOuts();
        using var services = new ServiceCollection()
            .AddCaching()
            .AddSingleton<IAuthenticationService>(signOuts)
            .BuildServiceProvider();
        using var page = new AccountPage(services.GetRequiredService<ITwoLevelCache>(), NullTextLocalizer.Instance)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext { RequestServices = services } }
        };
        page.Request.Method = method;
        if (destination != null)
            page.Request.Headers["Sec-Fetch-Dest"] = destination;
        if (accept != null)
            page.Request.Headers.Accept = accept;

        var result = await page.Signout();

        Assert.IsType(ends ? typeof(RedirectResult) : typeof(BadRequestResult), result);
        Assert.Equal(ends ? 1 : 0, signOuts.Count);
    }

    private sealed class SignOuts : IAuthenticationService
    {
        public int Count { get; private set; }

        public Task SignOutAsync(HttpContext context, string? scheme, AuthenticationProperties? properties)
        {
            Count++;
            return Task.CompletedTask;
        }

        public Task<AuthenticateResult> AuthenticateAsync(HttpContext context, string? scheme) => throw new NotSupportedException();
        public Task ChallengeAsync(HttpContext context, string? scheme, AuthenticationProperties? properties) => throw new NotSupportedException();
        public Task ForbidAsync(HttpContext context, string? scheme, AuthenticationProperties? properties) => throw new NotSupportedException();
        public Task SignInAsync(HttpContext context, string? scheme, System.Security.Claims.ClaimsPrincipal principal, AuthenticationProperties? properties) =>
            throw new NotSupportedException();
    }
}
