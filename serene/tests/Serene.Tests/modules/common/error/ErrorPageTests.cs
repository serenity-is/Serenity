using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc.Routing;
using Serene.Common.Pages;
using System.Reflection;

namespace Serene.Common;

public class ErrorPageTests
{
    private static ErrorPage CreatePage(Exception? exception)
    {
        var context = new DefaultHttpContext();
        if (exception != null)
            context.Features.Set<IExceptionHandlerFeature>(new ExceptionHandlerFeature { Error = exception });
        return new ErrorPage { ControllerContext = new ControllerContext { HttpContext = context } };
    }

    [Fact]
    public void Shows_The_Error_View_For_A_Request_That_Failed()
    {
        var page = CreatePage(new InvalidOperationException());

        var result = Assert.IsType<ViewResult>(page.Index());

        Assert.Equal("~/Views/Shared/Error.cshtml", result.ViewName);
        Assert.Equal(StatusCodes.Status500InternalServerError, page.Response.StatusCode);
    }

    [Fact]
    public void Is_Not_Found_When_Nothing_Failed()
    {
        Assert.IsType<NotFoundResult>(CreatePage(null).Index());
    }

    [Fact]
    public void Has_The_Address_Of_The_Exception_Handler_And_Accepts_Every_Method()
    {
        var action = typeof(ErrorPage).GetMethod(nameof(ErrorPage.Index))!;

        Assert.Equal("Home/Error", action.GetCustomAttribute<RouteAttribute>()?.Template);
        Assert.Empty(action.GetCustomAttributes().OfType<IActionHttpMethodProvider>());
        Assert.NotNull(action.GetCustomAttribute<IgnoreAntiforgeryTokenAttribute>());
    }
}
