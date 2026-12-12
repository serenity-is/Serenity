using System.Xml.Linq;

namespace Serenity.CodeGenerator;

public partial class RestoreNodeTypesTests
{
    [Fact]
    public void AllParametersAreDeclaredInTheTargets()
    {
        // the source tree compiles the task while building when the precompiled one is not there, e.g. in a new clone, and
        // MSBuild then knows only the parameters that the targets file lists
        var dir = new System.IO.DirectoryInfo(AppContext.BaseDirectory);
        const string path = "src/web/Serenity.Net.Web.targets";
        while (dir != null && !System.IO.File.Exists(System.IO.Path.Combine(dir.FullName, path)))
            dir = dir.Parent;
        Assert.NotNull(dir);

        var declared = XDocument.Load(System.IO.Path.Combine(dir.FullName, path)).Descendants()
            .Where(x => x.Name.LocalName == "UsingTask" && (string)x.Attribute("TaskName") == nameof(RestoreNodeTypesTask))
            .Elements().Where(x => x.Name.LocalName == "ParameterGroup")
            .Elements().Select(x => x.Name.LocalName);

        Assert.Equal(typeof(RestoreNodeTypesTask).GetProperties(System.Reflection.BindingFlags.Public |
            System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.DeclaredOnly).Select(x => x.Name).Order(), declared.Order());
    }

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
    public void ReplacesALinkToAnotherFolderAndKeepsTheOnesOfReferencesWithoutFiles()
    {
        var fileSystem = new MockFileSystem();
        var task = new RestoreNodeTypesTask(fileSystem)
        {
            FolderNames = "new.corelib;serenity.sleekgrid",
            ReferenceNames = "New.Corelib;Serenity.SleekGrid;Serenity.Pro.Meeting"
        };
        fileSystem.AddFile("package.json", """"
            {
              "name": "host",
              "dependencies": {
                "@serenity-is/corelib": "./node_modules/.dotnet/old.corelib",
                "@serenity-is/pro.dashboards": "./node_modules/.dotnet/serenity.pro.dashboards",
                "@serenity-is/pro.meeting": "file:./node_modules/.dotnet/serenity.pro.meeting",
                "@serenity-is/sleekgrid": "workspace:*"
              }
            }
            """");
        fileSystem.AddFile("node_modules/.dotnet/new.corelib/package.dotnet.json", """"
            {
              "name": "@serenity-is/corelib"
            }
            """");
        fileSystem.AddFile("node_modules/.dotnet/serenity.sleekgrid/package.dotnet.json", """"
            {
              "name": "@serenity-is/sleekgrid"
            }
            """");

        task.Execute();

        var dependencies = System.Text.Json.JsonDocument.Parse(fileSystem.ReadAllText("package.json"))
            .RootElement.GetProperty("dependencies").EnumerateObject()
            .Select(x => x.Name + "=" + x.Value.GetString()).ToArray();
        Assert.Equal([
            "@serenity-is/corelib=./node_modules/.dotnet/new.corelib",
            "@serenity-is/pro.meeting=file:./node_modules/.dotnet/serenity.pro.meeting",
            "@serenity-is/sleekgrid=workspace:*"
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
