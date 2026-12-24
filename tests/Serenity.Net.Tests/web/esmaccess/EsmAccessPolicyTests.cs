namespace Serenity.Web;

public class EsmAccessPolicyTests
{
    private const string Login = "Modules/Membership/Account/Login/LoginPage.js";
    private const string User = "Modules/Administration/User/UserPage.js";
    private const string Order = "Modules/Northwind/Order/OrderPage.js";

    // the login page shares a chunk with the user page, the user and order pages share another
    private static readonly string ManifestJson = JSON.Stringify(new
    {
        version = 1,
        entries = new[] { Login, User, Order },
        files = new Dictionary<string, int[]>
        {
            [Login] = [0],
            [User] = [1],
            [User + ".map"] = [1],
            [Order] = [2],
            ["_chunks/chunk-LOGIN.js"] = [0, 1],
            ["_chunks/chunk-PAGES.js"] = [1, 2],
            ["_chunks/chunk-ORDER.js"] = [2],
            ["assets/font.woff2"] = []
        }
    });

    private class TestLayoutScripts(Dictionary<string, string?> modules) : ILayoutScriptFileProvider
    {
        public IReadOnlyList<string> GetFiles() => [];
        public IReadOnlyList<string> GetAllFiles(bool module) => module ? [.. modules.Keys] : [];
        public string? GetPermission(string path) => modules.TryGetValue(path, out var p) ? p : null;
    }

    private static (EsmAccessPolicy policy, MockHostEnvironment env) Create(Action<EsmAccessControlOptions>? configure = null,
        Dictionary<string, string?>? layoutModules = null, string? manifest = null, string root = "esm/")
    {
        var env = new MockHostEnvironment();
        env.AddWebFile(root + EsmManifest.FileName, manifest ?? ManifestJson);
        var options = new EsmAccessControlOptions { Enabled = true };
        configure?.Invoke(options);
        var policy = new EsmAccessPolicy(env.WebRootFileProvider, options,
            layoutModules is null ? null : new TestLayoutScripts(layoutModules));
        return (policy, env);
    }

    private static void AssertPublic(EsmFileAccess access) => Assert.Equal(EsmFileAccessKind.Public, access.Kind);

    private static void AssertRestricted(EsmFileAccess access, params string[] permissions)
    {
        Assert.Equal(EsmFileAccessKind.Restricted, access.Kind);
        Assert.Equal(permissions.OrderBy(x => x), access.Permissions.OrderBy(x => x));
    }

    [Fact]
    public void Level1_Anonymous_Entries_And_The_Files_They_Reach_Are_Public()
    {
        var (policy, _) = Create();
        AssertPublic(policy.GetAccess("/esm/" + Login));
        AssertPublic(policy.GetAccess("/esm/_chunks/chunk-LOGIN.js"));
    }

    [Theory]
    [InlineData("/esm./")]
    [InlineData("/esm /")]
    [InlineData("/./esm/")]
    [InlineData("/x/../esm/")]
    [InlineData("\\esm\\")]
    [InlineData("//esm//")]
    public void Another_Spelling_Of_The_Path_Has_The_Same_Access(string root)
    {
        var (policy, _) = Create();
        AssertRestricted(policy.GetAccess(root + User), "?");
        AssertRestricted(policy.GetAccess(root + User + "."), "?");
        AssertRestricted(policy.GetAccess(root + User.Replace('/', '\\')), "?");
    }

    [Fact]
    public void Level1_Other_Files_Require_Default_Permission()
    {
        var (policy, _) = Create();
        AssertRestricted(policy.GetAccess("/esm/" + User), "?");
        AssertRestricted(policy.GetAccess("/esm/" + User + ".map"), "?");
        AssertRestricted(policy.GetAccess("/esm/_chunks/chunk-PAGES.js"), "?");
        AssertRestricted(policy.GetAccess("/esm/_chunks/chunk-ORDER.js"), "?");
    }

    [Fact]
    public void Files_No_Entry_Reaches_Are_Public()
    {
        var (policy, _) = Create();
        AssertPublic(policy.GetAccess("/esm/assets/font.woff2"));
    }

    [Fact]
    public void Level2_Uses_Longest_Matching_Pattern_And_Combines_Entries_Of_A_Chunk()
    {
        var (policy, _) = Create(o => o.Permissions = new()
        {
            ["Modules/**"] = "General",
            ["Modules/Administration/**"] = "Administration:General"
        });

        AssertRestricted(policy.GetAccess("/esm/" + User), "Administration:General");
        AssertRestricted(policy.GetAccess("/esm/" + Order), "General");
        AssertRestricted(policy.GetAccess("/esm/_chunks/chunk-PAGES.js"), "Administration:General", "General");
        // anonymous paths win over the permission patterns
        AssertPublic(policy.GetAccess("/esm/" + Login));
        AssertPublic(policy.GetAccess("/esm/_chunks/chunk-LOGIN.js"));
    }

    [Fact]
    public void Level2_Unmatched_Entries_Use_Default_Permission()
    {
        var (policy, _) = Create(o =>
        {
            o.Permissions = new() { ["Modules/Administration/**"] = "Administration:General" };
            o.DefaultPermission = "Default:Key";
        });

        AssertRestricted(policy.GetAccess("/esm/" + Order), "Default:Key");
    }

    [Fact]
    public void Layout_Modules_Use_Their_Own_Permission()
    {
        var (policy, _) = Create(layoutModules: new()
        {
            ["~/esm/" + Order] = "*",
            ["~/esm/" + User] = "Administration:Security"
        });

        AssertPublic(policy.GetAccess("/esm/" + Order));
        AssertPublic(policy.GetAccess("/esm/_chunks/chunk-ORDER.js"));
        // reached by a public layout module, so public
        AssertPublic(policy.GetAccess("/esm/_chunks/chunk-PAGES.js"));
        AssertRestricted(policy.GetAccess("/esm/" + User), "Administration:Security");
    }

    [Fact]
    public void Manifest_Is_Hidden()
    {
        var (policy, _) = Create();
        Assert.Equal(EsmFileAccessKind.Hidden, policy.GetAccess("/esm/" + EsmManifest.FileName).Kind);
        Assert.Equal(EsmFileAccessKind.Hidden, policy.GetAccess("/esm/BUILD.ESM-MANIFEST").Kind);
    }

    [Fact]
    public void Manifest_Has_No_Content_Type_So_Static_Files_Never_Serve_It()
    {
        // even when the access control is disabled, as static files return 404 for unknown file types
        Assert.False(new Microsoft.AspNetCore.StaticFiles.FileExtensionContentTypeProvider()
            .TryGetContentType(EsmManifest.FileName, out _));
    }

    [Fact]
    public void Files_Not_In_Manifest_Are_Entries_Of_Their_Own()
    {
        var (policy, _) = Create();
        AssertPublic(policy.GetAccess("/esm/bundles/script.bundle.js"));
        AssertRestricted(policy.GetAccess("/esm/Modules/Unknown.js"), "?");
    }

    [Fact]
    public void Precompressed_Variants_Have_The_Access_Of_The_File()
    {
        var (policy, _) = Create();
        AssertRestricted(policy.GetAccess("/esm/" + User + ".gz"), "?");
        AssertRestricted(policy.GetAccess("/esm/" + User + ".br"), "?");
        AssertPublic(policy.GetAccess("/esm/" + Login + ".br"));
    }

    [Theory]
    [InlineData("/esm/Modules\\Administration\\User\\UserPage.js")]
    [InlineData("/esm//Modules/Administration/User/UserPage.js")]
    [InlineData("/esm/modules/administration/user/userpage.js")]
    // Windows ignores a dot at the end of a folder name, and the server only resolves "/../"
    [InlineData("/esm/Modules./Administration./User/UserPage.js")]
    [InlineData("/esm/bundles\\..\\Modules\\Administration\\User\\UserPage.js")]
    [InlineData("/Content\\..\\esm/Modules/Administration/User/UserPage.js")]
    // and it resolves the parent folders before it ignores the dots and spaces
    [InlineData("/esm/ \\..\\Modules/Administration/User/UserPage.js")]
    [InlineData("/esm/...\\..\\Modules/Administration/User/UserPage.js")]
    [InlineData("/esm/. .\\..\\Modules/Administration/User/UserPage.js")]
    [InlineData("/esm/bundles/ \\..\\..\\Modules/Administration/User/UserPage.js")]
    [InlineData("/esm/bundles/.\\..\\Modules/Administration/User/UserPage.js")]
    [InlineData("/esm/ /Modules/Administration/User/UserPage.js")]
    public void Path_Variants_Are_Normalized(string path)
    {
        var (policy, _) = Create(o => o.Permissions = new() { ["Modules/Administration/**"] = "Administration:General" });
        AssertRestricted(policy.GetAccess(path), "Administration:General");
    }

    [Fact]
    public void Dots_And_Tildes_In_The_Names_Of_Actual_Files_Are_Allowed()
    {
        var (policy, _) = Create(manifest: ManifestJson.Replace("_chunks/chunk-LOGIN.js", "_chunks/chunk..~1.js"));
        AssertPublic(policy.GetAccess("/esm/_chunks/chunk..~1.js"));
        AssertRestricted(policy.GetAccess("/esm/Modules/.well-known/a..b.js"), "?");
    }

    [Fact]
    public void Esm_Folder_Is_Recognized_In_Any_Casing()
    {
        // the manifest is read from the folder as it is in the request path, so the folder is created with the
        // same casing here: a file system that is case sensitive, e.g. on Linux, has no "/ESM/" for an "esm"
        // folder, and nothing is served from there to control the access of
        var (policy, _) = Create(o => o.Permissions = new() { ["Modules/Administration/**"] = "Administration:General" },
            root: "ESM/");
        AssertRestricted(policy.GetAccess("/ESM/modules/administration/user/userpage.js"), "Administration:General");
    }

    [Fact]
    public void Paths_Outside_Esm_Folders_Are_Not_Handled()
    {
        var (policy, _) = Create();
        Assert.Equal(EsmFileAccessKind.NotHandled, policy.GetAccess("/Content/site.css").Kind);
        Assert.Equal(EsmFileAccessKind.NotHandled, policy.GetAccess("/esm/").Kind);
        Assert.Equal(EsmFileAccessKind.NotHandled, policy.GetAccess(null).Kind);
    }

    [Fact]
    public void Esm_Folder_Without_Manifest_Is_Not_Handled()
    {
        var (policy, _) = Create();
        Assert.Equal(EsmFileAccessKind.NotHandled, policy.GetAccess("/Some.Package/esm/" + User).Kind);
    }

    [Fact]
    public void Esm_Folder_Without_Manifest_Can_Be_Restricted_To_Logged_In_Users()
    {
        var (policy, _) = Create(o => o.MissingManifestPermission = "?");
        AssertRestricted(policy.GetAccess("/Some.Package/esm/" + User), "?");
        AssertRestricted(policy.GetAccess("/Some.Package/esm/" + Login), "?");
        // a folder with a manifest is not affected
        AssertPublic(policy.GetAccess("/esm/" + Login));
    }

    [Fact]
    public void Esm_Folder_Without_Manifest_Can_Require_A_Permission()
    {
        var (policy, _) = Create(o => o.MissingManifestPermission = " Administration:General ");
        AssertRestricted(policy.GetAccess("/Some.Package/esm/" + User), "Administration:General");
        AssertPublic(policy.GetAccess("/esm/" + Login));
    }

    [Theory]
    [InlineData("")]
    [InlineData(" ")]
    [InlineData(null)]
    public void Empty_Missing_Manifest_Permission_Denies(string? permission)
    {
        var (policy, _) = Create(o => o.MissingManifestPermission = permission!);
        AssertRestricted(policy.GetAccess("/Some.Package/esm/" + User), SpecialPermissionKeys.Deny);
    }

    [Fact]
    public void Esm_Folder_Without_Manifest_In_Allowed_Paths_Is_Not_Handled()
    {
        var (policy, _) = Create(o =>
        {
            o.MissingManifestPermission = SpecialPermissionKeys.Deny;
            o.MissingManifestAllowedPaths = "/lib/**; /Other.Package/esm/";
        });
        Assert.Equal(EsmFileAccessKind.NotHandled, policy.GetAccess("/lib/some-library/esm/index.js").Kind);
        Assert.Equal(EsmFileAccessKind.NotHandled, policy.GetAccess("/Other.Package/esm/" + User).Kind);
        AssertRestricted(policy.GetAccess("/Some.Package/esm/" + User), SpecialPermissionKeys.Deny);
    }

    [Fact]
    public void Allowed_Paths_Do_Not_Affect_An_Esm_Folder_With_A_Manifest()
    {
        var (policy, _) = Create(o => o.MissingManifestAllowedPaths = "/esm/");
        AssertRestricted(policy.GetAccess("/esm/" + User), "?");
    }

    [Fact]
    public void Added_Manifest_Replaces_The_Missing_Manifest_Access()
    {
        var (policy, env) = Create(o => o.MissingManifestPermission = SpecialPermissionKeys.Deny, root: "Other/");
        policy.ManifestCheckInterval = TimeSpan.Zero;
        AssertRestricted(policy.GetAccess("/Some.Package/esm/" + Login), SpecialPermissionKeys.Deny);

        env.AddWebFile("Some.Package/esm/" + EsmManifest.FileName, ManifestJson);
        AssertPublic(policy.GetAccess("/Some.Package/esm/" + Login));
    }

    [Fact]
    public void Package_Esm_Folder_Uses_Its_Own_Manifest()
    {
        var (policy, _) = Create(root: "Serenity.Extensions/esm/");
        AssertPublic(policy.GetAccess("/Serenity.Extensions/esm/" + Login));
        AssertRestricted(policy.GetAccess("/Serenity.Extensions/esm/" + User), "?");
        Assert.Equal(EsmFileAccessKind.NotHandled, policy.GetAccess("/esm/" + User).Kind);
    }

    [Fact]
    public void Unreadable_Manifest_Denies_By_Default()
    {
        var (policy, _) = Create(manifest: "not json");
        AssertRestricted(policy.GetAccess("/esm/_chunks/chunk-LOGIN.js"), "?");
        AssertPublic(policy.GetAccess("/esm/" + Login));
    }

    [Fact]
    public void Requests_For_Files_And_Folders_That_Do_Not_Exist_Are_Not_Kept_In_Memory()
    {
        var env = new MockHostEnvironment();
        env.AddWebFile("esm/" + EsmManifest.FileName, ManifestJson);
        env.AddWebFile("Some.Package/esm/index.js", "");
        var logger = new RecordingLogger();
        var policy = new EsmAccessPolicy(env.WebRootFileProvider, new EsmAccessControlOptions
        {
            Enabled = true,
            MissingManifestPermission = SpecialPermissionKeys.Deny
        }, logger: logger);

        // a result that is kept is returned again
        Assert.Same(policy.GetAccess("/esm/" + User), policy.GetAccess("/esm/" + User));
        Assert.NotSame(policy.GetAccess("/esm/none.js"), policy.GetAccess("/esm/none.js"));
        Assert.NotSame(policy.GetAccess("/None/esm/none.js"), policy.GetAccess("/None/esm/none.js"));

        policy.GetAccess("/Some.Package/esm/index.js");

        // the folder that exists is reported once, and the others are not
        Assert.Contains("/Some.Package/esm/", Assert.Single(logger.Entries).Message);
    }

    [Fact]
    public void Request_With_Another_Casing_Of_The_Folder_Does_Not_Turn_The_Control_Off()
    {
        // on a case sensitive file system, e.g. on Linux, there is no "/ESM/" folder
        var (policy, _) = Create();
        policy.ManifestCheckInterval = TimeSpan.Zero;
        AssertRestricted(policy.GetAccess("/esm/" + User), "?");

        policy.GetAccess("/ESM/" + User);
        policy.ManifestCheckInterval = TimeSpan.FromMinutes(1);
        AssertRestricted(policy.GetAccess("/esm/" + User), "?");
    }

    [Fact]
    public void Changed_Manifest_Is_Reloaded()
    {
        var (policy, env) = Create();
        policy.ManifestCheckInterval = TimeSpan.Zero;
        AssertRestricted(policy.GetAccess("/esm/_chunks/chunk-NEW.js"), "?");

        env.AddWebFile("esm/" + EsmManifest.FileName, JSON.Stringify(new
        {
            version = 1,
            entries = new[] { Login },
            files = new Dictionary<string, int[]> { ["_chunks/chunk-NEW.js"] = [0] }
        }));
        env.FileSystem.File.SetLastWriteTimeUtc(env.FileSystem.Path.Combine(env.WebRootPath, "esm", EsmManifest.FileName),
            DateTime.UtcNow.AddMinutes(1));

        AssertPublic(policy.GetAccess("/esm/_chunks/chunk-NEW.js"));
    }

    [Theory]
    [InlineData("/esm/Modules/ADMINI~1/User/UserPage.js")]
    [InlineData("/esm/Modules/Administration/User/USERPA~1.JS")]
    [InlineData("/esm/Modules/Administration/User/USERPA~1.JS.gz")]
    [InlineData("/esm/BUILD~1.ESM")]
    public void Alternate_Name_Of_A_File_Is_Not_Served(string path)
    {
        var (policy, _) = Create();
        Assert.Equal(EsmFileAccessKind.Hidden, policy.GetAccess(path).Kind);
    }

    [Fact]
    public void Alternate_Name_Of_A_Package_Folder_Is_Not_Served()
    {
        var (policy, _) = Create(root: "SERENI~1/esm/");
        Assert.Equal(EsmFileAccessKind.Hidden, policy.GetAccess("/SERENI~1/esm/" + User).Kind);
    }

    [Fact]
    public void Name_With_A_Tilde_In_The_Manifest_Is_Served()
    {
        var (policy, _) = Create(manifest: JSON.Stringify(new
        {
            version = 1,
            entries = new[] { "Page~1.js" },
            files = new Dictionary<string, int[]> { ["Page~1.js"] = [0] }
        }));
        AssertRestricted(policy.GetAccess("/esm/Page~1.js"), "?");
        AssertRestricted(policy.GetAccess("/esm/added~manually.js"), "?");
    }
}
