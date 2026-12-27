using Serenity.Extensions.Entities;

namespace Serene.Administration;

public class UserDeleteHandlerTests
{
    private sealed class MemoryDb : MemoryDbBase
    {
        public MemoryDb()
        {
            System.Data.Common.DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);
            byKey["Default"] = new MemoryDbInstance("UserDeleteHandlerTests_");
        }
    }

    // the session of the user goes on until it is validated again
    [Fact]
    public async Task The_Cached_Permissions_And_Roles_Of_A_Deleted_User_Are_Cleared()
    {
        using var db = new MemoryDb();
        db.CreateTable<UserRow.RowFields>();
        db.CreateTable<UserRoleRow.RowFields>();
        db.CreateTable<UserPermissionRow.RowFields>();
        db.CreateTable<UserPreferenceRow.RowFields>();
        using var connection = db.NewFor<UserRow>();
        connection.EnsureOpen();
        var tom = Convert.ToInt32(connection.InsertAndGetID(new UserRow { Username = "tom", DisplayName = "Tom", Source = "site", IsActive = 1 }));

        var cache = new TwoLevelCache(new MemoryCache(new MemoryCacheOptions()),
            new MemoryDistributedCache(Options.Create(new MemoryDistributedCacheOptions())));
        var reads = 0;
        string read(RowFieldsBase fields) => cache.GetLocalStoreOnly("Test:" + fields.TableName, TimeSpan.FromHours(1), fields.GenerationKey,
            () => (++reads).ToString());
        read(UserPermissionRow.Fields);
        read(UserRoleRow.Fields);
        Assert.Equal("1", read(UserPermissionRow.Fields));
        Assert.Equal("2", read(UserRoleRow.Fields));

        using (var uow = new UnitOfWork(connection))
        {
            await new UserDeleteHandler(new NullRequestContext(cache: cache).WithPermissions(_ => true), new Serene.Tests.AllowAllPermissionGrants(), Options.Create(new Serenity.Extensions.EnvironmentSettings()))
                .DeleteAsync(uow, new() { EntityId = tom }, TestContext.Current.CancellationToken);
            uow.Commit();
        }

        Assert.Equal("3", read(UserPermissionRow.Fields));
        Assert.Equal("4", read(UserRoleRow.Fields));
    }
}
