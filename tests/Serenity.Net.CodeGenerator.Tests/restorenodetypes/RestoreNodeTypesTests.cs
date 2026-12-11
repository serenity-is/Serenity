namespace Serenity.CodeGenerator;

public partial class RestoreNodeTypesTests
{
    [Fact]
    public void UsesPackageIdFromPackageJson()
    {
        var fileSystem = new MockFileSystem();
        var task = new RestoreNodeTypesTask(fileSystem)
        {
            FolderNames = "test.lib"
        };
        fileSystem.AddFile("package.json", """"
            {
              "name": "host",
              "dependencies": {
              }
            }
            """");
        fileSystem.AddFile("node_modules/.dotnet/test.lib/package.dotnet.json", """"
            {
              "name": "my-test-lib"
            }
            """");

        task.Execute();

        Assert.Equal(""""
            {
              "name": "my-test-lib"
            }
            """", fileSystem.ReadAllText("node_modules/.dotnet/test.lib/package.json"));
    }

    [Fact]
    public void RemovesDotnetLinksThatNoReferenceProvides()
    {
        var fileSystem = new MockFileSystem();
        var task = new RestoreNodeTypesTask(fileSystem)
        {
            FolderNames = "serenity.corelib"
        };
        fileSystem.AddFile("package.json", """"
            {
              "name": "host",
              "dependencies": {
                "@serenity-is/corelib": "./node_modules/.dotnet/serenity.corelib",
                "@serenity-is/pro.dashboards": "./node_modules/.dotnet/serenity.pro.dashboards",
                "@serenity-is/pro.meeting": "file:./node_modules/.dotnet/serenity.pro.meeting",
                "chart.js": "4.6.3",
                "my-lib": "./lib/my-lib"
              }
            }
            """");
        fileSystem.AddFile("node_modules/.dotnet/serenity.corelib/package.dotnet.json", """"
            {
              "name": "@serenity-is/corelib"
            }
            """");

        task.Execute();

        var dependencies = System.Text.Json.JsonDocument.Parse(fileSystem.ReadAllText("package.json"))
            .RootElement.GetProperty("dependencies").EnumerateObject()
            .Select(x => x.Name + "=" + x.Value.GetString()).ToArray();
        Assert.Equal([
            "@serenity-is/corelib=./node_modules/.dotnet/serenity.corelib",
            "chart.js=4.6.3",
            "my-lib=./lib/my-lib"
        ], dependencies);
    }

    [Fact]
    public void KeepsDotnetLinksWhenNoReferenceIsResolved()
    {
        var fileSystem = new MockFileSystem();
        var task = new RestoreNodeTypesTask(fileSystem)
        {
            FolderNames = ""
        };
        fileSystem.AddFile("package.json", """"
            {
              "name": "host",
              "dependencies": {
                "@serenity-is/corelib": "./node_modules/.dotnet/serenity.corelib"
              }
            }
            """");

        task.Execute();

        Assert.Contains("\"@serenity-is/corelib\": \"./node_modules/.dotnet/serenity.corelib\"",
            fileSystem.ReadAllText("package.json"));
    }
}
