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
        var handler = new UserSaveHandler(context, new NullPasswordStrengthValidator(), Options.Create(new EnvironmentSettings()));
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
}
