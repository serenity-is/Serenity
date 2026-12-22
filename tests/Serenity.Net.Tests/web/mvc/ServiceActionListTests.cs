using Microsoft.AspNetCore.Mvc.Controllers;

namespace Serenity.Services;

/// <summary>Tests of the list that the templates check their services with.</summary>
public class ServiceActionListTests
{
    private static readonly IReadOnlyList<ControllerActionDescriptor> Actions = [.. ServiceActionList.Load(typeof(ServiceActionListTests).Assembly)
        .Where(x => x.ControllerTypeInfo == typeof(ServiceActionListClosedEndpoint) || x.ControllerTypeInfo == typeof(ServiceActionListOpenEndpoint))];

    [Fact]
    public void Lists_Only_The_Methods_That_Are_Services()
    {
        // e.g. not DisposeAsync of the base class
        Assert.Equal([
            "Services/ListTest/Closed/Any",
            "Services/ListTest/Closed/Get",
            "Services/ListTest/Closed/GetWithTransaction",
            "Services/ListTest/Closed/Post",
            "Services/ListTest/Open/ForVisitors",
            "Services/ListTest/Open/Forgotten",
            "Services/ListTest/Open/WithPermission"
        ], Actions.Select(x => x.AttributeRouteInfo.Template).Order(StringComparer.Ordinal));
    }

    [Fact]
    public void Finds_Services_That_Answer_Get_Or_Have_No_Access_Attribute()
    {
        var problems = ServiceActionList.FindProblems(Actions,
            ["Services/ListTest/Closed/Get", "Services/ListTest/Closed/GetWithTransaction", "Services/ListTest/Closed/Removed"]);

        Assert.Collection(problems,
            x => Assert.StartsWith("Services/ListTest/Closed/Any (Serenity.Services.ServiceActionListClosedEndpoint.Any) can be called with GET, which", x),
            x => Assert.Matches("^Services/ListTest/Closed/GetWithTransaction .* has a transaction", x),
            x => Assert.Matches("^Services/ListTest/Open/Forgotten .* doesn't say who can call it", x),
            x => Assert.StartsWith("Services/ListTest/Closed/Removed is in the list", x));
    }
}
