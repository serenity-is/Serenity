namespace Serenity.Web;

public class HandleAccessDeniedAttributeTests
{
    private static ExceptionContext Run(Exception exception)
    {
        var httpContext = new DefaultHttpContext { RequestServices = new ServiceCollection().BuildServiceProvider() };
        var context = new ExceptionContext(new ActionContext(httpContext, new RouteData(),
            new Microsoft.AspNetCore.Mvc.Abstractions.ActionDescriptor()), [])
        {
            Exception = exception
        };
        new HandleAccessDeniedAttribute().OnException(context);
        return context;
    }

    [Fact]
    public void Answers_A_Lack_Of_Permission_With_403_And_Its_Message()
    {
        var context = Run(new ValidationError("AccessDenied", null, "Not allowed"));

        Assert.True(context.ExceptionHandled);
        var result = Assert.IsType<ContentResult>(context.Result);
        Assert.Equal(403, result.StatusCode);
        Assert.Equal("Not allowed", result.Content);
    }

    [Fact]
    public void Leaves_The_Other_Errors()
    {
        foreach (var exception in new Exception[] { new ValidationError("Required", "Period", "x"), new InvalidOperationException("x") })
        {
            var context = Run(exception);
            Assert.False(context.ExceptionHandled);
            Assert.Null(context.Result);
        }
    }
}
