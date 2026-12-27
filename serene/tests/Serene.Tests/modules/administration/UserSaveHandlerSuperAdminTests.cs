using Serenity.Extensions;

namespace Serene.Administration;

public class UserSaveHandlerSuperAdminTests
{
    private sealed class MemoryDb : MemoryDbBase
    {
        public MemoryDb()
        {
            System.Data.Common.DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);
            byKey["Default"] = new MemoryDbInstance("UserSaveHandlerSuperAdminTests_");
        }
    }

    private static async Task<int> SaveAsync(IDbConnection connection, string currentUser, int? userId, string username)
    {
        using var uow = new UnitOfWork(connection);
        var context = new NullRequestContext(userAccessor: new MockUserAccessor(() => currentUser)).WithPermissions(_ => true);
        var handler = new UserSaveHandler(context, new NullPasswordStrengthValidator(), new Serene.Tests.AllowAllPermissionGrants(), Options.Create(new EnvironmentSettings()));
        var request = new SaveRequest<UserRow> { EntityId = userId, Entity = new() { Username = username } };
        if (userId is null)
        {
            request.Entity.DisplayName = username;
            request.Entity.Password = "password";
        }
        var response = userId is null ? await handler.CreateAsync(uow, request, TestContext.Current.CancellationToken) :
            await handler.UpdateAsync(uow, request, TestContext.Current.CancellationToken);
        uow.Commit();
        return Convert.ToInt32(response.EntityId);
    }

    [Fact]
    public async Task Only_A_Super_Admin_Gives_The_Username_Of_A_Super_Admin()
    {
        using var db = new MemoryDb();
        db.CreateTable<UserRow.RowFields>();
        using var connection = db.NewFor<UserRow>();
        connection.EnsureOpen();

        var nancy = await SaveAsync(connection, "andrew", null, "nancy");
        foreach (var username in new[] { "admin", "ADMIN" })
        {
            Assert.Equal("PermissionGrantDenied", (await Assert.ThrowsAsync<ValidationError>(() => SaveAsync(connection, "andrew", null, username))).ErrorCode);
            Assert.Equal("PermissionGrantDenied", (await Assert.ThrowsAsync<ValidationError>(() => SaveAsync(connection, "andrew", nancy, username))).ErrorCode);
        }

        await SaveAsync(connection, "andrew", nancy, "nancy2");
        await SaveAsync(connection, "admin", nancy, "admin");
    }

    [Fact]
    public async Task Only_A_Super_Admin_Changes_The_Account_Of_A_Super_Admin()
    {
        using var db = new MemoryDb();
        db.CreateTable<UserRow.RowFields>();
        using var connection = db.NewFor<UserRow>();
        connection.EnsureOpen();
        var admin = await SaveAsync(connection, "admin", null, "admin");
        var nancy = await SaveAsync(connection, "admin", null, "nancy");

        async Task update(string currentUser, int userId, UserRow changes)
        {
            using var uow = new UnitOfWork(connection);
            var context = new NullRequestContext(userAccessor: new MockUserAccessor(() => currentUser)).WithPermissions(_ => true);
            await new UserSaveHandler(context, new NullPasswordStrengthValidator(), new Serene.Tests.AllowAllPermissionGrants(), Options.Create(new EnvironmentSettings()))
                .UpdateAsync(uow, new() { EntityId = userId, Entity = changes }, TestContext.Current.CancellationToken);
            uow.Commit();
        }

        foreach (var changes in new Func<UserRow>[] { () => new() { Password = "another" }, () => new() { Email = "a@example.com" },
            () => new() { Username = "former" }, () => new() { IsActive = 0 } })
            Assert.Equal("PermissionGrantDenied", (await Assert.ThrowsAsync<ValidationError>(() => update("andrew", admin, changes()))).ErrorCode);

        await update("andrew", nancy, new() { Password = "another" });
        await update("admin", admin, new() { Password = "another" });
    }

    [Theory]
    [InlineData("andrew", false)]
    [InlineData("admin", true)]
    public async Task Only_A_Super_Admin_Deletes_A_Super_Admin(string currentUser, bool allowed)
    {
        using var db = new MemoryDb();
        db.CreateTable<UserRow.RowFields>();
        db.CreateTable<UserRoleRow.RowFields>();
        db.CreateTable<UserPermissionRow.RowFields>();
        db.CreateTable<Serenity.Extensions.Entities.UserPreferenceRow.RowFields>();
        using var connection = db.NewFor<UserRow>();
        connection.EnsureOpen();
        var other = await SaveAsync(connection, "admin", null, "boss");

        using var uow = new UnitOfWork(connection);
        var context = new NullRequestContext(userAccessor: new MockUserAccessor(() => currentUser)).WithPermissions(_ => true);
        var handler = new UserDeleteHandler(context, new Serene.Tests.AllowAllPermissionGrants(), Options.Create(new EnvironmentSettings()),
            Options.Create(new PermissionServiceOptions { SuperAdmins = "admin, boss" }));
        Task delete() => handler.DeleteAsync(uow, new() { EntityId = other }, TestContext.Current.CancellationToken);
        if (allowed)
            await delete();
        else
            Assert.Equal("PermissionGrantDenied", (await Assert.ThrowsAsync<ValidationError>(delete)).ErrorCode);
        Assert.Equal(!allowed, connection.TryById<UserRow>(other) != null);
    }
}
