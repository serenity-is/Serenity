using Serenity.Extensions;
using MyRow = Serene.Administration.UserRow;

namespace Serene.AppServices;

public class UserPasswordValidatorHashTests
{
    private const string Salt = "abcde";

    /// <summary>Counts the passwords that are checked, as a test of the time they take wouldn't be reliable.</summary>
    private sealed class CountingPasswordHash : IPasswordHashService
    {
        private readonly PasswordHashService service = new(Options.Create(new MembershipSettings { PasswordHashIterations = 1000 }));
        public int Checked { get; private set; }
        public int Hashed { get; private set; }
        public Action? BeforeHash { get; set; }

        public PasswordHashResult Hash(string password)
        {
            Hashed++;
            BeforeHash?.Invoke();
            return service.Hash(password);
        }

        public PasswordVerification Verify(string? password, string? hash, string? salt)
        {
            Checked++;
            return service.Verify(password, hash, salt);
        }
    }

    private static string OldHash(string password) => Serenity.Web.Providers.SiteMembershipProvider.ComputeSHA512(password + Salt);

    private static void UsingValidator(MyRow? user, Action<Func<string, string, PasswordValidationResult>, CountingPasswordHash, Func<MyRow>, ISqlConnections> test)
    {
        using var db = new MemoryDb();
        db.CreateTable<MyRow.RowFields>();
        if (user != null)
        {
            using var connection = db.NewFor<MyRow>();
            connection.Insert(user);
        }

        using var services = new ServiceCollection().AddCaching().BuildServiceProvider();
        var cache = services.GetRequiredService<ITwoLevelCache>();
        var passwordHash = new CountingPasswordHash();
        var validator = new UserPasswordValidator(cache, db, new UserRetrieveService(cache, db, passwordHash: passwordHash), passwordHash);
        test((username, password) =>
        {
            string? name = username;
            return validator.Validate(ref name, password);
        }, passwordHash, () =>
        {
            using var connection = db.NewFor<MyRow>();
            return connection.First<MyRow>(q => q.SelectTableFields().Select(MyRow.Fields.PasswordHash, MyRow.Fields.PasswordSalt));
        }, db);
    }

    private static MyRow User(string source = "site", short isActive = 1, string? hash = null, string salt = Salt) => new()
    {
        Username = "nancy",
        NormalizedUsername = "NANCY",
        DisplayName = "Nancy",
        Source = source,
        PasswordHash = hash ?? OldHash("right"),
        PasswordSalt = salt,
        IsActive = isActive
    };

    [Fact]
    public void An_Old_Hash_Is_Renewed_Once_With_The_Right_Password()
    {
        UsingValidator(User(), (validate, passwordHash, load, _) =>
        {
            Assert.Equal(PasswordValidationResult.Invalid, validate("nancy", "wrong"));
            Assert.Equal(OldHash("right"), load().PasswordHash);

            Assert.Equal(PasswordValidationResult.Valid, validate("nancy", "right"));
            var renewed = load();
            Assert.Equal(PasswordHashService.SaltInHash, renewed.PasswordSalt);
            Assert.Equal(PasswordVerification.Success, passwordHash.Verify("right", renewed.PasswordHash, renewed.PasswordSalt));
            // it is not a change of the password
            Assert.Null(renewed.UpdateDate);
            Assert.Equal(1, passwordHash.Hashed);

            Assert.Equal(PasswordValidationResult.Valid, validate("nancy", "right"));
            Assert.Equal(PasswordValidationResult.Invalid, validate("nancy", "wrong"));
            Assert.Equal(1, passwordHash.Hashed);
            Assert.Equal(renewed.PasswordHash, load().PasswordHash);
        });
    }

    [Fact]
    public void A_Password_That_Is_Changed_At_The_Same_Time_Is_Not_Overwritten()
    {
        UsingValidator(User(), (validate, passwordHash, load, connections) =>
        {
            passwordHash.BeforeHash = () =>
            {
                using var connection = connections.NewFor<MyRow>();
                new SqlUpdate(MyRow.Fields.TableName)
                    .Set(MyRow.Fields.PasswordHash, OldHash("changed"))
                    .Where(MyRow.Fields.Username == "nancy")
                    .Execute(connection);
            };
            Assert.Equal(PasswordValidationResult.Valid, validate("nancy", "right"));
            Assert.Equal(OldHash("changed"), load().PasswordHash);
            passwordHash.BeforeHash = null;
            Assert.Equal(PasswordValidationResult.Invalid, validate("nancy", "right"));
            Assert.Equal(PasswordValidationResult.Valid, validate("nancy", "changed"));
        });
    }

    [Fact]
    public void Only_The_Right_Password_Tells_That_A_User_Is_Not_Active()
    {
        UsingValidator(User(isActive: 0), (validate, _, _, _) =>
        {
            Assert.Equal(PasswordValidationResult.Invalid, validate("nancy", "wrong"));
            Assert.Equal(PasswordValidationResult.InactiveUser, validate("nancy", "right"));
            for (var i = 0; i < 48; i++)
                validate("nancy", "wrong");
            Assert.Equal(PasswordValidationResult.Throttle, validate("nancy", "right"));
        });
    }

    [Fact]
    public void A_Password_Is_Checked_For_Everyone_As_The_Time_Would_Tell_Who_Is_There()
    {
        UsingValidator(User(source: "extn", hash: OldHash("right"), salt: "unassigned"), (validate, passwordHash, _, _) =>
        {
            Assert.Equal(PasswordValidationResult.Invalid, validate("nobody", "right"));
            Assert.Equal(1, passwordHash.Checked);
            Assert.Equal(PasswordValidationResult.Invalid, validate("nancy", "right"));
            Assert.Equal(2, passwordHash.Checked);
        });
    }

    [Fact]
    public void The_Default_Password_Is_Only_Checked_When_It_Is_Asked_For_And_Once()
    {
        using var db = new MemoryDb();
        db.CreateTable<MyRow.RowFields>();
        using (var connection = db.NewFor<MyRow>())
            connection.Insert(User(hash: OldHash("serenity")));
        using var services = new ServiceCollection().AddCaching().BuildServiceProvider();
        var cache = services.GetRequiredService<ITwoLevelCache>();
        var passwordHash = new CountingPasswordHash();
        var retriever = new UserRetrieveService(cache, db, new ProductionEnvironment(), passwordHash: passwordHash);

        for (var i = 0; i < 3; i++)
        {
            var user = Assert.IsType<UserDefinition>(retriever.ByUsername("nancy"));
            Assert.Equal(i == 0 ? 0 : 1, passwordHash.Checked);
            Assert.True(user.PasswordChangeRequired);
            Assert.True(user.PasswordChangeRequired);
            Assert.Equal(1, passwordHash.Checked);
            // e.g. when another user is saved
            cache.ExpireGroupItems(MyRow.Fields.GenerationKey);
        }
    }

    private sealed class ProductionEnvironment : Microsoft.Extensions.Hosting.IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Production";
        public string ApplicationName { get; set; } = "Test";
        public string ContentRootPath { get; set; } = "";
        public Microsoft.Extensions.FileProviders.IFileProvider ContentRootFileProvider { get; set; } = new Microsoft.Extensions.FileProviders.NullFileProvider();
    }

    private sealed class MemoryDb : MemoryDbBase
    {
        public MemoryDb()
        {
            System.Data.Common.DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);
            byKey["Default"] = new MemoryDbInstance("UserPasswordValidatorHashTests_");
        }
    }
}
