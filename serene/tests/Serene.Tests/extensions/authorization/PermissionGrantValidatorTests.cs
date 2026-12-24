namespace Serenity.Extensions;

public class PermissionGrantValidatorTests
{
    [NestedPermissionKeys]
    private static class TestKeys
    {
        [ImplicitPermission(Hidden)]
        public const string Visible = "Test:Visible";

        public const string Hidden = "Administration:Hidden";

        [PermissionGrantTier(PermissionGrantTier.SuperAdminOnly)]
        public const string Declared = "Test:Declared";
    }

    private sealed class GrantedPermissions(Dictionary<string, string[]> byUserId) : IUserGrantedPermissionsProvider
    {
        /// <summary>The users whose permissions were read, in order.</summary>
        public List<string> Reads { get; } = [];

        public IEnumerable<string> GetGrantedPermissions(string userId)
        {
            Reads.Add(userId);
            return byUserId.TryGetValue(userId, out var keys) ? keys : [];
        }
    }

    /// <summary>An elevation handler that tells whether the password was confirmed lately, and counts the checks.</summary>
    private sealed class TestElevation(bool elevated) : IElevationHandler
    {
        public int Checks;

        public void AppendElevationTokenToCookies() { }

        public void ValidateElevationToken()
        {
            Checks++;
            if (!elevated)
                throw new ValidationError("RequiresElevation", "Token not found");
        }

        public void DeleteToken() { }
    }

    private sealed class ListedKeys(params string[] keys) : IPermissionKeyLister
    {
        public IEnumerable<string> ListPermissionKeys(bool includeRoles) => keys;
    }

    private static PermissionGrantValidator Validator(string username, Func<string, bool> has, IUserGrantedPermissionsProvider? granted = null,
        IPermissionKeyLister? keyLister = null, IElevationHandler? elevation = null, Action<PermissionGrantOptions>? configure = null)
    {
        var grants = new PermissionGrantOptions
        {
            HolderOnly = "Administration:*",
            SuperAdminOnly = "Administration:Security"
        };
        configure?.Invoke(grants);

        return new PermissionGrantValidator(new MockPermissions(has), new MockUserAccessor(() => username),
            Options.Create(grants), Options.Create(new PermissionServiceOptions()),
            new MemoryCache(new MemoryCacheOptions()), new MockTypeSource([typeof(TestKeys)]), NullTextLocalizer.Instance, granted,
            keyLister, elevation);
    }

    private static IUserDefinition User(string id, string username) =>
        new MockUserDefinition(id, username);

    [Fact]
    public void A_Key_That_Declares_Its_Tier_Gets_It_Unless_The_Declared_Tiers_Are_Turned_Off()
    {
        // the settings list it nowhere, so it would be grantable by them alone
        Assert.Equal(PermissionGrantDenial.SuperAdminOnly, Validator("sec", _ => true).GetDenial(TestKeys.Declared));
        Assert.True(Validator("sec", _ => true).IsSensitive(TestKeys.Declared));

        Assert.Null(Validator("sec", _ => false, configure: x => x.UseDefaultTiers = false).GetDenial(TestKeys.Declared));
    }

    [Fact]
    public void An_Admin_Grants_The_Grantable_Ones_And_The_HolderOnly_Ones_That_The_Admin_Has()
    {
        var validator = Validator("sec", x => x == "Administration:Security" || x == "Administration:Translation");

        Assert.Null(validator.GetDenial("Northwind:General"));
        Assert.Null(validator.GetDenial("Administration:Translation"));
        Assert.Equal(PermissionGrantDenial.NotHeld, validator.GetDenial("Administration:DataExplorer"));
        // having it is not enough for a super admin only one
        Assert.Equal(PermissionGrantDenial.SuperAdminOnly, validator.GetDenial("Administration:Security"));

        var error = Assert.Throws<ValidationError>(() => validator.ValidateGrants(["Northwind:General", "Administration:DataExplorer"]));
        Assert.Equal("Administration:DataExplorer", error.Arguments);
        validator.ValidateGrants(["Northwind:General", "Administration:Translation"]);
    }

    [Theory]
    [InlineData("Role:Sales (EU)")]
    [InlineData("Role:R&D")]
    [InlineData("Role:Sales | Support")]
    public void The_Name_Of_A_Role_Is_Not_An_Expression(string roleKey)
    {
        // the permission service would say that the user has e.g. "Role:R" or "D"
        PermissionGrantValidator validator(params string[] granted) => Validator("sec", _ => true, new GrantedPermissions(new() { [MockUserAccessor.MockUserId("sec")] = granted }),
            configure: x => x.HolderOnly = "Role:*");

        Assert.Equal(PermissionGrantDenial.NotHeld, validator("Role:Sales", "Role:R", "Support").GetDenial(roleKey));
        Assert.Null(validator(roleKey.ToUpperInvariant()).GetDenial(roleKey));
    }

    [Fact]
    public void The_Permissions_Of_The_User_Are_Read_Once_For_Many_Keys()
    {
        var sec = MockUserAccessor.MockUserId("sec");
        string[] keys = ["Administration:A|1", "Northwind:General", "administration:a|2", "Administration:A|3", "Administration:A|4", "Administration:Security"];
        var granted = new GrantedPermissions(new() { [sec] = ["Administration:A|1", "Administration:A|2"], ["2"] = keys });
        var validator = Validator("sec", _ => false, granted);

        var denied = new Serenity.Extensions.Endpoints.PermissionGrantEndpoint().List(new() { PermissionKeys = [.. keys, null, ""] }, validator).Denied;
        Assert.Equal(new Dictionary<string, string>
        {
            ["Administration:A|3"] = "NotHeld",
            ["Administration:A|4"] = "NotHeld",
            ["Administration:Security"] = "SuperAdminOnly"
        }, denied);
        Assert.Equal([sec], granted.Reads);

        granted.Reads.Clear();
        validator.ValidateGrants([keys[0], keys[2], keys[1]]);
        Assert.Equal([sec], granted.Reads);
        // the first one that is denied is told
        Assert.Equal("Administration:A|3", Assert.Throws<ValidationError>(() => validator.ValidateGrants(keys)).Arguments);

        granted.Reads.Clear();
        Assert.Equal(PermissionGrantDenial.NotHeld, validator.GetUserDenial(User("2", "nancy")));
        Assert.Equal(["2", sec], granted.Reads);
    }

    /// <summary>A validator of an application that is older than <see cref="IPermissionGrantValidator.GetDenials"/>.</summary>
    private sealed class OwnValidator(params string[] denied) : IPermissionGrantValidator
    {
        public bool IsSuperAdmin => false;
        public PermissionGrantDenial? GetDenial(string permissionKey) => denied.Contains(permissionKey) ? PermissionGrantDenial.NotHeld : null;
        public PermissionGrantDenial? GetUserDenial(IUserDefinition user) => null;
        public bool IsSensitive(string permissionKey) => false;
        public void ValidateGrants(IEnumerable<string> permissionKeys) { }
        public void ValidateListed(IEnumerable<string> permissionKeys) { }
        public void ValidateUser(IUserDefinition user) { }
    }

    [Fact]
    public void A_Validator_Without_A_Check_Of_Many_Keys_Checks_Each_Of_Them()
    {
        IPermissionGrantValidator validator = new OwnValidator("Test:B", "Test:D");
        var denials = validator.GetDenials(["Test:A", "Test:B", null, "Test:C", "Test:D", "test:b"]);
        Assert.Equal(["Test:B", "Test:D"], denials.Keys.Order());
        Assert.Equal(PermissionGrantDenial.NotHeld, denials["test:B"]);
        Assert.Empty(validator.GetDenials(null));
    }

    /// <summary>A validator of an application with a rule of its own, which can only have one by implementing the interface again.</summary>
    private sealed class DerivedValidator() : PermissionGrantValidator(new MockPermissions(_ => true), new MockUserAccessor(() => "sec"),
        Options.Create(new PermissionGrantOptions { SuperAdminOnly = "Administration:Security" }), Options.Create(new PermissionServiceOptions()),
        new MemoryCache(new MemoryCacheOptions()), new MockTypeSource(Type.EmptyTypes), NullTextLocalizer.Instance), IPermissionGrantValidator
    {
        public new PermissionGrantDenial? GetDenial(string permissionKey) =>
            permissionKey.StartsWith("HR:", StringComparison.Ordinal) ? PermissionGrantDenial.NotHeld : base.GetDenial(permissionKey);
    }

    [Fact]
    public void The_Rule_Of_A_Derived_Validator_Is_Also_Asked_For_Many_Keys()
    {
        IPermissionGrantValidator validator = new DerivedValidator();
        Assert.Equal(new Dictionary<string, PermissionGrantDenial>
        {
            ["Administration:Security"] = PermissionGrantDenial.SuperAdminOnly,
            ["HR:Salaries"] = PermissionGrantDenial.NotHeld
        }, validator.GetDenials(["Northwind:General", "HR:Salaries", "Administration:Security"]));
    }

    [Fact]
    public void A_Permission_Is_Checked_With_The_Ones_It_Implies()
    {
        var validator = Validator("sec", _ => false);
        Assert.Equal(PermissionGrantDenial.NotHeld, validator.GetDenial(TestKeys.Visible));
        Assert.Null(Validator("sec", x => x == TestKeys.Hidden).GetDenial(TestKeys.Visible));
    }

    [Fact]
    public void A_Super_Admin_Grants_Anything()
    {
        var validator = Validator("admin", _ => false);
        Assert.True(validator.IsSuperAdmin);
        Assert.Null(validator.GetDenial("Administration:Security"));
        validator.ValidateGrants(["Administration:Security", "Administration:DataExplorer"]);
    }

    [Fact]
    public void A_Permission_That_Is_Not_Grantable_By_Anyone_Or_Implies_One_Is_Sensitive()
    {
        var validator = Validator("sec", _ => true);
        Assert.False(validator.IsSensitive("Northwind:General"));
        Assert.True(validator.IsSensitive("Administration:Translation"));
        Assert.True(validator.IsSensitive("Administration:Security"));
        // grantable itself, but it implies a holder-only one
        Assert.True(validator.IsSensitive(TestKeys.Visible));
    }

    [Fact]
    public void Granting_A_Sensitive_Permission_Needs_The_Password_Confirmed_Lately_Also_For_A_Super_Admin()
    {
        foreach (var username in new[] { "sec", "admin" })
        {
            var notElevated = new TestElevation(false);
            var validator = Validator(username, _ => true, elevation: notElevated);
            validator.ValidateGrants(["Northwind:General"]);
            Assert.Equal(0, notElevated.Checks);

            var error = Assert.Throws<ValidationError>(() => validator.ValidateGrants(["Northwind:General", "Administration:Translation"]));
            Assert.Equal("RequiresElevation", error.ErrorCode);

            var elevated = new TestElevation(true);
            Validator(username, _ => true, elevation: elevated).ValidateGrants(["Administration:Translation"]);
            Assert.Equal(1, elevated.Checks);
        }
    }

    [Fact]
    public void A_Denied_Grant_Is_Told_Before_The_Password_Is_Asked_For()
    {
        var elevation = new TestElevation(false);
        var error = Assert.Throws<ValidationError>(() =>
            Validator("sec", _ => false, elevation: elevation).ValidateGrants(["Administration:DataExplorer"]));
        Assert.Equal("PermissionGrantDenied", error.ErrorCode);
        Assert.Equal(0, elevation.Checks);
    }

    [Fact]
    public void Only_Listed_Permissions_Can_Be_Added_Also_By_A_Super_Admin()
    {
        var keys = new ListedKeys("Northwind:General", "Administration:Security");
        foreach (var validator in new[] { Validator("sec", _ => true, keyLister: keys), Validator("admin", _ => false, keyLister: keys) })
        {
            validator.ValidateListed(["northwind:general", "Administration:Security"]);
            foreach (var key in new[] { "ImpersonateAs", "*", "Role:Administrators", "Northwind:Genral" })
            {
                var error = Assert.Throws<ValidationError>(() => validator.ValidateListed(["Northwind:General", key]));
                Assert.Equal("PermissionNotListed", error.ErrorCode);
                Assert.Equal(key, error.Arguments);
            }
        }

        // without a lister, any key, other than the one of a role
        Validator("sec", _ => false).ValidateListed(["Anything"]);
        Assert.Equal("PermissionNotListed", Assert.Throws<ValidationError>(() =>
            Validator("admin", _ => false).ValidateListed(["role:Administrators"])).ErrorCode);
    }

    [Fact]
    public void An_Admin_Changes_Only_The_Accounts_Whose_Permissions_The_Admin_Could_Grant()
    {
        var granted = new GrantedPermissions(new()
        {
            ["2"] = ["Northwind:General"],
            ["3"] = ["Northwind:General", "Administration:Security"],
            ["4"] = ["Administration:DataExplorer"]
        });
        var validator = Validator("sec", x => x == "Administration:Security", granted);

        Assert.Null(validator.GetUserDenial(User("2", "nancy")));
        Assert.Equal(PermissionGrantDenial.SuperAdminOnly, validator.GetUserDenial(User("3", "andrew")));
        Assert.Equal(PermissionGrantDenial.NotHeld, validator.GetUserDenial(User("4", "janet")));
        Assert.Equal(PermissionGrantDenial.SuperAdminOnly, validator.GetUserDenial(User("1", "admin")));
        Assert.Throws<ValidationError>(() => validator.ValidateUser(User("1", "admin")));

        // the own account, and any account for a super admin
        Assert.Null(validator.GetUserDenial(User("9", "sec")));
        Assert.Null(Validator("admin", _ => false, granted).GetUserDenial(User("3", "andrew")));
    }
}
