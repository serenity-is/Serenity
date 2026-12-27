namespace Serene.Administration;

public class RoleSaveHandlerTests
{
    private sealed class MemoryDb : MemoryDbBase
    {
        public MemoryDb()
        {
            System.Data.Common.DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);
            byKey["Default"] = new MemoryDbInstance("RoleSaveHandlerTests_");
        }
    }

    private static async Task<int> SaveAsync(IDbConnection connection, int? roleId, string roleName)
    {
        using var uow = new UnitOfWork(connection);
        var handler = new RoleSaveHandler(new NullRequestContext().WithPermissions(_ => true), new Serene.Tests.AllowAllPermissionGrants());
        var request = new SaveRequest<RoleRow> { EntityId = roleId, Entity = new() { RoleName = roleName } };
        var response = roleId is null ? await handler.CreateAsync(uow, request, TestContext.Current.CancellationToken) :
            await handler.UpdateAsync(uow, request, TestContext.Current.CancellationToken);
        uow.Commit();
        return Convert.ToInt32(response.EntityId);
    }

    [Fact]
    public async Task Two_Roles_Cant_Have_The_Same_Name()
    {
        using var db = new MemoryDb();
        db.CreateTable<RoleRow.RowFields>();
        db.CreateTable<RolePermissionRow.RowFields>();
        using var connection = db.NewFor<RoleRow>();
        connection.EnsureOpen();

        await SaveAsync(connection, null, "Administrators");
        var sales = await SaveAsync(connection, null, "Sales");

        foreach (var name in new[] { "Administrators", "ADMINISTRATORS", " administrators " })
        {
            Assert.Equal("UniqueViolation", (await Assert.ThrowsAsync<ValidationError>(() => SaveAsync(connection, null, name))).ErrorCode);
            Assert.Equal("UniqueViolation", (await Assert.ThrowsAsync<ValidationError>(() => SaveAsync(connection, sales, name))).ErrorCode);
        }

        await SaveAsync(connection, sales, "SALES");
        await SaveAsync(connection, sales, "SALES");
    }
}
