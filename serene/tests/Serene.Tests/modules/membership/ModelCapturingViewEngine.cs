using Microsoft.AspNetCore.Mvc.Razor;
using Microsoft.AspNetCore.Mvc.Rendering;
using Microsoft.AspNetCore.Mvc.ViewEngines;

namespace Serene.Membership;

/// <summary>A view engine that keeps the models of the views, e.g. of the emails, instead of rendering them.</summary>
internal sealed class ModelCapturingViewEngine : IRazorViewEngine
{
    public List<object?> Models { get; } = [];

    public ViewEngineResult GetView(string? executingFilePath, string viewPath, bool isMainPage) =>
        ViewEngineResult.Found(viewPath, new CapturingView(viewPath, Models));

    public ViewEngineResult FindView(ActionContext context, string viewName, bool isMainPage) => GetView(null, viewName, isMainPage);

    public RazorPageResult FindPage(ActionContext context, string pageName) => new(pageName, []);

    public RazorPageResult GetPage(string? executingFilePath, string pagePath) => new(pagePath, []);

    public string GetAbsolutePath(string? executingFilePath, string pagePath) => pagePath;

    private sealed class CapturingView(string path, List<object?> models) : IView
    {
        public string Path => path;

        public Task RenderAsync(ViewContext context)
        {
            models.Add(context.ViewData.Model);
            return Task.CompletedTask;
        }
    }
}
