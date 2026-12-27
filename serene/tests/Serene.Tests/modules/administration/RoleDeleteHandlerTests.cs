namespace Serene.Administration;

public class RoleDeleteHandlerTests
{
    private sealed class MemoryDb : MemoryDbBase
    {
        public MemoryDb()
        {
            System.Data.Common.DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);
            byKey["Default"] = new MemoryDbInstance("RoleDeleteHandlerTests_");
        }
    }

    [Fact]
    public async Task The_Permissions_And_The_Members_Of_A_Role_Are_Deleted_With_It()
    {
        using var db = new MemoryDb();
        db.CreateTable<RoleRow.RowFields>();
        db.CreateTable<RolePermissionRow.RowFields>();
        db.CreateTable<UserRoleRow.RowFields>();
        using var connection = db.NewFor<RoleRow>();
        connection.EnsureOpen();

        foreach (var name in new[] { "Sales", "Managers" })
        {
            var id = Convert.ToInt32(connection.InsertAndGetID(new RoleRow { RoleName = name }));
            connection.Insert(new RolePermissionRow { RoleId = id, PermissionKey = "Northwind:General" });
            connection.Insert(new UserRoleRow { RoleId = id, UserId = 5 });
        }
        var sales = connection.Single<RoleRow>(RoleRow.Fields.RoleName == "Sales").RoleId!.Value;
        var managers = connection.Single<RoleRow>(RoleRow.Fields.RoleName == "Managers").RoleId!.Value;

        using (var uow = new UnitOfWork(connection))
        {
            await new RoleDeleteHandler(new NullRequestContext().WithPermissions(_ => true), new Serene.Tests.AllowAllPermissionGrants()).DeleteAsync(uow, new() { EntityId = sales },
                TestContext.Current.CancellationToken);
            uow.Commit();
        }

        Assert.Equal(managers, Assert.Single(connection.List<RoleRow>()).RoleId);
        Assert.Equal(managers, Assert.Single(connection.List<RolePermissionRow>()).RoleId);
        Assert.Equal(managers, Assert.Single(connection.List<UserRoleRow>()).RoleId);
    }
}
