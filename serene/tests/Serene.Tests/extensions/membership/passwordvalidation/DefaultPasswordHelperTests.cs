namespace Serenity.Extensions;

public class DefaultPasswordHelperTests
{
    private const string InitialHash = "rfqpSPYs0ekFlPyvIRTXsdhE/qrTHFF+kKsAUla7pFkXL4BgLGlTe89GDX5DBysenMDj8AqbIZPybqvusyCjwQ";
    private const string InitialSalt = "hJf_F";

    private class UserRow : Row<UserRow.RowFields>, IPasswordRow, IDirectoryUserRow
    {
        public string? Source { get => fields.Source[this]; set => fields.Source[this] = value; }
        public string? PasswordHash { get => fields.PasswordHash[this]; set => fields.PasswordHash[this] = value; }
        public string? PasswordSalt { get => fields.PasswordSalt[this]; set => fields.PasswordSalt[this] = value; }
        public DateTime? LastDirectoryUpdate { get => fields.LastDirectoryUpdate[this]; set => fields.LastDirectoryUpdate[this] = value; }

        StringField IPasswordRow.PasswordHashField => fields.PasswordHash;
        StringField IPasswordRow.PasswordSaltField => fields.PasswordSalt;
        StringField IDirectoryUserRow.SourceField => fields.Source;
        DateTimeField IDirectoryUserRow.LastDirectoryUpdateField => fields.LastDirectoryUpdate;

        public class RowFields : RowFieldsBase
        {
            public StringField Source = null!;
            public StringField PasswordHash = null!;
            public StringField PasswordSalt = null!;
            public DateTimeField LastDirectoryUpdate = null!;
        }
    }

    // few rounds, as only the results matter here
    private static readonly PasswordHashService passwordHash = new(Options.Create(new MembershipSettings { PasswordHashIterations = 1000 }));

    private static UserRow User(string password = "serenity", string source = "site")
    {
        var (hash, salt) = passwordHash.Hash(password);
        return new() { Source = source, PasswordHash = hash, PasswordSalt = salt };
    }

    [Fact]
    public void Is_The_One_That_The_Migration_Gives_And_Any_Other_Hash_Of_It()
    {
        Assert.True(DefaultPasswordHelper.IsUsedBy(new UserRow { Source = "site", PasswordHash = InitialHash, PasswordSalt = InitialSalt }, passwordHash));
        // set again with a new salt, e.g. on the change password page
        Assert.True(DefaultPasswordHelper.IsUsedBy(User(), passwordHash));

        Assert.False(DefaultPasswordHelper.IsUsedBy(User("another"), passwordHash));
        Assert.False(DefaultPasswordHelper.IsUsedBy(User(source: "ldap"), passwordHash));
        Assert.False(DefaultPasswordHelper.IsUsedBy(new UserRow { Source = "site" }, passwordHash));
        Assert.False(DefaultPasswordHelper.IsUsedBy(new UserRow { Source = "sign", PasswordHash = "unassigned", PasswordSalt = "unassigned" }, passwordHash));
    }
}
