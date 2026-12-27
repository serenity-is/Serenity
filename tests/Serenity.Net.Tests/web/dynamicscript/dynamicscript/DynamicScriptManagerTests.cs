namespace Serenity.Web;

public class DynamicScriptManagerTests
{
    private class TestScript : DynamicScript, IGetScriptData
    {
        public int GetScriptCalls { get; private set; }

        public override string GetScript()
        {
            GetScriptCalls++;
            return "TEST";
        }

        public object GetScriptData() => new { A = 1 };
    }

    private class NoDataScript : DynamicScript
    {
        public override string GetScript() => "NODATA";
    }

    private class NamedScript : DynamicScript, INamedDynamicScript
    {
        public string ScriptName => "Named.Test";
        public override string GetScript() => "NAMED";
    }

    private class CacheSuffixScript : TestScript, ICacheSuffix
    {
        public string CacheSuffix => "v1";
    }

    private static DynamicScriptManager Create(IPermissionService? permissions = null)
    {
        return new DynamicScriptManager(new TestTwoLevelCache(),
            permissions ?? new MockPermissions(), NullTextLocalizer.Instance);
    }

    [Fact]
    public void Constructor_Throws_For_Null_Arguments()
    {
        var cache = new TestTwoLevelCache();

        Assert.Throws<ArgumentNullException>(() =>
            new DynamicScriptManager(null!, new MockPermissions(), NullTextLocalizer.Instance));
        Assert.Throws<ArgumentNullException>(() =>
            new DynamicScriptManager(cache, null!, NullTextLocalizer.Instance));
    }

    [Fact]
    public void All_Spellings_Of_A_Name_Have_The_Same_Content()
    {
        var manager = Create();
        var script = new TestScript { Permission = "*" };
        manager.Register("Test.Script", script);

        Assert.Equal("TEST", manager.GetScriptText("Test.Script", json: false));
        Assert.Equal("TEST", manager.GetScriptText("test.script", json: false));
        Assert.Equal("TEST", manager.GetScriptText("TEST.SCRIPT", json: false));
        Assert.Equal(1, script.GetScriptCalls);

        manager.Changed("test.SCRIPT");
        manager.GetScriptText("Test.Script", json: false);
        Assert.Equal(2, script.GetScriptCalls);
    }

    [Fact]
    public void RegisteredScripts_Is_Registered_By_Default()
    {
        var manager = Create();

        Assert.True(manager.IsRegistered("RegisteredScripts"));
        Assert.Contains("RegisteredScripts", manager.GetRegisteredScriptNames());
        Assert.DoesNotContain("RegisteredScripts", manager.GetRegisteredScripts().Keys);
    }

    [Fact]
    public void Register_Throws_For_Null_Arguments()
    {
        var manager = Create();
        Assert.Throws<ArgumentNullException>(() => manager.Register(null!, new TestScript()));
        Assert.Throws<ArgumentNullException>(() => manager.Register("x", null!));
        Assert.Throws<ArgumentNullException>(() => manager.Register(null!));
    }

    [Fact]
    public void Register_And_GetScriptText_And_Include()
    {
        var manager = Create();
        manager.Register("Test", new TestScript());

        Assert.True(manager.IsRegistered("Test"));
        Assert.Equal("TEST", manager.GetScriptText("Test", false));
        Assert.StartsWith("Test.js?v=", manager.GetScriptInclude("Test"));
        Assert.StartsWith("Test.css?v=", manager.GetScriptInclude("Test", ".css"));
    }

    [Fact]
    public void Register_Named_Script_Uses_ScriptName()
    {
        var manager = Create();
        manager.Register(new NamedScript());

        Assert.True(manager.IsRegistered("Named.Test"));
        Assert.Equal("NAMED", manager.GetScriptText("Named.Test", false));
    }

    [Fact]
    public void GetScriptText_Returns_Null_For_Unknown()
    {
        var manager = Create();
        Assert.Null(manager.GetScriptText("Unknown", false));
    }

    [Fact]
    public void GetScriptInclude_Returns_Name_For_Unknown()
    {
        var manager = Create();
        Assert.Equal("Unknown", manager.GetScriptInclude("Unknown"));
    }

    [Fact]
    public void GetScriptText_Json_Uses_Script_Data()
    {
        var manager = Create();
        manager.Register("Test", new TestScript());

        var json = manager.GetScriptText("Test", json: true);

        Assert.Contains("\"A\":1", json);
    }

    [Fact]
    public void GetScriptText_Json_Throws_When_Not_IGetScriptData()
    {
        var manager = Create();
        manager.Register("NoData", new NoDataScript());

        var exception = Assert.Throws<ValidationError>(() => manager.GetScriptText("NoData", json: true));
        Assert.Contains("IGetScriptData", exception.Message);
    }

    [Fact]
    public void Changed_Raises_Event_And_Invalidates_Cache()
    {
        var manager = Create();
        var script = new TestScript();
        manager.Register("Test", script);
        string? changedName = null;
        manager.ScriptChanged += name => changedName = name;

        Assert.Equal("TEST", manager.GetScriptText("Test", false));
        manager.Changed("Test");
        Assert.Equal("Test", changedName);

        Assert.Equal("TEST", manager.GetScriptText("Test", false));
        Assert.Equal(2, script.GetScriptCalls);
    }

    [Fact]
    public void Changed_Throws_For_Null()
    {
        var manager = Create();
        Assert.Throws<ArgumentNullException>(() => manager.Changed(null!));
    }

    [Fact]
    public void IfNotRegistered_Calls_Factory_Only_Once()
    {
        var manager = Create();
        int calls = 0;

        manager.IfNotRegistered("Test", () => { calls++; return new TestScript(); });
        manager.IfNotRegistered("Test", () => { calls++; return new TestScript(); });

        Assert.Equal(1, calls);
        Assert.True(manager.IsRegistered("Test"));
    }

    [Fact]
    public void Reset_Invalidates_Cached_Content()
    {
        var manager = Create();
        var script = new TestScript();
        manager.Register("Test", script);

        Assert.Equal("TEST", manager.GetScriptText("Test", false));
        manager.Reset();
        Assert.Equal("TEST", manager.GetScriptText("Test", false));

        Assert.Equal(2, script.GetScriptCalls);
    }

    [Fact]
    public void HasScriptPermission_False_Without_Permission()
    {
        var manager = Create(new MockPermissions(_ => false));
        manager.Register("Perm", new TestScript { Permission = "X" });

        Assert.False(manager.HasScriptPermission("Perm"));
    }

    [Fact]
    public void HasScriptPermission_True_With_Permission()
    {
        var manager = Create(new MockPermissions(_ => true));
        manager.Register("Perm", new TestScript { Permission = "X" });

        Assert.True(manager.HasScriptPermission("Perm"));
    }

    [Fact]
    public void HasScriptPermission_True_For_Unknown()
    {
        var manager = Create();
        Assert.True(manager.HasScriptPermission("Unknown"));
    }

    [Fact]
    public void ReadScriptContent_Throws_AccessDenied_Without_Permission()
    {
        var manager = Create(new MockPermissions(_ => false));
        manager.Register("Perm", new TestScript { Permission = "X" });

        var exception = Assert.Throws<ValidationError>(() => manager.ReadScriptContent("Perm", false));
        Assert.Equal("AccessDenied", exception.ErrorCode);
    }

    [Fact]
    public void GetRegisteredScripts_Excludes_Scripts_Without_Permission()
    {
        var manager = Create(new MockPermissions(x => x == "Granted"));
        manager.Register("GrantedScript", new TestScript { Permission = "Granted" });
        manager.Register("DeniedScript", new TestScript { Permission = "Denied" });

        var registered = manager.GetRegisteredScripts();
        Assert.Contains("GrantedScript", registered.Keys);
        Assert.DoesNotContain("DeniedScript", registered.Keys);
    }

    [Fact]
    public void GetScriptCacheSuffix_Returns_Suffix_Of_CacheSuffix_Scripts()
    {
        var manager = Create();
        manager.Register("Suffixed", new ConcatenatedScript(
            [new ConcatenatedScriptPart(() => "x", getCacheSuffix: () => "abc")]));
        manager.Register("Plain", new TestScript());

        Assert.Contains("abc", manager.GetScriptCacheSuffix("Suffixed"), StringComparison.Ordinal);
        Assert.Null(manager.GetScriptCacheSuffix("Plain"));
        Assert.Null(manager.GetScriptCacheSuffix("Unknown"));
    }

    [Fact]
    public void ReadScriptContent_Returns_Null_For_Unknown()
    {
        var manager = Create();
        Assert.Null(manager.ReadScriptContent("Unknown", false));
    }

    [Fact]
    public void ReadScriptContent_Checks_Rights_And_Returns_Content()
    {
        var manager = Create(new MockPermissions(_ => false));
        manager.Register("Perm", new TestScript { Permission = "X" });

        Assert.Throws<ValidationError>(() => manager.ReadScriptContent("Perm", false));
    }

    [Fact]
    public void ReadScriptContent_Returns_Content()
    {
        var manager = Create();
        manager.Register("Test", new TestScript() { Permission = SpecialPermissionKeys.Public });

        var content = manager.ReadScriptContent("Test", false);

        Assert.NotNull(content);
        Assert.Equal("TEST", System.Text.Encoding.UTF8.GetString(content!.Content));
    }

    [Fact]
    public void CacheSuffix_Script_Include_Hash_Is_Unique_Until_Generated_Then_Stable()
    {
        var manager = Create();
        manager.Register("Test", new CacheSuffixScript());

        // a constant hash before generation could make browsers use a stale copy after a deployment
        Assert.DoesNotContain("v=-", manager.GetScriptInclude("Test"), StringComparison.Ordinal);

        manager.GetScriptText("Test", false);
        Assert.Equal(manager.GetScriptInclude("Test"), manager.GetScriptInclude("Test"));
    }

    [Theory, InlineData(null), InlineData("Group")]
    public void The_Address_Has_The_Hash_Of_A_Script_That_Is_Not_Generated_Yet(string? groupKey)
    {
        static DynamicScriptManager create(string? groupKey)
        {
            var manager = Create();
            manager.Register("Test", new TestScript { Permission = SpecialPermissionKeys.Public, GroupKey = groupKey });
            return manager;
        }

        var manager = create(groupKey);
        var include = manager.GetScriptInclude("Test");

        Assert.Equal("Test.js?v=" + ((ScriptContent)manager.ReadScriptContent("Test", false)!).Hash, include);
        // e.g. after a restart
        Assert.Equal(include, create(groupKey).GetScriptInclude("Test"));
    }

    [Fact]
    public void The_Address_Of_A_Script_That_Fails_Has_A_Temporary_Value()
    {
        var manager = Create();
        manager.Register("Test", new FailingScript { Permission = SpecialPermissionKeys.Public });

        Assert.StartsWith("Test.js?v=", manager.GetScriptInclude("Test"));
        Assert.Throws<InvalidOperationException>(() => manager.GetScriptText("Test", false));
    }

    [Fact]
    public void Asking_For_The_Address_Does_Not_Generate_A_Script_That_Is_Not_Allowed_Or_Not_Kept()
    {
        var manager = new DynamicScriptManager(new NullTwoLevelCache(), new MockPermissions(x => x == "Yes"), NullTextLocalizer.Instance);
        var denied = new FailingScript { Permission = "No" };
        var notKept = new FailingScript { Permission = "Yes", Expiration = TimeSpan.FromSeconds(-1) };
        manager.Register("Denied", denied);
        manager.Register("NotKept", notKept);

        Assert.StartsWith("Denied.js?v=", manager.GetScriptInclude("Denied"));
        Assert.StartsWith("NotKept.js?v=", manager.GetScriptInclude("NotKept"));
        Assert.Equal(0, denied.Calls);
        Assert.Equal(0, notKept.Calls);
    }

    private class FailingScript : DynamicScript
    {
        public int Calls { get; private set; }

        public override string GetScript()
        {
            Calls++;
            throw new InvalidOperationException("Fails");
        }
    }

    [Fact]
    public void The_List_Of_Scripts_Asks_For_Each_Permission_Once()
    {
        var asked = new List<string>();
        var permissions = new MockPermissions(x => { asked.Add(x); return x != "B"; });
        var manager = new DynamicScriptManager(new NullTwoLevelCache(), permissions, NullTextLocalizer.Instance);
        foreach (var (name, permission) in new[] { ("One", "A"), ("Two", "A"), ("Three", "B"), ("Four", "B"), ("Five", "A|B") })
            manager.Register(name, new TestScript { Permission = permission });

        Assert.Equal(["Five", "One", "Two"], manager.GetRegisteredScripts().Keys.Order());
        Assert.Equal(asked.Distinct().Count(), asked.Count);
    }

    [Fact]
    public void GroupKey_Uses_Local_Store()
    {
        var manager = Create();
        var script = new TestScript { GroupKey = "Group" };
        manager.Register("Test", script);

        Assert.Equal("TEST", manager.GetScriptText("Test", false));
        Assert.Equal("TEST", manager.GetScriptText("Test", false));
        Assert.Equal(1, script.GetScriptCalls);
    }

    [Theory]
    [InlineData(null, false)]
    [InlineData(null, true)]
    [InlineData("Group", false)]
    public void Other_Spellings_Of_The_Name_Use_The_Same_Copy(string? groupKey, bool json)
    {
        var manager = Create();
        manager.Register("Some.Test", new CacheSuffixScript { GroupKey = groupKey, Permission = SpecialPermissionKeys.Public });

        var content = manager.ReadScriptContent("Some.Test", json);
        foreach (var name in new[] { "some.test", "SOME.TEST", "sOmE.tEsT" })
            Assert.Same(content, manager.ReadScriptContent(name, json));

        if (!json)
            Assert.Equal("some.TEST.js?v=" + ((ScriptContent)content!).Hash, manager.GetScriptInclude("some.TEST"));
    }

    [Fact]
    public void Changed_Invalidates_The_Copy_Of_Other_Spellings_Of_The_Name()
    {
        var manager = Create();
        var script = new TestScript();
        manager.Register("Test", script);

        manager.GetScriptText("test", false);
        manager.Changed("Test");
        manager.GetScriptText("test", false);

        Assert.Equal(2, script.GetScriptCalls);
    }

    [Fact]
    public void ScriptChanged_Can_Be_Removed()
    {
        var manager = Create();
        int calls = 0;
        void handler(string _) => calls++;

        manager.ScriptChanged += handler;
        manager.ScriptChanged -= handler;
        manager.Changed("Test");

        Assert.Equal(0, calls);
    }

    [Fact]
    public void PeekScriptHash_Throws_For_Null_Name()
    {
        var manager = Create();
        Assert.Throws<ArgumentNullException>(() => manager.PeekScriptHash(null!, new TestScript()));
    }

    [Fact]
    public void GetRegisteredScripts_Includes_Registered_Scripts()
    {
        var manager = Create();
        manager.Register("Test", new TestScript { Permission = SpecialPermissionKeys.Public });

        var scripts = manager.GetRegisteredScripts();

        Assert.True(scripts.ContainsKey("Test"));
        Assert.False(scripts.ContainsKey("RegisteredScripts"));
    }

    [Fact]
    public void GetScriptInclude_Invalidates_Cached_Content_After_Change()
    {
        var manager = Create();
        var script = new TestScript();
        manager.Register("Test", script);

        Assert.Equal("TEST", manager.GetScriptText("Test", false));
        manager.Changed("Test");

        Assert.StartsWith("Test.js?v=", manager.GetScriptInclude("Test"));
    }

    [Fact]
    public void GroupKey_Content_Is_Invalidated_After_Change()
    {
        var manager = Create();
        var script = new TestScript { GroupKey = "Group" };
        manager.Register("Test", script);

        Assert.Equal("TEST", manager.GetScriptText("Test", false));
        manager.Changed("Test");

        Assert.Equal("TEST", manager.GetScriptText("Test", false));
        Assert.StartsWith("Test.js?v=", manager.GetScriptInclude("Test"));
    }
}
