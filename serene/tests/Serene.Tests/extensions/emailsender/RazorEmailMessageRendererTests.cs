using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Razor;
using Microsoft.AspNetCore.Mvc.Rendering;
using Microsoft.AspNetCore.Mvc.ViewEngines;
using Microsoft.AspNetCore.Mvc.ViewFeatures;
using Microsoft.Extensions.DependencyInjection;

namespace Serenity.Extensions;

public class RazorEmailMessageRendererTests
{
    private sealed class ScopedService
    {
    }

    /// <summary>Writes the subject, with a scoped service like the ones that the views of MVC use.</summary>
    private sealed class SubjectView : IRazorViewEngine, IView
    {
        public List<ScopedService> Used { get; } = [];
        public string Path => "EmailMessage";

        public ViewEngineResult GetView(string? executingFilePath, string viewPath, bool isMainPage) =>
            ViewEngineResult.Found(viewPath, this);

        public Task RenderAsync(ViewContext context)
        {
            Used.Add(context.HttpContext.RequestServices.GetRequiredService<ScopedService>());
            return context.Writer.WriteAsync(((EmailMessageModel)context.ViewData.Model!).Subject);
        }

        public ViewEngineResult FindView(ActionContext context, string viewName, bool isMainPage) => throw new NotSupportedException();
        public RazorPageResult FindPage(ActionContext context, string pageName) => throw new NotSupportedException();
        public RazorPageResult GetPage(string executingFilePath, string pagePath) => throw new NotSupportedException();
        public string? GetAbsolutePath(string? executingFilePath, string? pagePath) => throw new NotSupportedException();
    }

    private sealed class NoTempData : ITempDataProvider
    {
        public IDictionary<string, object> LoadTempData(HttpContext context) => new Dictionary<string, object>();
        public void SaveTempData(HttpContext context, IDictionary<string, object> values) { }
    }

    private static ServiceProvider CreateServices(SubjectView view)
    {
        var services = new ServiceCollection();
        services.AddSingleton<IRazorViewEngine>(view);
        services.AddSingleton<ITempDataProvider, NoTempData>();
        services.AddSingleton<IHttpContextAccessor, HttpContextAccessor>();
        services.AddScoped<ScopedService>();
        return services.BuildServiceProvider(validateScopes: true);
    }

    [Fact]
    public void Renders_Outside_A_Request_With_Its_Own_Scope()
    {
        var view = new SubjectView();
        using var services = CreateServices(view);
        var renderer = new RazorEmailMessageRenderer(services, services.GetRequiredService<IHttpContextAccessor>());

        Assert.Equal("first", renderer.Render(new() { Subject = "first" }));
        Assert.Equal("second", renderer.Render(new() { Subject = "second" }));
        Assert.Equal(2, view.Used.Distinct().Count());
    }

    [Fact]
    public void Renders_With_The_Services_Of_The_Request()
    {
        var view = new SubjectView();
        using var services = CreateServices(view);
        using var scope = services.CreateScope();
        var accessor = services.GetRequiredService<IHttpContextAccessor>();
        accessor.HttpContext = new DefaultHttpContext { RequestServices = scope.ServiceProvider };
        var renderer = new RazorEmailMessageRenderer(services, accessor);

        Assert.Equal("first", renderer.Render(new() { Subject = "first" }));
        Assert.Same(scope.ServiceProvider.GetRequiredService<ScopedService>(), Assert.Single(view.Used));
    }
}
