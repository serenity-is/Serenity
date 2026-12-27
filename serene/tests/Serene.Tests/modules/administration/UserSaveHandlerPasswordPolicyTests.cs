using Serenity.Extensions;

namespace Serene.Administration;

public class UserSaveHandlerPasswordPolicyTests
{
    private sealed class MemoryDb : MemoryDbBase
    {
        public MemoryDb()
        {
            System.Data.Common.DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);
            byKey["Default"] = new MemoryDbInstance("UserSaveHandlerPasswordPolicyTests_");
        }
    }

    private sealed class DirectoryPolicy : IPasswordChangePolicy
    {
        public string? GetDenial(IUserDefinition user) => (user as UserDefinition)?.Source == "ldap" ? "managed by the directory" : null;
    }

    [Fact]
    public async Task The_Password_Of_A_User_Of_A_Directory_Is_Not_Changed()
    {
        using var db = new MemoryDb();
        db.CreateTable<UserRow.RowFields>();
        using var connection = db.NewFor<UserRow>();
        connection.EnsureOpen();

        async Task<int> Save(int? id, UserRow row)
        {
            using var uow = new UnitOfWork(connection);
            var context = new NullRequestContext(userAccessor: new MockUserAccessor(() => "admin")).WithPermissions(_ => true);
            var handler = new UserSaveHandler(context, new NullPasswordStrengthValidator(), new Serene.Tests.AllowAllPermissionGrants(), Options.Create(new EnvironmentSettings()),
                passwordPolicies: [new DirectoryPolicy()]);
            var request = new SaveRequest<UserRow> { EntityId = id, Entity = row };
            var response = id is null ? await handler.CreateAsync(uow, request, TestContext.Current.CancellationToken) :
                await handler.UpdateAsync(uow, request, TestContext.Current.CancellationToken);
            uow.Commit();
            return Convert.ToInt32(response.EntityId ?? id);
        }

        var own = await Save(null, new() { Username = "nancy", DisplayName = "Nancy", Password = "password" });
        var ofDirectory = await Save(null, new() { Username = "andrew", DisplayName = "Andrew", Password = "password" });
        connection.UpdateById(new UserRow { UserId = ofDirectory, Source = "ldap" });

        await Save(own, new() { Password = "newpassword" });
        var error = await Assert.ThrowsAsync<ValidationError>(() => Save(ofDirectory, new() { Password = "newpassword" }));
        Assert.Equal("Password", error.Arguments);
        await Save(ofDirectory, new() { DisplayName = "Andrew F.", Password = "" });
    }
}
