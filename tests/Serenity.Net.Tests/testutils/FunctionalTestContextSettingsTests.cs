using Microsoft.Extensions.Configuration;
using System.IO;

namespace Serenity.Testing;

public sealed class FunctionalTestContextSettingsTests : IDisposable
{
    private readonly DirectoryInfo folder = Directory.CreateTempSubdirectory("SerenityTestContext");

    public FunctionalTestContextSettingsTests()
    {
        File.WriteAllText(Path.Combine(folder.FullName, "appsettings.json"), """
            {
              "Data": {
                "Default": { "ConnectionString": "Server=real;Database=Default", "ProviderName": "Microsoft.Data.SqlClient", "Dialect": "SqlServer2012", "ServerVersion": "16" },
                "Fallback": { "ConnectionString": "Server=real;Database=Fallback", "ProviderName": "Microsoft.Data.SqlClient", "Dialect": "SqlServer2012", "ServerVersion": "16" },
                "Third": { "ConnectionString": "Server=real;Database=Third", "ProviderName": "Microsoft.Data.SqlClient" }
              }
            }
            """);
        File.WriteAllText(Path.Combine(folder.FullName, "appsettings.machine.json"), """
            {
              "Data": { "Fourth": { "ConnectionString": "Server=real;Database=Fourth", "ProviderName": "Microsoft.Data.SqlClient" } },
              "SmtpSettings": { "Host": "smtp.example.com", "PickupPath": "App_Data/Mail", "From": "me@example.com" }
            }
            """);
    }

    public void Dispose() => folder.Delete(recursive: true);

    [Fact]
    public void Clears_The_Connections_That_The_Test_Database_Does_Not_Have()
    {
        using var context = new SettingsTestContext(folder.FullName);
        var data = context.BuildConfiguration().GetSection("Data");

        Assert.Equal("", data["Third:ConnectionString"]);
        Assert.Equal("", data["Fourth:ConnectionString"]);

        var connectionStrings = new DefaultConnectionStrings(data.Get<ConnectionStringOptions>());
        Assert.Equal(["Default", "Fallback", "Fourth", "Second", "Third"],
            connectionStrings.ListConnectionStrings().Select(x => x.ConnectionKey).Order());
    }

    [Theory]
    [InlineData("Default")]
    [InlineData("Fallback")]
    public void Uses_The_Test_Database_For_Its_Keys_And_Fallback_Keys(string connectionKey)
    {
        using var context = new SettingsTestContext(folder.FullName);
        var data = context.BuildConfiguration().GetSection("Data");

        Assert.Equal(context.Database.TryGetConnectionString("Default").ConnectionString,
            data[connectionKey + ":ConnectionString"]);
        Assert.Equal("Microsoft.Data.Sqlite", data[connectionKey + ":ProviderName"]);
        Assert.Equal("", data[connectionKey + ":Dialect"]);
        Assert.Equal("", data[connectionKey + ":ServerVersion"]);

        var connectionStrings = new DefaultConnectionStrings(data.Get<ConnectionStringOptions>());
        Assert.Equal(SqliteDialect.Instance.ServerType, connectionStrings.TryGetConnectionString(connectionKey).Dialect.ServerType);
    }

    [Fact]
    public void Keeps_The_Real_Connection_That_The_Test_Allows()
    {
        using var context = new SettingsTestContext(folder.FullName, allowedConnection: "Third");
        var data = context.BuildConfiguration().GetSection("Data");

        Assert.Equal("Server=real;Database=Third", data["Third:ConnectionString"]);
        Assert.Equal("", data["Fourth:ConnectionString"]);
    }

    [Fact]
    public void Tells_The_Cleared_Connections_When_The_Application_Does_Not_Start()
    {
        using var context = new SettingsTestContext(folder.FullName);
        var exception = Assert.Throws<InvalidOperationException>(() => context.AppUri);

        Assert.Contains("Fourth, Third", exception.Message);
        Assert.IsType<NotSupportedException>(exception.InnerException);
    }

    [Fact]
    public void Keeps_The_Connection_In_The_Test_Settings()
    {
        using var context = new SettingsTestContext(folder.FullName, new Dictionary<string, string>
        {
            ["Data:Third:ConnectionString"] = "Server=test"
        });

        Assert.Equal("Server=test", context.BuildConfiguration()["Data:Third:ConnectionString"]);
    }

    [Fact]
    public void Writes_The_Emails_To_A_Folder_That_Is_Deleted_With_The_Context()
    {
        string path;
        using (var context = new SettingsTestContext(folder.FullName))
        {
            var smtp = context.BuildConfiguration().GetSection("SmtpSettings");
            path = smtp["PickupPath"];

            Assert.Equal("", smtp["Host"]);
            Assert.Equal("me@example.com", smtp["From"]);
            Assert.Equal(context.EmailPickupPath, path);
            Assert.StartsWith(Path.GetTempPath(), path);
            Directory.CreateDirectory(path);
        }

        Assert.False(Directory.Exists(path));
    }

    [Fact]
    public void Keeps_The_Mail_Settings_Of_The_Test()
    {
        using var context = new SettingsTestContext(folder.FullName, new Dictionary<string, string>
        {
            ["SmtpSettings:PickupPath"] = "Mails"
        });
        var smtp = context.BuildConfiguration().GetSection("SmtpSettings");
        Assert.Equal("", smtp["Host"]);
        Assert.Equal("Mails", smtp["PickupPath"]);

        using var withHost = new SettingsTestContext(folder.FullName, new Dictionary<string, string>
        {
            ["SmtpSettings:Host"] = "localhost"
        });
        Assert.Equal("localhost", withHost.BuildConfiguration()["SmtpSettings:Host"]);
    }
}
