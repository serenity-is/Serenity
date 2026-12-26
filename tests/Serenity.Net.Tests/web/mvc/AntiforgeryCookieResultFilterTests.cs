namespace Serenity.Services;

public class AntiforgeryCookieResultFilterTests
{
    private static ResultExecutingContext CreateContext(IActionResult result, DefaultHttpContext httpContext)
    {
        var actionContext = new ActionContext(httpContext, new RouteData(), new ActionDescriptor());
        return new ResultExecutingContext(actionContext, [], result, new object());
    }

    [Fact]
    public void OnResultExecuting_Appends_Csrf_Cookie_For_ViewResult()
    {
        var antiforgery = new MockAntiforgery();
        var filter = new AntiforgeryCookieResultFilterAttribute(antiforgery);
        var httpContext = new DefaultHttpContext();
        var context = CreateContext(new ViewResult(), httpContext);

        filter.OnResultExecuting(context);

        Assert.Equal(1, antiforgery.GetAndStoreTokensCalls);
        Assert.Contains("CSRF-TOKEN", httpContext.Response.Headers.SetCookie.ToString());
    }

    [Theory]
    [InlineData("https", true)]
    [InlineData("http", false)]
    public void OnResultExecuting_Sends_The_Cookie_Only_Over_Https_For_A_Https_Request(string scheme, bool secure)
    {
        var filter = new AntiforgeryCookieResultFilterAttribute(new MockAntiforgery());
        var httpContext = new DefaultHttpContext();
        httpContext.Request.Scheme = scheme;

        filter.OnResultExecuting(CreateContext(new ViewResult(), httpContext));

        Assert.Equal(secure, httpContext.Response.Headers.SetCookie.ToString()
            .Contains("; secure", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public void OnResultExecuting_Does_Nothing_For_Non_ViewResult()
    {
        var antiforgery = new MockAntiforgery();
        var filter = new AntiforgeryCookieResultFilterAttribute(antiforgery);
        var httpContext = new DefaultHttpContext();
        var context = CreateContext(new OkResult(), httpContext);

        filter.OnResultExecuting(context);

        Assert.Equal(0, antiforgery.GetAndStoreTokensCalls);
        Assert.Empty(httpContext.Response.Headers.SetCookie.ToString());
    }
}
