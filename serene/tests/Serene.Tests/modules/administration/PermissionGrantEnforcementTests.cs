using Serene.Administration.Repositories;
using Serenity.Extensions;
using Serenity.Extensions.Entities;

namespace Serene.Administration;

/// <summary>
/// The rules of who can grant which permissions, and change which accounts, in the services that save them. "sec" manages the
/// users with the security permission, which only a super admin can grant, and has the translation permission.
/// </summary>
public class PermissionGrantEnforcementTests
{
    private sealed class MemoryDb : MemoryDbBase
    {
        public MemoryDb()
        {
            System.Data.Common.DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);
            byKey["Default"] = new MemoryDbInstance("PermissionGrantEnforcementTests_");
        }
    }

    private sealed class KeyLister : IPermissionKeyLister
    {
        public IEnumerable<string> ListPermissionKeys(bool includeRoles) =>
            ["Northwind:General", "Administration:Other", PermissionKeys.Security, PermissionKeys.Translation];
    }

    private sealed class TestData : IDisposable
    {
        private readonly MemoryDb db = new();
        private string username = "sec";
        private int currentId;

        public IDbConnection Connection { get; }
        public IRequestContext Context { get; }
        public IPermissionGrantValidator Grants { get; }
        public int Security { get; }
        public int Sales { get; }
        public int Others { get; }
        public int Sec { get; }
        public int Nancy { get; }
        public int Boss { get; }

        public TestData()
        {
            db.CreateTable<UserRow.RowFields>();
            db.CreateTable<RoleRow.RowFields>();
            db.CreateTable<UserRoleRow.RowFields>();
            db.CreateTable<RolePermissionRow.RowFields>();
            db.CreateTable<UserPermissionRow.RowFields>();
            db.CreateTable<UserPreferenceRow.RowFields>();
            Connection = db.NewFor<UserRow>();
            Connection.EnsureOpen();

            Security = Role("Security", PermissionKeys.Security, PermissionKeys.Translation);
            Sales = Role("Sales", "Northwind:General");
            Others = Role("Others", "Administration:Other");
            Sec = User("sec", Security);
            Nancy = User("nancy", Sales);
            Boss = User("boss", Security);
            currentId = Sec;

            var userAccessor = new MockUserAccessor(() => username, () => currentId.ToInvariant());
            var granted = new AppServices.UserGrantedPermissionsProvider(db);
            var permissions = new MockPermissions(key => username == "admin" ||
                granted.GetGrantedPermissions(currentId.ToInvariant()).Contains(key));
            Context = new NullRequestContext(userAccessor: userAccessor).WithPermissions(_ => true);
            Grants = new AppServices.PermissionGrantValidator(permissions, userAccessor,
                Options.Create(new PermissionGrantOptions { Grantable = "*", HolderOnly = "Administration:*" }),
                Options.Create(new PermissionServiceOptions()),
                new MemoryCache(new MemoryCacheOptions()), new MockTypeSource(typeof(PermissionKeys)), NullTextLocalizer.Instance,
                granted, new KeyLister());
        }

        public void SignInAsAdmin()
        {
            username = "admin";
            currentId = -1;
        }

        private int Role(string name, params string[] keys)
        {
            var id = Convert.ToInt32(Connection.InsertAndGetID(new RoleRow { RoleName = name }));
            foreach (var key in keys)
                Connection.Insert(new RolePermissionRow { RoleId = id, PermissionKey = key });
            return id;
        }

        private int User(string name, int role)
        {
            var id = Convert.ToInt32(Connection.InsertAndGetID(new UserRow
            {
                Username = name,
                NormalizedUsername = name.ToUpperInvariant(),
                DisplayName = name,
                Source = "site",
                PasswordHash = "x",
                PasswordSalt = "x",
                IsActive = 1
            }));
            Connection.Insert(new UserRoleRow { UserId = id, RoleId = role });
            return id;
        }

        private async Task Run(Func<IUnitOfWork, Task> action)
        {
            using var uow = new UnitOfWork(Connection);
            await action(uow);
            uow.Commit();
        }

        public Task SetRolePermissions(int role, params string[] keys) => Run(uow =>
        {
            new RolePermissionRepository(Context).Update(uow, new() { RoleID = role, Permissions = [.. keys] }, Grants);
            return Task.CompletedTask;
        });

        public Task SetUserPermissions(int user, params string[] keys) => Run(uow =>
        {
            new UserPermissionRepository(Context).Update(uow, new()
            {
                UserID = user,
                Permissions = [.. keys.Select(x => new UserPermissionRow { PermissionKey = x, Granted = true })]
            }, Grants);
            return Task.CompletedTask;
        });

        public Task SetUserRoles(int user, params int[] roles) => Run(uow =>
        {
            new UserRoleRepository(Context).Update(uow, new() { UserID = user, Roles = [.. roles] }, Grants);
            return Task.CompletedTask;
        });

        public Task UpdateUser(int user, UserRow changes) => Run(uow =>
            new UserSaveHandler(Context, new NullPasswordStrengthValidator(), Grants, Options.Create(new EnvironmentSettings()))
                .UpdateAsync(uow, new() { EntityId = user, Entity = changes }, TestContext.Current.CancellationToken));

        public Task DeleteUser(int user) => Run(uow =>
            new UserDeleteHandler(Context, Grants, Options.Create(new EnvironmentSettings()))
                .DeleteAsync(uow, new() { EntityId = user }, TestContext.Current.CancellationToken));

        public Task RenameRole(int role, string name) => Run(uow => new RoleSaveHandler(Context, Grants)
            .UpdateAsync(uow, new() { EntityId = role, Entity = new() { RoleName = name } }, TestContext.Current.CancellationToken));

        public Task DeleteRole(int role) => Run(uow => new RoleDeleteHandler(Context, Grants)
            .DeleteAsync(uow, new() { EntityId = role }, TestContext.Current.CancellationToken));

        public void Dispose() => db.Dispose();
    }

    private static async Task AssertDenied(Func<Task> action, string code = "PermissionGrantDenied") =>
        Assert.Equal(code, (await Assert.ThrowsAsync<ValidationError>(action)).ErrorCode);

    [Fact]
    public async Task Permissions_Of_A_Role_Are_Changed_Only_By_Who_Can_Grant_Them()
    {
        using var data = new TestData();

        await AssertDenied(() => data.SetRolePermissions(data.Sales, "Northwind:General", PermissionKeys.Security));
        await AssertDenied(() => data.SetRolePermissions(data.Sales, "Northwind:General", "Administration:Other"));
        await AssertDenied(() => data.SetRolePermissions(data.Others));
        await AssertDenied(() => data.SetRolePermissions(data.Sales, "Northwind:General", "Northwind:Typo"), "PermissionNotListed");

        await data.SetRolePermissions(data.Sales, "Northwind:General", PermissionKeys.Translation);
        // the ones that do not change are not checked
        await data.SetRolePermissions(data.Others, "Administration:Other", "Northwind:General");
    }

    [Fact]
    public async Task Permissions_Of_A_User_Are_Changed_Only_By_Who_Can_Grant_Them()
    {
        using var data = new TestData();

        await AssertDenied(() => data.SetUserPermissions(data.Nancy, PermissionKeys.Security));
        await AssertDenied(() => data.SetUserPermissions(data.Sec, "Administration:Other"));
        await AssertDenied(() => data.SetUserPermissions(data.Nancy, "Role:Security"), "PermissionNotListed");

        await data.SetUserPermissions(data.Nancy, "Northwind:General", PermissionKeys.Translation);
    }

    [Fact]
    public async Task Roles_Are_Given_And_Taken_Only_By_Who_Can_Grant_Their_Permissions()
    {
        using var data = new TestData();

        await AssertDenied(() => data.SetUserRoles(data.Nancy, data.Sales, data.Security));
        await AssertDenied(() => data.SetUserRoles(data.Boss));
        await AssertDenied(() => data.UpdateUser(data.Nancy, new() { Roles = [data.Sales, data.Others] }));

        await data.SetUserRoles(data.Nancy);
        await data.SetUserRoles(data.Nancy, data.Sales);
        await data.UpdateUser(data.Nancy, new() { DisplayName = "Nancy D", Roles = [data.Sales] });
    }

    [Fact]
    public async Task Accounts_Are_Changed_Only_By_Who_Can_Grant_Their_Permissions()
    {
        using var data = new TestData();

        foreach (var changes in new Func<UserRow>[] { () => new() { Password = "another" }, () => new() { Email = "a@example.com" },
            () => new() { Username = "former" }, () => new() { IsActive = 0 } })
        {
            await AssertDenied(() => data.UpdateUser(data.Boss, changes()));
            await data.UpdateUser(data.Nancy, changes());
        }

        await AssertDenied(() => data.DeleteUser(data.Boss));
        await data.UpdateUser(data.Boss, new() { DisplayName = "The Boss" });
        // the own account
        await data.UpdateUser(data.Sec, new() { Password = "another" });
        await data.DeleteUser(data.Nancy);
    }

    [Fact]
    public async Task Roles_Are_Renamed_And_Deleted_Only_By_Who_Can_Grant_Their_Permissions()
    {
        using var data = new TestData();

        await AssertDenied(() => data.RenameRole(data.Security, "Former"));
        await AssertDenied(() => data.DeleteRole(data.Others));

        await data.RenameRole(data.Sales, "Sellers");
        await data.DeleteRole(data.Sales);
    }

    // Serene has no page to confirm the password, so a sensitive permission must not ask for it
    [Fact]
    public async Task A_Super_Admin_Can_Do_All_Without_Confirming_The_Password()
    {
        using var data = new TestData();
        data.SignInAsAdmin();

        await data.SetRolePermissions(data.Sales, PermissionKeys.Security);
        await data.SetUserPermissions(data.Nancy, PermissionKeys.Security, "Administration:Other");
        await data.SetUserRoles(data.Nancy, data.Security, data.Others);
        await data.UpdateUser(data.Boss, new() { Password = "another" });
        await data.RenameRole(data.Security, "Former");
        await data.DeleteRole(data.Others);
        await data.DeleteUser(data.Boss);
    }

    [Fact]
    public void The_Validator_Of_Serene_Does_Not_Take_The_Elevation_Handler()
    {
        Assert.DoesNotContain(typeof(AppServices.PermissionGrantValidator).GetConstructors().Single().GetParameters(),
            x => x.ParameterType == typeof(IElevationHandler));
    }
}
