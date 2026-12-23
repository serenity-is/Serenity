namespace Serenity.Extensions;

/// <summary>
/// Tests what the validators of the templates don't use, e.g. another type of ID. The rest is tested with them.
/// </summary>
public class BaseUserPasswordValidatorTests
{
    [DefaultConnection, TableName("GuidUsers")]
    private class GuidUserRow : Row<GuidUserRow.RowFields>, IIdRow, INameRow, IPasswordRow, IDirectoryUserRow, IIsActiveRow, IEmailRow, IInsertLogRow
    {
        [IdProperty]
        public Guid? Id { get => fields.Id[this]; set => fields.Id[this] = value; }
        [NameProperty, Size(20)]
        public string? Login { get => fields.Login[this]; set => fields.Login[this] = value; }
        public string? Source { get => fields.Source[this]; set => fields.Source[this] = value; }
        public string? Hash { get => fields.Hash[this]; set => fields.Hash[this] = value; }
        public string? Salt { get => fields.Salt[this]; set => fields.Salt[this] = value; }
        public string? Email { get => fields.Email[this]; set => fields.Email[this] = value; }
        public short? IsActive { get => fields.IsActive[this]; set => fields.IsActive[this] = value; }
        public DateTime? LastDirectoryUpdate { get => fields.LastDirectoryUpdate[this]; set => fields.LastDirectoryUpdate[this] = value; }
        public DateTime? InsertDate { get => fields.InsertDate[this]; set => fields.InsertDate[this] = value; }
        public Guid? InsertUserId { get => fields.InsertUserId[this]; set => fields.InsertUserId[this] = value; }

        StringField IPasswordRow.PasswordHashField => fields.Hash;
        StringField IPasswordRow.PasswordSaltField => fields.Salt;
        StringField IDirectoryUserRow.SourceField => fields.Source;
        DateTimeField IDirectoryUserRow.LastDirectoryUpdateField => fields.LastDirectoryUpdate;
        Int16Field IIsActiveRow.IsActiveField => fields.IsActive;
        StringField IEmailRow.EmailField => fields.Email;
        DateTimeField IInsertDateRow.InsertDateField => fields.InsertDate;
        Field IInsertUserIdRow.InsertUserIdField => fields.InsertUserId;

        public class RowFields : RowFieldsBase
        {
            public GuidField Id = null!;
            public StringField Login = null!;
            public StringField Source = null!;
            public StringField Hash = null!;
            public StringField Salt = null!;
            public StringField Email = null!;
            public Int16Field IsActive = null!;
            public DateTimeField LastDirectoryUpdate = null!;
            public DateTimeField InsertDate = null!;
            public GuidField InsertUserId = null!;
        }
    }

    private class GuidUser : IPasswordUserDefinition
    {
        public string Id { get; set; } = "";
        public string Username { get; set; } = "";
        public string DisplayName => Username;
        public string? Email { get; set; }
        public short IsActive { get; set; }
        public string? Source { get; set; }
        public string? PasswordHash { get; set; }
        public string? PasswordSalt { get; set; }
        public DateTime? LastDirectoryUpdate { get; set; }
    }

    private sealed class PlainUser : IUserDefinition
    {
        public string Id => "1";
        public string Username => "nancy";
        public string DisplayName => "Nancy";
        public string? Email => null;
        public short IsActive => 1;
    }

    private sealed class GuidUserRetriever(ITwoLevelCache cache, ISqlConnections sqlConnections)
        : BaseUserRetrieveService<GuidUserRow>(cache, sqlConnections)
    {
        protected override IUserDefinition ToUserDefinition(GuidUserRow row) => new GuidUser
        {
            Id = row.Id!.Value.ToString(),
            Username = row.Login!,
            Email = row.Email,
            IsActive = row.IsActive!.Value,
            Source = row.Source,
            PasswordHash = row.Hash,
            PasswordSalt = row.Salt,
            LastDirectoryUpdate = row.LastDirectoryUpdate
        };
    }

    private sealed class PlainUserRetriever : IUserRetrieveService
    {
        public IUserDefinition ById(string id) => new PlainUser();
        public IUserDefinition ByUsername(string username) => new PlainUser();
    }

    private sealed class Validator(ITwoLevelCache cache, ISqlConnections sqlConnections, IUserRetrieveService userRetriever,
        IOptions<UserEntityOptions>? userEntityOptions = null)
        : BaseUserPasswordValidator<GuidUserRow>(cache, sqlConnections, userRetriever, passwordHash, userEntityOptions: userEntityOptions)
    {
        public Func<string, string, DirectoryUserInfo?>? Directory { get; set; }
        public int Asked { get; private set; }

        protected override bool HasDirectory => Directory != null;

        protected override DirectoryUserInfo? ValidateInDirectory(string username, string password)
        {
            Asked++;
            return Directory!(username, password);
        }

        public void Expire() => Cache.ExpireGroupItems(GuidUserRow.Fields.GenerationKey);

        public PasswordValidationResult Validate(string username, string password)
        {
            string? name = username;
            return Validate(ref name, password);
        }
    }

    // few rounds, as only the results matter here
    private static readonly PasswordHashService passwordHash = new(Options.Create(new MembershipSettings { PasswordHashIterations = 1000 }));
    private static readonly Guid SystemUserId = new("7b1de9f5-7d3c-4b8f-9d0b-3d4f6f1f2a11");

    private static void UsingValidator(Action<Validator, MemoryDb> test, UserEntityOptions? options = null)
    {
        using var db = new MemoryDb();
        db.CreateTable<GuidUserRow.RowFields>();
        using var services = new ServiceCollection().AddCaching().BuildServiceProvider();
        var cache = services.GetRequiredService<ITwoLevelCache>();
        test(new Validator(cache, db, new GuidUserRetriever(cache, db), options), db);
    }

    private static GuidUserRow Load(MemoryDb db)
    {
        using var connection = db.NewFor<GuidUserRow>();
        return connection.First<GuidUserRow>(q => q.SelectTableFields());
    }

    private static void Change(MemoryDb db, Validator validator, Action<GuidUserRow> change)
    {
        var row = new GuidUserRow { Id = Load(db).Id };
        change(row);
        using var connection = db.NewFor<GuidUserRow>();
        connection.UpdateById(row);
        validator.Expire();
    }

    [Fact]
    public void A_User_Of_The_Directory_Is_Added_With_Another_Type_Of_Id()
    {
        UsingValidator((validator, db) =>
        {
            validator.Directory = (_, password) => password == "right" ? new() { Username = "Nancy" } : null;
            Assert.Equal(PasswordValidationResult.Invalid, validator.Validate("nancy", "wrong"));

            string? username = "Nancy";
            Assert.Equal(PasswordValidationResult.Valid, validator.Validate(ref username, "right"));
            Assert.Equal("Nancy", username);

            var user = Load(db);
            Assert.NotNull(user.Id);
            Assert.NotEqual(Guid.Empty, user.Id);
            Assert.Equal("Nancy", user.Login);
            Assert.Equal("ldap", user.Source);
            Assert.Equal((short)1, user.IsActive);
            Assert.Null(user.Email);
            Assert.NotNull(user.InsertDate);
            Assert.Equal(SystemUserId, user.InsertUserId);

            // the copy of the password is used for an hour
            Assert.Equal(2, validator.Asked);
            Assert.Equal(PasswordValidationResult.Valid, validator.Validate("Nancy", "right"));
            Assert.Equal(PasswordValidationResult.Invalid, validator.Validate("Nancy", "wrong"));
            Assert.Equal(2, validator.Asked);
        }, new UserEntityOptions { RowType = typeof(GuidUserRow), SystemUserId = SystemUserId });
    }

    [Fact]
    public void A_User_Is_Added_Without_Who_Inserted_It_When_The_System_User_Is_Not_Known()
    {
        UsingValidator((validator, db) =>
        {
            validator.Directory = (_, _) => new();
            Assert.Equal(PasswordValidationResult.Valid, validator.Validate("nancy", "right"));
            Assert.Null(Load(db).InsertUserId);
        });
    }

    [Fact]
    public void The_Copy_Of_The_Password_Is_Used_While_The_Directory_Cant_Be_Reached()
    {
        UsingValidator((validator, db) =>
        {
            validator.Directory = (_, _) => throw new TimeoutException();
            Assert.Equal(PasswordValidationResult.DirectoryError, validator.Validate("nancy", "right"));

            validator.Directory = (_, _) => new() { Email = "nancy@example.com" };
            Assert.Equal(PasswordValidationResult.Valid, validator.Validate("nancy", "right"));

            var old = DateTime.Now.AddHours(-2);
            Change(db, validator, row => row.LastDirectoryUpdate = old);
            validator.Directory = (_, _) => throw new TimeoutException();
            Assert.Equal(PasswordValidationResult.Valid, validator.Validate("nancy", "right"));
            Assert.Equal(PasswordValidationResult.Invalid, validator.Validate("nancy", "wrong"));

            // the directory decides again when it is back
            validator.Directory = (_, _) => null;
            Assert.Equal(PasswordValidationResult.Invalid, validator.Validate("nancy", "right"));

            validator.Directory = (_, _) => new();
            Assert.Equal(PasswordValidationResult.Valid, validator.Validate("nancy", "changed"));
            var user = Load(db);
            Assert.Equal("nancy@example.com", user.Email);
            Assert.True(user.LastDirectoryUpdate > old.AddHours(1));
            Assert.Equal(PasswordVerification.Success, passwordHash.Verify("changed", user.Hash, user.Salt));
        });
    }

    [Theory]
    [InlineData(true, PasswordValidationResult.UnknownSource)]
    [InlineData(false, PasswordValidationResult.Valid)] // without a directory, the copy is the password
    public void Another_Source_Is_Only_Refused_While_There_Is_A_Directory(bool hasDirectory, PasswordValidationResult expected)
    {
        UsingValidator((validator, db) =>
        {
            validator.Directory = (_, _) => new();
            validator.Validate("nancy", "right");
            Change(db, validator, row => row.Source = "xyz");
            validator.Directory = hasDirectory ? (_, _) => new() : null;
            Assert.Equal(expected, validator.Validate("nancy", "right"));
            Assert.Equal(1, validator.Asked);
        });
    }

    [Fact]
    public void Tells_When_The_User_Definition_Doesnt_Have_The_Password()
    {
        using var db = new MemoryDb();
        using var services = new ServiceCollection().AddCaching().BuildServiceProvider();
        var validator = new Validator(services.GetRequiredService<ITwoLevelCache>(), db, new PlainUserRetriever());
        var exception = Assert.Throws<InvalidOperationException>(() => validator.Validate("nancy", "right"));
        Assert.Contains(nameof(IPasswordUserDefinition), exception.Message, StringComparison.Ordinal);
    }

    private sealed class MemoryDb : MemoryDbBase
    {
        public MemoryDb()
        {
            System.Data.Common.DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);
            byKey["Default"] = new MemoryDbInstance("BaseUserPasswordValidatorTests_");
        }
    }
}
