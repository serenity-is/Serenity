using Microsoft.Extensions.Configuration;

namespace Serenity.Extensions;

public class PermissionGrantOptionsTests
{
    [Theory]
    [InlineData("*", "Northwind:General", true)]
    [InlineData("Northwind:*", "Northwind:Customer:Delete", true)]
    [InlineData("Northwind:*", "Meeting:General", false)]
    [InlineData("*:Delete", "Northwind:Customer:Delete", true)]
    [InlineData("*:Delete", "Northwind:Customer:Modify", false)]
    [InlineData("administration:security", "Administration:Security", true)]
    [InlineData("Administration:Security", "Administration:SecurityX", false)]
    [InlineData("N*d:*l", "Northwind:General", true)]
    public void PermissionPattern_Matches_Stars_Ignoring_Case(string pattern, string key, bool expected)
    {
        Assert.Equal(expected, PermissionPattern.IsMatch(pattern, key));
    }

    [Theory]
    // a name with spaces goes on up to the next pattern
    [InlineData("Role:Site Managers", "Role:Site Managers", PermissionGrantTier.SuperAdminOnly)]
    [InlineData("Role:Site Managers", "Role:Site", PermissionGrantTier.Grantable)]
    [InlineData("Role:Site Managers", "Managers", PermissionGrantTier.Grantable)]
    [InlineData("Role:Site Managers Northwind:General", "Role:Site Managers", PermissionGrantTier.SuperAdminOnly)]
    [InlineData("Role:Site Managers Northwind:General", "Northwind:General", PermissionGrantTier.SuperAdminOnly)]
    [InlineData("Role:Site Managers, Other", "Other", PermissionGrantTier.SuperAdminOnly)]
    [InlineData("Role:Site Managers\nOther", "Other", PermissionGrantTier.SuperAdminOnly)]
    [InlineData("Role:* !Role:Site Managers", "Role:Site Managers", PermissionGrantTier.Grantable)]
    [InlineData("Role:* !Role:Site Managers", "Role:Site Guests", PermissionGrantTier.SuperAdminOnly)]
    [InlineData("Northwind:General Other", "Other", PermissionGrantTier.SuperAdminOnly)]
    // an exclusion that is not for roles doesn't free one
    [InlineData("Role:* !*:Board", "Role:Board", PermissionGrantTier.SuperAdminOnly)]
    [InlineData("* !*:Board", "Some:Board", PermissionGrantTier.Grantable)]
    public void The_Name_Of_A_Role_Can_Have_Spaces_And_Is_Only_Matched_By_The_Patterns_For_Roles(string superAdminOnly, string key, PermissionGrantTier expected)
    {
        Assert.Equal(expected, new PermissionGrantOptions { Grantable = "*", HolderOnly = "", SuperAdminOnly = superAdminOnly }.GetTier(key));
    }

    [Theory]
    [InlineData("* !Role:Board", "Role:Board", PermissionGrantTier.HolderOnly)]
    [InlineData("* !Role:Board", "Role:Sales", PermissionGrantTier.Grantable)]
    [InlineData("* !*:Board", "Role:Board", PermissionGrantTier.Grantable)]
    public void A_Role_That_The_Grantable_List_Excludes_Is_Given_Only_By_Its_Members(string grantable, string key, PermissionGrantTier expected)
    {
        Assert.Equal(expected, new PermissionGrantOptions { Grantable = grantable, HolderOnly = "", SuperAdminOnly = "" }.GetTier(key));
    }

    [NestedPermissionKeys]
    private static class DeclaredKeys
    {
        [PermissionGrantTier(PermissionGrantTier.SuperAdminOnly)]
        public const string Secret = "Test:Secret";

        [PermissionGrantTier(PermissionGrantTier.HolderOnly)]
        public const string Held = "Test:Held";

        public const string Plain = "Test:Plain";

        public static class Nested
        {
            [PermissionGrantTier(PermissionGrantTier.HolderOnly)]
            public const string Deep = "Test:Deep";

            // declared twice, the most restrictive wins
            [PermissionGrantTier(PermissionGrantTier.SuperAdminOnly)]
            public const string HeldAgain = "Test:Held";
        }
    }

    [Fact]
    public void The_Declared_Tiers_Are_Collected_From_The_Permission_Key_Classes_And_Their_Nested_Ones()
    {
        var tiers = PermissionGrantDefaults.Collect(new Serenity.Testing.MockTypeSource([typeof(DeclaredKeys)]));
        Assert.Equal(3, tiers.Count);
        Assert.Equal(PermissionGrantTier.SuperAdminOnly, tiers["test:secret"]);
        Assert.Equal(PermissionGrantTier.SuperAdminOnly, tiers["Test:Held"]);
        Assert.Equal(PermissionGrantTier.HolderOnly, tiers["Test:Deep"]);
        Assert.False(tiers.ContainsKey(DeclaredKeys.Plain));
    }

    [Fact]
    public void A_Key_Gets_The_Most_Restrictive_Of_Its_Declared_Tier_And_The_Lists()
    {
        var declared = new Dictionary<string, PermissionGrantTier>(StringComparer.OrdinalIgnoreCase)
        {
            ["Test:Secret"] = PermissionGrantTier.SuperAdminOnly,
            ["Test:Held"] = PermissionGrantTier.HolderOnly
        };

        var options = new PermissionGrantOptions { Grantable = "*", SuperAdminOnly = "Test:Held" };
        // a broad list does not loosen a declared tier
        Assert.Equal(PermissionGrantTier.SuperAdminOnly, options.GetTier("Test:Secret", declared));
        // and a list can make a declared one stricter
        Assert.Equal(PermissionGrantTier.SuperAdminOnly, options.GetTier("Test:Held", declared));
        Assert.Equal(PermissionGrantTier.Grantable, options.GetTier("Test:Other", declared));
        // without the declared tiers, as before
        Assert.Equal(PermissionGrantTier.Grantable, options.GetTier("Test:Secret"));

        options.UseDefaultTiers = false;
        Assert.Equal(PermissionGrantTier.Grantable, options.GetTier("Test:Secret", declared));
    }

    [Fact]
    public void An_Exclusion_Takes_Keys_Out_Of_The_Patterns_Of_Its_Tier()
    {
        var options = new PermissionGrantOptions
        {
            Grantable = "*, !Northwind:Secret*",
            HolderOnly = "Administration:*, !Administration:Translation, !*:Export"
        };

        Assert.Equal(PermissionGrantTier.HolderOnly, options.GetTier("Administration:Security"));
        Assert.Equal(PermissionGrantTier.Grantable, options.GetTier("administration:translation"));
        Assert.Equal(PermissionGrantTier.Grantable, options.GetTier("Administration:Export"));
        // out of "Grantable", and matching no other tier
        Assert.Equal(PermissionGrantTier.HolderOnly, options.GetTier("Northwind:SecretOrders"));
        Assert.Equal(PermissionGrantTier.Grantable, options.GetTier("Northwind:General"));
    }

    [Fact]
    public void A_List_Of_Exclusions_Alone_Matches_Nothing_But_Takes_Away_The_Declared_Tier()
    {
        var declared = new Dictionary<string, PermissionGrantTier>(StringComparer.OrdinalIgnoreCase)
        {
            ["Administration:Settings"] = PermissionGrantTier.SuperAdminOnly,
            ["Administration:Security"] = PermissionGrantTier.SuperAdminOnly
        };

        var options = new PermissionGrantOptions
        {
            Grantable = "*",
            HolderOnly = "Administration:*",
            SuperAdminOnly = "!Administration:Settings"
        };

        // gets the tier of the other lists
        Assert.Equal(PermissionGrantTier.HolderOnly, options.GetTier("Administration:Settings", declared));
        // the others keep their declared tier
        Assert.Equal(PermissionGrantTier.SuperAdminOnly, options.GetTier("Administration:Security", declared));
        Assert.Equal(PermissionGrantTier.HolderOnly, options.GetTier("Administration:Translation", declared));
        Assert.Equal(PermissionGrantTier.Grantable, options.GetTier("Northwind:General", declared));
    }

    [Fact]
    public void Without_Settings_Everything_Is_Grantable()
    {
        var options = new PermissionGrantOptions();
        Assert.Equal(PermissionGrantTier.Grantable, options.GetTier("Administration:Security"));
    }

    [Fact]
    public void The_Most_Restrictive_Matching_Tier_Wins_And_A_Key_Matching_Nothing_Is_HolderOnly()
    {
        var options = new PermissionGrantOptions
        {
            Grantable = "Northwind:*",
            HolderOnly = "*:Delete",
            SuperAdminOnly = "Administration:Security"
        };

        Assert.Equal(PermissionGrantTier.Grantable, options.GetTier("Northwind:General"));
        Assert.Equal(PermissionGrantTier.HolderOnly, options.GetTier("Northwind:Customer:Delete"));
        Assert.Equal(PermissionGrantTier.SuperAdminOnly, options.GetTier("Administration:Security"));
        Assert.Equal(PermissionGrantTier.HolderOnly, options.GetTier("Meeting:General"));
    }

    [Fact]
    public void An_Empty_Grantable_List_Means_None()
    {
        var options = new PermissionGrantOptions { Grantable = "" };
        Assert.Equal(PermissionGrantTier.HolderOnly, options.GetTier("Northwind:General"));
    }

    [Fact]
    public void Lists_Are_Separated_By_Commas_Semicolons_Or_White_Space()
    {
        var options = new PermissionGrantOptions { SuperAdminOnly = "Administration:Security,Administration:Credentials;\nAudit:* Logs:*" };

        Assert.Equal(PermissionGrantTier.SuperAdminOnly, options.GetTier("Administration:Credentials"));
        Assert.Equal(PermissionGrantTier.SuperAdminOnly, options.GetTier("Audit:View"));
        Assert.Equal(PermissionGrantTier.SuperAdminOnly, options.GetTier("Logs:Read"));
        Assert.Equal(PermissionGrantTier.Grantable, options.GetTier("Administration:Translation"));
    }

    [Fact]
    public void A_Later_Settings_File_Or_Environment_Variable_Replaces_A_List_As_A_Whole()
    {
        var configuration = new ConfigurationBuilder()
            .AddJsonStream(Stream("""{ "PermissionGrants": { "HolderOnly": "Administration:*", "SuperAdminOnly": "Administration:Security, Administration:Credentials" } }"""))
            .AddInMemoryCollection(new Dictionary<string, string?> { ["PermissionGrants:SuperAdminOnly"] = "Administration:Security" })
            .Build();

        var options = configuration.GetSection(PermissionGrantOptions.SectionKey).Get<PermissionGrantOptions>()!;

        Assert.Equal(PermissionGrantTier.SuperAdminOnly, options.GetTier("Administration:Security"));
        Assert.Equal(PermissionGrantTier.HolderOnly, options.GetTier("Administration:Credentials"));
        Assert.Equal(PermissionGrantTier.Grantable, options.GetTier("Northwind:General"));
    }

    private static System.IO.MemoryStream Stream(string json) => new(System.Text.Encoding.UTF8.GetBytes(json));

    [Theory]
    [InlineData(null, null, PermissionGrantTier.Grantable)] // the permissions of the role decide
    [InlineData("*", null, PermissionGrantTier.Grantable)] // a pattern for all the permissions is not for the roles
    [InlineData("*:Board", "R*", PermissionGrantTier.Grantable)]
    [InlineData("Role:*", null, PermissionGrantTier.HolderOnly)]
    [InlineData("Role:*", "role:board", PermissionGrantTier.SuperAdminOnly)]
    [InlineData("Role:*, !Role:Board", null, PermissionGrantTier.Grantable)]
    [InlineData("Role:Sales", "Role:Auditors", PermissionGrantTier.Grantable)]
    public void The_Key_Of_A_Role_Gets_Only_The_Tier_Of_A_Pattern_For_Roles(string? holderOnly, string? superAdminOnly, PermissionGrantTier expected)
    {
        var options = new PermissionGrantOptions { Grantable = "Northwind:*", HolderOnly = holderOnly, SuperAdminOnly = superAdminOnly };
        Assert.Equal(expected, options.GetTier("Role:Board"));
    }
}
