using Microsoft.Extensions.Options;

namespace Serenity.Web;

public class ScriptBundleManagerTests
{
    public ScriptBundleManagerTests()
    {
        BundleUtils.ClearVersionCache();
    }

    private static (ScriptBundleManager manager, MockDynamicScriptManager scripts,
        MockHostEnvironment env, ScriptBundlingOptions options, MockScriptMinifier minifier) Create(
        Action<ScriptBundlingOptions>? configure = null, IHttpContextAccessor? accessor = null,
        Action<MockHostEnvironment>? configureEnv = null)
    {
        var env = new MockHostEnvironment();
        configureEnv?.Invoke(env);
        var options = new ScriptBundlingOptions();
        configure?.Invoke(options);
        var scripts = new MockDynamicScriptManager();
        var minifier = new MockScriptMinifier();
        var manager = new ScriptBundleManager(Options.Create(options),
            new ScriptBundleBuilder(Options.Create(options), minifier, scripts, env, accessor),
            scripts, env, accessor);
        return (manager, scripts, env, options, minifier);
    }

    [Fact]
    public void Constructor_Throws_For_Null_Arguments()
    {
        var env = new MockHostEnvironment();
        var options = Options.Create(new ScriptBundlingOptions());
        var scripts = new MockDynamicScriptManager();
        var minifier = new MockScriptMinifier();
        var builder = new ScriptBundleBuilder(options, minifier, scripts, env);

        Assert.Throws<ArgumentNullException>(() =>
            new ScriptBundleManager(null!, builder, scripts, env));
        Assert.Throws<ArgumentNullException>(() =>
            new ScriptBundleManager(options, null!, scripts, env));
        Assert.Throws<ArgumentNullException>(() =>
            new ScriptBundleManager(options, builder, null!, env));
        Assert.Throws<ArgumentNullException>(() =>
            new ScriptBundleManager(options, builder, scripts, null!));
    }

    [Fact]
    public void Reset_With_No_Bundles_Disables_Bundling()
    {
        var (manager, _, _, _, _) = Create(options => options.Enabled = true);

        Assert.False(manager.IsEnabled);
        Assert.Empty(manager.GetBundleIncludes("App"));
    }

    [Fact]
    public void Reset_When_Disabled_Disables_Bundling()
    {
        var (manager, _, _, options, _) = Create();
        options.Enabled = false;
        options.Bundles["App"] = ["~/Scripts/a.js"];

        manager.Reset();

        Assert.False(manager.IsEnabled);
    }

    [Fact]
    public void File_Bundle_Registers_Dynamic_Script_And_Resolves_Includes()
    {
        var (manager, scripts, env, _, _) = Create(options =>
        {
            options.Enabled = true;
            options.Minimize = false;
            options.Bundles["App"] = ["~/Scripts/a.js"];
        });
        env.AddWebFile("Scripts/a.js", "var a = 1;");
        manager.Reset();

        Assert.True(manager.IsEnabled);
        Assert.True(scripts.IsRegistered("Bundle.App"));
        Assert.Equal(["~/Scripts/a.js"], manager.GetBundleIncludes("App"));
        Assert.Contains("var a = 1;", scripts.Registered["Bundle.App"].GetScript());
        Assert.Equal("/DynJS.axd/Bundle.App.js", manager.GetScriptBundle("~/Scripts/a.js"));
    }

    [Fact]
    public void Dynamic_Bundle_Resolves_Includes_And_Bundle_Url()
    {
        var (manager, scripts, _, _, _) = Create(options =>
        {
            options.Enabled = true;
            options.Bundles["App"] = ["dynamic://MyScript"];
        });
        scripts.SetScriptText("MyScript", "dynamic code");
        manager.Reset();

        Assert.Contains("dynamic code", scripts.Registered["Bundle.App"].GetScript());
        Assert.Equal("/DynJS.axd/Bundle.App.js", manager.GetScriptBundle("dynamic://MyScript"));
        Assert.Equal("/DynJS.axd/Unknown.js", manager.GetScriptBundle("dynamic://Unknown"));
    }

    [Fact]
    public void Missing_File_Produces_Error_Content()
    {
        var (manager, scripts, _, _, _) = Create(options =>
        {
            options.Enabled = true;
            options.Minimize = false;
            options.Bundles["App"] = ["~/Scripts/missing.js"];
        });

        var content = scripts.Registered["Bundle.App"].GetScript();

        Assert.Contains("!ERROR:", content);
        Assert.Contains("is not found", content);
    }

    [Fact]
    public void Missing_Dynamic_Script_Produces_Error_Content()
    {
        var (manager, scripts, _, _, _) = Create(options =>
        {
            options.Enabled = true;
            options.Bundles["App"] = ["dynamic://Missing"];
        });

        var content = scripts.Registered["Bundle.App"].GetScript();

        Assert.Contains("is not found", content);
    }

    [Fact]
    public void Minimize_Uses_Minifier_Result()
    {
        var (manager, scripts, env, _, minifier) = Create(options =>
        {
            options.Enabled = true;
            options.Minimize = true;
            options.UseMinJS = false;
            options.Bundles["App"] = ["~/Scripts/a.js"];
        });
        env.AddWebFile("Scripts/a.js", "var a = 1;");
        minifier.MinifyCallback = (_, _) => new ScriptMinifyResult { Code = "MINIFIED" };
        manager.Reset();

        Assert.Contains("MINIFIED", scripts.Registered["Bundle.App"].GetScript());
    }

    [Fact]
    public void Builder_Does_Not_Use_Minifier_When_Bundling_Is_Disabled()
    {
        var options = Options.Create(new ScriptBundlingOptions());
        Assert.False(options.Value.Enabled);
        Assert.True(options.Value.Minimize);
        var env = new MockHostEnvironment();
        env.AddWebFile("Scripts/a.js", "var original = 1;");
        var called = false;
        var minifier = new MockScriptMinifier
        {
            MinifyCallback = (_, _) => { called = true; return new ScriptMinifyResult { Code = "X" }; }
        };

        var bundle = new ScriptBundleBuilder(options, minifier, new MockDynamicScriptManager(), env)
            .BuildBundle(["~/Scripts/a.js"]);

        Assert.Contains("var original = 1;", bundle.GetScript());
        Assert.False(called);
    }

    [Fact]
    public void Minimize_Error_Keeps_Original_Content()
    {
        var (manager, scripts, env, _, minifier) = Create(options =>
        {
            options.Enabled = true;
            options.Minimize = true;
            options.UseMinJS = false;
            options.Bundles["App"] = ["~/Scripts/a.js"];
        });
        env.AddWebFile("Scripts/a.js", "ORIGINAL");
        minifier.MinifyCallback = (_, _) => new ScriptMinifyResult { Code = "", HasErrors = true };
        manager.Reset();

        Assert.Contains("ORIGINAL", scripts.Registered["Bundle.App"].GetScript());
    }

    [Fact]
    public void Minimize_Exception_Keeps_Original_Content()
    {
        var (manager, scripts, env, _, minifier) = Create(options =>
        {
            options.Enabled = true;
            options.Minimize = true;
            options.UseMinJS = false;
            options.Bundles["App"] = ["~/Scripts/a.js"];
        });
        env.AddWebFile("Scripts/a.js", "ORIGINAL");
        minifier.MinifyCallback = (_, _) => throw new InvalidOperationException("boom");
        manager.Reset();

        Assert.Contains("ORIGINAL", scripts.Registered["Bundle.App"].GetScript());
    }

    [Fact]
    public void UseMinJS_Prefers_Minified_File()
    {
        var (manager, scripts, env, _, _) = Create(options =>
        {
            options.Enabled = true;
            options.Minimize = true;
            options.UseMinJS = true;
            options.Bundles["App"] = ["~/Scripts/a.js"];
        });
        env.AddWebFile("Scripts/a.js", "ORIGINAL");
        env.AddWebFile("Scripts/a.min.js", "MINFILE");
        manager.Reset();

        Assert.Contains("MINFILE", scripts.Registered["Bundle.App"].GetScript());
    }

    [Fact]
    public void NoMinimize_List_Keeps_Original_Content()
    {
        var (manager, scripts, env, _, minifier) = Create(options =>
        {
            options.Enabled = true;
            options.Minimize = true;
            options.NoMinimize = ["~/Scripts/a.js"];
            options.Bundles["App"] = ["~/Scripts/a.js"];
        });
        env.AddWebFile("Scripts/a.js", "ORIGINAL");
        bool called = false;
        minifier.MinifyCallback = (_, _) => { called = true; return new ScriptMinifyResult { Code = "X" }; };
        manager.Reset();

        Assert.False(called);
        Assert.Contains("ORIGINAL", scripts.Registered["Bundle.App"].GetScript());
    }

    [Fact]
    public void Nested_Bundle_Key_Does_Not_Register_Source_Url()
    {
        var (manager, scripts, env, _, _) = Create(options =>
        {
            options.Enabled = true;
            options.Minimize = false;
            options.Bundles["Module/App"] = ["~/Scripts/a.js"];
        });
        env.AddWebFile("Scripts/a.js", "var a = 1;");
        manager.Reset();

        Assert.Equal("/Scripts/a.js", manager.GetScriptBundle("~/Scripts/a.js"));
    }

    [Fact]
    public void GetScriptBundle_Uses_PathBase_From_Context_Accessor()
    {
        var httpContext = new DefaultHttpContext();
        httpContext.Request.PathBase = "/app";
        var accessor = new MockHttpContextAccessor { HttpContext = httpContext };
        var (manager, _, env, _, _) = Create(options =>
        {
            options.Enabled = true;
            options.Minimize = false;
            options.Bundles["App"] = ["~/Scripts/a.js"];
        }, accessor);
        env.AddWebFile("Scripts/a.js", "var a = 1;");
        manager.Reset();

        Assert.Equal("/app/DynJS.axd/Bundle.App.js", manager.GetScriptBundle("~/Scripts/a.js"));
    }

    [Fact]
    public void GetScriptBundle_Throws_For_Null()
    {
        var (manager, _, _, _, _) = Create();
        Assert.Throws<ArgumentNullException>(() => manager.GetScriptBundle(null!));
    }

    [Fact]
    public void ScriptChanged_Raises_Bundle_Changed()
    {
        var (manager, scripts, _, _, _) = Create(options =>
        {
            options.Enabled = true;
            options.Bundles["App"] = ["dynamic://MyScript"];
        });
        scripts.SetScriptText("MyScript", "code");
        manager.Reset();
        scripts.ChangedNames.Clear();

        scripts.Changed("MyScript");

        Assert.Contains("Bundle.App", scripts.ChangedNames);
    }

    [Fact]
    public void ScriptsChanged_Notifies_Registered_Bundles_And_Resets()
    {
        var (manager, scripts, env, _, _) = Create(options =>
        {
            options.Enabled = true;
            options.Minimize = false;
            options.Bundles["App"] = ["~/Scripts/a.js"];
        });
        env.AddWebFile("Scripts/a.js", "var a = 1;");
        manager.Reset();

        manager.ScriptsChanged();

        Assert.Contains("Bundle.App", scripts.ChangedNames);
        Assert.True(manager.IsEnabled);
    }

    [Fact]
    public void ScriptsChanged_Does_Nothing_When_No_Bundles()
    {
        var (manager, scripts, _, _, _) = Create();

        manager.ScriptsChanged();

        Assert.Empty(scripts.ChangedNames);
    }

    [Fact]
    public void DoReplacements_Is_Applied_To_Bundle_Contents()
    {
        var (manager, scripts, env, _, _) = Create(options =>
        {
            options.Enabled = true;
            options.Minimize = false;
            options.Replacements["env"] = "dev";
            options.Bundles["App"] = ["~/Scripts/{env}.js"];
        });
        env.AddWebFile("Scripts/dev.js", "DEV");
        manager.Reset();

        Assert.Contains("DEV", scripts.Registered["Bundle.App"].GetScript());
    }

    [Fact]
    public void Reset_Skips_Empty_Blank_And_External_Entries()
    {
        var (manager, _, _, _, _) = Create(options =>
        {
            options.Enabled = true;
            options.Minimize = false;
            options.Bundles["Empty"] = [];
            options.Bundles["Blank"] = ["", " "];
            options.Bundles["Ext"] = ["http://external/lib.js"];
        });

        Assert.True(manager.IsEnabled);
    }

    [Fact]
    public void Dynamic_Bundle_Skips_Contained_Scripts_Without_Permission()
    {
        var (manager, scripts, _, _, _) = Create(options =>
        {
            options.Enabled = true;
            options.Bundles["App"] = ["dynamic://MyScript", "dynamic://Denied"];
        });
        scripts.SetScriptText("MyScript", "grantedCode");
        scripts.SetScriptText("Denied", "deniedCode");
        scripts.HasScriptPermissionCallback = name => name != "Denied";
        manager.Reset();

        var bundle = scripts.Registered["Bundle.App"];
        var code = bundle.GetScript();

        Assert.Contains("MyScript", scripts.CheckedRights);
        Assert.Contains("grantedCode", code, StringComparison.Ordinal);
        Assert.DoesNotContain("deniedCode", code, StringComparison.Ordinal);

        var suffix = ((ICacheSuffix)bundle).CacheSuffix;
        scripts.HasScriptPermissionCallback = null;
        Assert.NotEqual(suffix, ((ICacheSuffix)bundle).CacheSuffix);
    }

    [Fact]
    public void ExpandVersionVariable_Is_Applied_To_Bundle_Contents()
    {
        var (manager, scripts, _, _, _) = Create(options =>
        {
            options.Enabled = true;
            options.Minimize = false;
            options.Bundles["App"] = ["~/Scripts/vlib-{version}.js"];
        }, configureEnv: env => env.AddWebFile("Scripts/vlib-1.2.js", "JQUERY"));

        Assert.Contains("JQUERY", scripts.Registered["Bundle.App"].GetScript());
    }

    [Fact]
    public void ScriptsChanged_Resets_First_And_Raises_The_Changes_Outside_Of_Its_Lock()
    {
        var (manager, scripts, env, options, _) = Create(options =>
        {
            options.Enabled = true;
            options.Bundles["Old"] = ["~/a.js"];
        });
        env.AddWebFile("a.js", "a");
        options.Bundles.Remove("Old");
        options.Bundles["New"] = ["~/a.js"];

        scripts.ScriptChanged += _ =>
        {
            Assert.Equal(["~/a.js"], manager.GetBundleIncludes("New"));

            // e.g. a request, or the other bundle manager that handles a change at the same time
            Assert.True(Task.Run(() => manager.IsEnabled).Wait(TimeSpan.FromSeconds(3)), "The lock is held.");
        };

        manager.ScriptsChanged();

        Assert.Equal(["Bundle.New", "Bundle.Old"], scripts.ChangedNames.Order());
    }

    [Theory]
    [InlineData("~/Scripts/a.js")]
    [InlineData("/app/Scripts/a.js")]
    [InlineData("/APP/scripts/a.js")]
    public void GetScriptBundle_Finds_The_Bundle_In_A_Virtual_Folder(string url)
    {
        // the manager is created without a request
        var accessor = new MockHttpContextAccessor();
        var (manager, _, _, _, _) = Create(options =>
        {
            options.Enabled = true;
            options.Bundles["App"] = ["~/Scripts/a.js"];
        }, accessor);

        accessor.HttpContext = new DefaultHttpContext();
        accessor.HttpContext.Request.PathBase = "/app";

        Assert.StartsWith("/app/DynJS.axd/Bundle.App.js", manager.GetScriptBundle(url));
        Assert.Equal("/app/Scripts/other.js", manager.GetScriptBundle("~/Scripts/other.js"));
        Assert.Equal("/app/Scripts/other.js", manager.GetScriptBundle("/app/Scripts/other.js"));
        Assert.Equal("//cdn.example/a.js", manager.GetScriptBundle("//cdn.example/a.js"));
    }

    [Fact]
    public void Static_File_Is_Minified_Again_Only_When_It_Changes()
    {
        var (manager, scripts, env, _, minifier) = Create(options =>
        {
            options.Enabled = true;
            options.NoMinimize = ["~/no.js"];
            options.Bundles["App"] = ["~/a.js", "~/no.js", "~/pre.js", "dynamic://Dyn"];
            options.Bundles["Other"] = ["~/a.js"];
        });
        env.AddWebFile("a.js", "a1");
        env.AddWebFile("no.js", "no");
        env.AddWebFile("pre.js", "pre");
        env.AddWebFile("pre.min.js", "ready");
        scripts.SetScriptText("Dyn", "dyn");
        var minified = new List<string>();
        minifier.MinifyCallback = (content, _) =>
        {
            minified.Add(content);
            return new() { Code = "min(" + content + ")" };
        };

        var first = scripts.Registered["Bundle.App"].GetScript();
        Assert.Contains("min(a1)", first);
        Assert.Contains("ready", first);
        Assert.DoesNotContain("min(no)", first);
        Assert.Equal(first, scripts.Registered["Bundle.App"].GetScript());
        Assert.Contains("min(a1)", scripts.Registered["Bundle.Other"].GetScript());
        Assert.Equal(["a1", "dyn", "dyn"], minified.Order());

        env.AddWebFile("a.js", "a2");
        Assert.Contains("min(a2)", scripts.Registered["Bundle.App"].GetScript());

        manager.ScriptsChanged();
        env.AddWebFile("a.js", "a3");
        Assert.Contains("min(a3)", scripts.Registered["Bundle.App"].GetScript());
        Assert.Equal(["a1", "a2", "a3"], minified.Where(x => x != "dyn"));
    }

    [Fact]
    public void File_That_Can_Not_Be_Minified_Is_Tried_Again()
    {
        var (_, scripts, env, _, minifier) = Create(options =>
        {
            options.Enabled = true;
            options.Bundles["App"] = ["~/a.js"];
        });
        env.AddWebFile("a.js", "source");
        minifier.MinifyCallback = (_, _) => new() { Code = "broken", HasErrors = true };
        Assert.Contains("source", scripts.Registered["Bundle.App"].GetScript());

        minifier.MinifyCallback = (_, _) => throw new InvalidOperationException();
        Assert.Contains("source", scripts.Registered["Bundle.App"].GetScript());

        minifier.MinifyCallback = (_, _) => new() { Code = "minified" };
        Assert.Contains("minified", scripts.Registered["Bundle.App"].GetScript());
    }

    [Fact]
    public void File_Url_Can_Have_The_Virtual_Folder_In_Another_Case()
    {
        var (manager, scripts, _, _, _) = Create(options =>
        {
            options.Enabled = true;
            options.Minimize = false;
            options.Bundles["App"] = ["/App/Scripts/a.js"];
        }, new MockHttpContextAccessor { HttpContext = new DefaultHttpContext { Request = { PathBase = "/app" } } },
        env => env.AddWebFile("Scripts/a.js", "aaa"));

        manager.Reset();

        Assert.Contains("aaa", scripts.Registered["Bundle.App"].GetScript());
    }
}
