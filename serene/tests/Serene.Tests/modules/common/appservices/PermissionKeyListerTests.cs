namespace Serene.AppServices;

public class PermissionKeyListerTests
{
    private sealed class MemoryDb : MemoryDbBase
    {
        public MemoryDb()
        {
            System.Data.Common.DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);
            byKey["Default"] = new MemoryDbInstance("PermissionKeyListerTests_");
        }
    }

    [Fact]
    public void The_Roles_Are_Listed_By_Their_Names_When_They_Are_Asked_For()
    {
        using var db = new MemoryDb();
        db.CreateTable<Serene.Administration.RoleRow.RowFields>();
        using (var connection = db.NewFor<Serene.Administration.RoleRow>())
        {
            connection.EnsureOpen();
            connection.Insert(new Serene.Administration.RoleRow { RoleName = "Sales" });
        }

        var lister = new PermissionKeyLister(db, new NullTwoLevelCache(), new MockTypeSource());
        Assert.Contains("Role:Sales", lister.ListPermissionKeys(includeRoles: true));
        Assert.DoesNotContain("Role:Sales", lister.ListPermissionKeys(includeRoles: false));
    }
}
