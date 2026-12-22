namespace Serene;

public class ServiceActionTests
{
    /// <summary>The services that can also be called with GET, so they must only read. Think twice before you add one.</summary>
    private static readonly string[] AlsoGet = [
        "Services/Administration/UserPermission/ListPermissionKeys",
        "Services/Administration/UserPermission/ListRolePermissions",
        "Services/Serenity.Demo.BasicSamples/OrdersByShipper",
        "Services/Northwind/Customer/GetNextNumber"
    ];

    [Fact]
    public void Services_Need_Post_And_Say_Who_Can_Call_Them()
    {
        var actions = ServiceActionList.Load(typeof(Startup).Assembly);
        Assert.Contains(actions, x => x.ControllerTypeInfo == typeof(Administration.Endpoints.UserEndpoint));
        Assert.Contains(actions, x => x.ControllerTypeInfo.Assembly == typeof(Serenity.Extensions.Endpoints.UserPreferenceEndpoint).Assembly);

        Assert.Empty(ServiceActionList.FindProblems(actions, AlsoGet));
    }
}
