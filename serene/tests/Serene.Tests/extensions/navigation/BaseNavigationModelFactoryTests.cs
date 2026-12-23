using Serenity.Navigation;
using System.Security.Claims;

namespace Serenity.Extensions;

public class BaseNavigationModelFactoryTests
{
    private const string GroupKey = "BaseNavigationModelFactoryTests";

    private static string? ToAbsolute(string? url) => url != null && url.StartsWith("~/", StringComparison.Ordinal) ? url[1..] : url;

    private static NavigationItem Link(string path, string url) => new() { FullPath = path, Url = url };

    private static NavigationItem Menu(string path, params NavigationItem[] children)
    {
        var menu = new NavigationItem { FullPath = path };
        foreach (var child in children)
        {
            child.Parent = menu;
            menu.Children.Add(child);
        }
        return menu;
    }

    private static readonly NavigationItem[] Items =
    [
        Link("Dashboard", "~/"),
        Menu("Meeting",
            Link("Meeting/Meetings", "~/Meeting/Meeting"),
            Link("Meeting/Setup", "~/Meeting/Setup")),
        Menu("Work Log",
            Link("Work Log/Setup", "~/WorkLog/Setup"),
            Link("Work Log/Setup Old", "~/WorkLog/Setup/old"),
            Link("Work Log/Report", "~/WorkLog/Report?x=1"))
    ];

    [Theory]
    [InlineData("/Meeting/Meeting", "Meeting/Meetings")]
    [InlineData("/meeting/setup/", "Meeting/Setup")]
    [InlineData("/", "Dashboard")]
    [InlineData("/WorkLog/Report?x=1", "Work Log/Report")]
    public void Finds_The_Link_Of_The_Page(string currentUrl, string expected)
    {
        Assert.Equal(expected, BaseNavigationModelFactory.FindActiveItem(Items, currentUrl, ToAbsolute)?.FullPath);
    }

    [Theory]
    [InlineData("/Meeting/Setup/locations", "Meeting/Setup")]
    [InlineData("/Meeting/Setup/locations?x=1", "Meeting/Setup")]
    [InlineData("/WorkLog/Setup/old/more", "Work Log/Setup Old")]
    [InlineData("/WorkLog/Setup/customers", "Work Log/Setup")]
    public void Finds_The_Link_Of_The_Page_That_The_Address_Is_A_Part_Of_E_g_A_Tab(string currentUrl, string expected)
    {
        Assert.Equal(expected, BaseNavigationModelFactory.FindActiveItem(Items, currentUrl, ToAbsolute)?.FullPath);
    }

    [Theory]
    [InlineData("/Northwind/Order")]
    [InlineData("/Meeting/Setupx")]
    [InlineData("/WorkLog/Report/1")]
    public void Finds_None_For_Another_Page_Not_Even_The_Home_Page(string currentUrl)
    {
        Assert.Null(BaseNavigationModelFactory.FindActiveItem(Items, currentUrl, ToAbsolute));
    }

    [Fact]
    public void Active_Path_Has_The_Active_Item_And_The_Ones_Above_It()
    {
        var model = new DefaultNavigationModel { ActiveItem = Items[1].Children[1] };
        Assert.Equal(["Meeting/Setup", "Meeting"], ((INavigationModel)model).ActivePath.Select(x => x.FullPath));

        model.ActiveItem = Items[0];
        Assert.Equal(["Dashboard"], ((INavigationModel)model).ActivePath.Select(x => x.FullPath));

        model.ActiveItem = null;
        Assert.Empty(((INavigationModel)model).ActivePath);
    }

    private sealed class TestUserAccessor : IUserAccessor
    {
        public ClaimsPrincipal? User { get; set; }
    }

    private sealed class TestFactory(ITwoLevelCache cache, IHttpContextAccessor httpContextAccessor, IUserAccessor userAccessor)
        : BaseNavigationModelFactory(cache, httpContextAccessor, new MockPermissions(_ => true), new ServiceCollection().BuildServiceProvider(),
            new MockTypeSource(), userAccessor)
    {
        public int Loaded { get; private set; }

        protected override string GetCacheGroupKey() => GroupKey;

        protected override List<NavigationItem> GetNavigationItems()
        {
            Loaded++;
            return [.. Items];
        }
    }

    [Fact]
    public void Items_Are_Kept_For_Each_User_Until_The_Permissions_Or_The_Items_Change()
    {
        using var services = new ServiceCollection().AddCaching().BuildServiceProvider();
        var cache = services.GetRequiredService<ITwoLevelCache>();
        var request = new DefaultHttpContext();
        request.Request.PathBase = "/app";
        request.Request.Path = "/Meeting/Setup/locations";
        var user = new TestUserAccessor();
        var factory = new TestFactory(cache, new MockHttpContextAccessor { HttpContext = request }, user);

        // in a virtual directory too
        Assert.Equal("Meeting/Setup", factory.Create().ActiveItem?.FullPath);
        request.Request.Path = "/";
        var model = factory.Create();
        Assert.Equal("Dashboard", model.ActiveItem?.FullPath);
        Assert.Equal(Items, model.Items);
        Assert.Equal(1, factory.Loaded);

        user.User = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, "5")], "test"));
        factory.Create();
        factory.Create();
        Assert.Equal(2, factory.Loaded);

        cache.ExpireGroupItems(GroupKey);
        factory.Create();
        Assert.Equal(3, factory.Loaded);

        cache.ExpireGroupItems(NavigationCaching.ItemsGroupKey);
        factory.Create();
        Assert.Equal(4, factory.Loaded);
    }
}
