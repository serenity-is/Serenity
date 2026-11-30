namespace Serenity.Extensions;

public class EntityLinkResolverTests
{
    private static IRequestContext Context(params string[] permissions) =>
        new NullRequestContext().WithPermissions(permissions.Contains);

    private static DefaultEntityLinkProvider Default() =>
        new(new MockRowTypeRegistry(typeof(EntityLinkTestOrderRow), typeof(EntityLinkTestSecretRow)));

    [Fact]
    public void The_Default_Provider_Opens_The_Dialog_Of_The_Row_When_The_User_Can_Read_It()
    {
        var references = new[]
        {
            new EntityReference("Test.EntityLinkTestOrder", "10"),
            new EntityReference("Test.EntityLinkTestSecret", "1"),
            new EntityReference("Test.Unknown", "1"),
            new EntityReference("Test.EntityLinkTestOrder", null)
        };

        var links = new EntityLinkResolver([Default()]).Resolve(references, Context("Test:Orders"));

        Assert.Equal(("Test.EntityLinkTestOrder", (object?)"10"), (links[0]!.DialogType, links[0]!.DialogId));
        // no read permission, no such row, or no ID
        Assert.Null(links[1]);
        Assert.Null(links[2]);
        Assert.Null(links[3]);

        Assert.Null(new EntityLinkResolver([Default()]).Resolve(references, Context())[0]);
    }

    [Fact]
    public void The_Providers_Are_Asked_In_Their_Order_And_The_Default_One_Last()
    {
        var line = new EntityLinkTestLineProvider();
        // registered after the default one, but asked before it
        var links = new EntityLinkResolver([Default(), line]).Resolve([
            new EntityReference("Test.OrderLine", "3"),
            new EntityReference("Test.EntityLinkTestOrder", "10")
        ], Context("Test:Orders"));

        Assert.Equal(("Test.Order", "Lines"), (links[0]!.DialogType, links[0]!.DialogTab));
        Assert.Equal("Test.EntityLinkTestOrder", links[1]!.DialogType);
        Assert.Equal(1, line.Calls);
    }

    [Fact]
    public void The_Providers_Are_Not_Asked_When_Every_Link_Is_Filled()
    {
        var line = new EntityLinkTestLineProvider();
        var other = new EntityLinkTestLineProvider();
        new EntityLinkResolver([line, other]).Resolve([new EntityReference("Test.OrderLine", "3")], Context());

        Assert.Equal((1, 0), (line.Calls, other.Calls));
    }
}
