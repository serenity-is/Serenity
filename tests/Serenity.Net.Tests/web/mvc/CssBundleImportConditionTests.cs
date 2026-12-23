namespace Serenity.Web;

public class CssBundleImportConditionTests
{
    private static string BuildBundle(MockHostEnvironment env, params string[] files) => BuildBundle(env, null, files);

    private static string BuildBundle(MockHostEnvironment env, Action<CssBundlingOptions>? configure, params string[] files)
    {
        var container = new ServiceCollection();
        container.AddSingleton<IWebHostEnvironment>(env);
        container.AddSingleton<IPermissionService, MockPermissions>();
        container.AddCssBundling(options =>
        {
            options.Enabled = true;
            options.Minimize = false;
            options.UseMinCSS = false;
            options.Bundles["Test"] = [.. files.Select(x => x.StartsWith("dynamic://") ? x : "~/" + x)];
            configure?.Invoke(options);
        });

        var services = container.BuildServiceProvider();
        services.GetRequiredService<ICssBundleManager>();
        return (services.GetRequiredService<IDynamicScriptManager>().GetScriptText("CssBundle.Test") ?? "")
            .Replace("\r", "").Replace("\n", "").Trim();
    }

    private static MockHostEnvironment CreateEnvironment(params (string Path, string Content)[] files)
    {
        var env = new MockHostEnvironment();
        foreach (var (path, content) in files)
            env.AddWebFile(path, content);
        return env;
    }

    [Theory]
    [InlineData("@import\"b.css\";.a{}", ".b{}.a{}")]
    [InlineData("@import'b.css';.a{}", ".b{}.a{}")]
    [InlineData("@import/* x */\"b.css\"/* ; */;.a{}", ".b{}.a{}")]
    [InlineData("@IMPORT URL( \"b.css\" );.a{}", ".b{}.a{}")]
    [InlineData("@import url(b.css);.a{}", ".b{}.a{}")]
    [InlineData("@import \"b.css?v=1\";.a{}", ".b{}.a{}")]
    [InlineData("@charset \"utf-8\";@import \"b.css\";.a{}", ".b{}.a{}")]
    [InlineData("@layer x, y;@import \"b.css\";.a{}", "@layer x, y;.b{}.a{}")]
    [InlineData("@charset \"utf-8\";/* c */@layer x;@layer y;@import \"b.css\";.a{}", "@layer x;@layer y;.b{}.a{}")]
    public void Import_Is_Embedded_For_All_Spellings(string content, string expected)
    {
        var env = CreateEnvironment(("a.css", content), ("b.css", ".b{}"));

        Assert.Equal(expected, BuildBundle(env, "a.css"));
    }

    [Theory]
    [InlineData("print", "@media print{.b{}}")]
    [InlineData("screen and (min-width: 100px), print", "@media screen and (min-width: 100px), print{.b{}}")]
    [InlineData("(min-width: calc(1px + 2px))", "@media (min-width: calc(1px + 2px)){.b{}}")]
    [InlineData("layer", "@layer{.b{}}")]
    [InlineData("layer(base.forms)", "@layer base.forms{.b{}}")]
    [InlineData("LAYER( base )", "@layer base{.b{}}")]
    [InlineData("layer screen", "@media screen{@layer{.b{}}}")]
    [InlineData("supports(display: grid)", "@supports (display: grid){.b{}}")]
    [InlineData("supports(not (display: grid))", "@supports (not (display: grid)){.b{}}")]
    [InlineData("layer(base) supports(display: grid) screen",
        "@media screen{@supports (display: grid){@layer base{.b{}}}}")]
    public void Conditional_Import_Is_Embedded_In_Blocks(string condition, string expected)
    {
        var env = CreateEnvironment(("a.css", "@import \"b.css\" " + condition + ";.a{}"), ("b.css", ".b{}"));

        Assert.Equal(expected + ".a{}", BuildBundle(env, "a.css"));
    }

    [Fact]
    public void Conditional_Imports_Can_Be_Nested()
    {
        var env = CreateEnvironment(
            ("a.css", "@import \"sub/b.css\" screen;.a{}"),
            ("sub/b.css", "@import \"c.css\" layer(x);.b{}"),
            ("sub/c.css", ".c{background:url(i.png)}"));

        Assert.Equal("@media screen{@layer x{.c{background:url(../sub/i.png)}}.b{}}.a{}", BuildBundle(env, "a.css"));
    }

    [Fact]
    public void Layers_Keep_Their_Order()
    {
        var env = CreateEnvironment(
            ("a.css", "@layer reset, base, theme;@import \"theme.css\" layer(theme);@import \"reset.css\" layer(reset);.a{}"),
            ("theme.css", ".t{}"),
            ("reset.css", ".r{}"));

        Assert.Equal("@layer reset, base, theme;@layer theme{.t{}}@layer reset{.r{}}.a{}", BuildBundle(env, "a.css"));
    }

    [Theory]
    [InlineData("https://fonts.example/x.css?a=1&b=2", "https://fonts.example/x.css?a=1&b=2")]
    [InlineData("//cdn.example/x.css", "//cdn.example/x.css")]
    [InlineData("/absolute/x.css", "/absolute/x.css")]
    public void Imports_Of_Other_Addresses_Are_Moved_To_The_Top_Of_The_Bundle(string url, string expected)
    {
        var env = CreateEnvironment(
            ("first.css", ".first{}"),
            ("a.css", "@import url(\"" + url + "\") print;@import \"b.css\";.a{}"),
            ("b.css", ".b{}"));

        Assert.Equal("@import \"" + expected + "\" print;.first{}.b{}.a{}",
            BuildBundle(env, "first.css", "a.css"));
    }

    [Fact]
    public void Layers_Before_An_Import_That_Is_Moved_Keep_Their_Order()
    {
        var env = CreateEnvironment(
            ("first.css", "@layer one{.x{} @layer inner{.y{}}} @media print{@layer two{}}"),
            ("a.css", "@layer three;@import \"https://x.example/1.css\" layer(four);.a{}"),
            ("b.css", "@layer five;@import \"https://x.example/2.css\" layer(six);@layer seven{}"));

        Assert.StartsWith("@layer one,one.inner,two,three,four,five,six;" +
            "@import \"https://x.example/1.css\" layer(four);@import \"https://x.example/2.css\" layer(six);" +
            "@layer one{", BuildBundle(env, "first.css", "a.css", "b.css"));
    }

    [Theory]
    // a condition that is not known
    [InlineData("scope(x)", ".b{}")]
    [InlineData("layer(1x)", ".b{}")]
    [InlineData("screen and(min-width: 1px)", ".b{}")]
    // content that would be different in a block
    [InlineData("print", "@namespace svg url(http://www.w3.org/2000/svg);.b{}")]
    [InlineData("print", ".b{color:red")]
    [InlineData("print", ".b{}}")]
    [InlineData("print", ".b{} /* not closed")]
    [InlineData("print", ".b{content:\"not closed}\n")]
    [InlineData("print", "@import \"https://x.example/x.css\";.b{}")]
    public void Import_That_Can_Not_Be_Put_In_A_Block_Is_Moved_To_The_Top_With_Its_Address(string condition, string imported)
    {
        var env = CreateEnvironment(
            ("first.css", ".first{}"),
            ("sub/a.css", "@import \"../my%20dir/b.css?v=1\" " + condition + ";.a{}"),
            ("my dir/b.css", imported));

        Assert.Equal("@import \"../my%20dir/b.css?v=1\" " + condition + ";.first{}.a{}",
            BuildBundle(env, "first.css", "sub/a.css"));
    }

    [Theory]
    [InlineData(".b{content:\"}\"}")]
    [InlineData(".b{content:'\\'}'}")]
    [InlineData(".b{background:url(a}.png)}")]
    [InlineData(".b{}/* } */")]
    [InlineData(".b\\}{}")]
    [InlineData(".b[x='(']{}")]
    public void Braces_In_Strings_Comments_And_Addresses_Are_Not_Blocks(string imported)
    {
        var env = CreateEnvironment(("a.css", "@import \"b.css\" print;"), ("b.css", imported));

        Assert.StartsWith("@media print{.b", BuildBundle(env, "a.css"));
    }

    [Fact]
    public void Import_After_A_Layer_That_Follows_An_Import_Is_Not_Valid()
    {
        var env = CreateEnvironment(
            ("a.css", "@import \"b.css\";@layer x;@import \"c.css\";.a{}"),
            ("b.css", ".b{}"), ("c.css", ".c{}"));

        Assert.Equal(".b{}@layer x;@import \"c.css\";.a{}", BuildBundle(env, "a.css"));
    }

    [Fact]
    public void Rule_With_A_Block_Is_Not_The_Condition_Of_An_Import_Without_Semicolon()
    {
        var env = CreateEnvironment(("a.css", "@import \"b.css\"\n.a{color:red;}"), ("b.css", ".b{}"));

        Assert.Equal("@import \"b.css\".a{color:red;}", BuildBundle(env, "a.css"));
    }

    [Fact]
    public void Imports_Of_A_Bundle_In_The_Bundle_Are_Moved_To_The_Top()
    {
        var env = CreateEnvironment(
            ("first.css", ".first{}"),
            ("sub/a.css", "@layer x;@import \"https://x.example/x.css\" layer(y);.a{background:url(i.png)}"));

        Assert.Equal("@layer x,y;@import \"https://x.example/x.css\" layer(y);.first{}" +
            "@layer x,y;@layer x;.a{background:url(../sub/i.png)}",
            BuildBundle(env, options => options.Bundles["Inner"] = ["~/sub/a.css"],
                "first.css", "dynamic://CssBundle.Inner"));
    }

    [Fact]
    public void Dedup_Only_Skips_Files_That_Are_Embedded_Without_A_Condition()
    {
        var env = CreateEnvironment(
            ("a.css", "@import \"https://x.example/x.css\";@import \"https://x.example/x.css\";" +
                "@import \"b.css\" print;@import \"b.css\" print;@import \"c.css\";@import \"b.css\";@import \"c.css\" print;.a{}"),
            ("b.css", "@import \"c.css\";.b{}"),
            ("c.css", ".c{}"));

        Assert.Equal("@import \"https://x.example/x.css\";@media print{.c{}.b{}}.c{}.b{}.a{}",
            BuildBundle(env, options => options.DedupImports = true, "a.css"));
    }

    [Fact]
    public void Dedup_Is_Per_Request()
    {
        var env = CreateEnvironment(
            ("a.css", "@import \"common.css\";.a{}"),
            ("b.css", "@import \"common.css\";.b{}"),
            ("common.css", ".common{}"));
        var options = new CssBundlingOptions { Enabled = true, DedupImports = true };

        // another request for the bundle, e.g. of a user with other permissions, while this one is at the second file
        DynamicScript? bundle = null;
        string? other = null;
        var minifier = new MockCssMinifier();
        minifier.MinifyCallback = (content, _) =>
        {
            if (content.Contains(".a{", StringComparison.Ordinal) && other == null)
            {
                other = "";
                other = bundle!.GetScript();
            }
            return new CssMinifyResult { Code = content };
        };

        bundle = new CssBundleBuilder(options, new MockDynamicScriptManager(), minifier, env)
            .BuildBundle("../", ["~/a.css", "~/b.css"]);
        var content = bundle.GetScript();

        static string normalize(string? x) => x!.Replace("\r", "").Replace("\n", "");
        Assert.Equal(".common{}.a{}.b{}", normalize(content));
        Assert.Equal(".common{}.a{}.b{}", normalize(other));
    }

    [Theory]
    [InlineData("@import \"b.css\" screen;@import url(https://x.com/y.css);.a{}",
        "@import b.css screen;@import https://x.com/y.css;.a{}")]
    [InlineData("@import \"c.css\";@import \"b.css\" screen;@import url(https://x.com/y.css);.a{}",
        "@import https://x.com/y.css;.c{}@media screen{.b{}}.a{}")]
    [InlineData("@import url(https://x.com/y.css);@import \"b.css\" screen;.a{}",
        "@import https://x.com/y.css;@media screen{.b{}}.a{}")]
    public void Conditional_Import_Stays_Before_The_Ones_That_Are_Moved_To_The_Top(string content, string expected)
    {
        var env = CreateEnvironment(("a.css", content), ("b.css", ".b{}"), ("c.css", ".c{}"));

        Assert.Equal(expected, BuildBundle(env, "a.css").Replace("\"", "").Replace("../b.css", "b.css"));
    }
}
