using System.Net;

namespace Serenity.Reporting;

public class HtmlReportPdfRendererTests
{
    private class FakeConverter : IHtmlToPdfConverter
    {
        public IHtmlToPdfOptions? Options { get; private set; }
        public byte[] Bytes { get; set; } = [1, 2, 3];

        public byte[] Convert(IHtmlToPdfOptions options)
        {
            Options = options;
            return Bytes;
        }
    }

    private class FakeWkConverter : IWKHtmlToPdfConverter
    {
        public byte[] Convert(IHtmlToPdfOptions options) => [4, 5, 6];
        public string? GetExecutablePath() => "wkhtmltopdf";
    }

    private class TestRenderUrl : HtmlReportRenderUrl
    {
        public bool Disposed { get; private set; }
        public bool ThrowOnTemporaryFolders { get; set; }

        public override IEnumerable<string> GetTemporaryFolders()
        {
            if (ThrowOnTemporaryFolders)
                throw new InvalidOperationException("boom");
            return ["/tmp/a"];
        }

        protected override void Cleanup()
        {
            Disposed = true;
        }
    }

    private class FakeRenderUrlBuilder : IHtmlReportRenderUrlBuilder
    {
        public TestRenderUrl RenderUrl { get; set; } = new() { Url = "https://site/report" };

        public HtmlReportRenderUrl GetRenderUrl(IReport report, ReportRenderOptions renderOptions) => RenderUrl;
    }

    private class TestReport : IReport
    {
        public object? GetData() => null;
    }

    [UseWKHtmlToPdf(true)]
    private class WkReport : IReport
    {
        public object? GetData() => null;
    }

    private class CustomizingReport : IReport, ICustomizeHtmlToPdf
    {
        public bool Customized { get; private set; }
        public object? GetData() => null;
        public void Customize(IHtmlToPdfOptions options) => Customized = true;
    }

    [Report("Test.Titled")]
    [DisplayName("Titled Report")]
    private class TitledReport : IReport
    {
        public object? GetData() => null;
    }

    [Report("Test.TitledCustomizing")]
    [DisplayName("Titled Report")]
    private class TitledCustomizingReport : IReport, ICustomizeHtmlToPdf
    {
        public string? TitleSeen { get; private set; }
        public object? GetData() => null;

        public void Customize(IHtmlToPdfOptions options)
        {
            TitleSeen = options.DefaultTitle;
            options.DefaultTitle = "Custom Title";
        }
    }

    private class FakeRegistry(params Type[] types) : IReportRegistry
    {
        public bool? ValidatePermission { get; private set; }

        public IEnumerable<ReportRegistry.Report> GetAvailableReportsInCategory(string categoryKey) => [];
        public bool HasAvailableReportsInCategory(string categoryKey) => false;

        public ReportRegistry.Report? GetReport(string reportKey, bool validatePermission = true)
        {
            ValidatePermission = validatePermission;
            return types.Select(x => new ReportRegistry.Report(x, NullTextLocalizer.Instance))
                .FirstOrDefault(x => x.Key == reportKey);
        }
    }

    private class TestRenderer(
        IHtmlToPdfConverter converter,
        IHtmlReportRenderUrlBuilder builder,
        IWKHtmlToPdfConverter? wkConverter = null,
        IReportRegistry? reportRegistry = null)
        : HtmlReportPdfRenderer(converter, builder, wkConverter, reportRegistry)
    {
        public IHtmlToPdfConverter GetConverterForExposed(IReport report, ReportRenderOptions options) =>
            GetConverterFor(report, options);
        public IHtmlToPdfOptions GetConverterOptionsExposed(IReport report, ReportRenderOptions options,
            out HtmlReportRenderUrl renderUrl) => GetConverterOptions(report, options, out renderUrl);
    }

    [Fact]
    public void Constructor_Throws_For_Null_Arguments()
    {
        Assert.Throws<ArgumentNullException>(() =>
            new HtmlReportPdfRenderer(null!, new FakeRenderUrlBuilder()));
        Assert.Throws<ArgumentNullException>(() =>
            new HtmlReportPdfRenderer(new FakeConverter(), null!));
    }

    [Fact]
    public void Render_Throws_For_Null_RenderOptions()
    {
        var renderer = new HtmlReportPdfRenderer(new FakeConverter(), new FakeRenderUrlBuilder());
        Assert.Throws<ArgumentNullException>(() => renderer.Render(new TestReport(), null!));
    }

    [Fact]
    public void Render_Converts_And_Forwards_Cookies()
    {
        var converter = new FakeConverter();
        var builder = new FakeRenderUrlBuilder();
        builder.RenderUrl.CookiesToForward.Add(new Cookie("auth", "value"));
        var renderer = new HtmlReportPdfRenderer(converter, builder);

        var bytes = renderer.Render(new TestReport(), new ReportRenderOptions());

        Assert.Equal([1, 2, 3], bytes);
        Assert.Equal("https://site/report", converter.Options!.Url);
        Assert.True(converter.Options.DisableLocalFileAccess);
        Assert.Contains("/tmp/a", converter.Options.AllowedLocalPaths);
        Assert.Equal("value", converter.Options.Cookies["auth"]);
        Assert.True(builder.RenderUrl.Disposed);
    }

    [Fact]
    public void GetConverterFor_Prefers_WkHtml_When_Attribute_Present()
    {
        var wkConverter = new FakeWkConverter();
        var renderer = new TestRenderer(new FakeConverter(), new FakeRenderUrlBuilder(), wkConverter);

        Assert.Same(wkConverter, renderer.GetConverterForExposed(new WkReport(), new ReportRenderOptions()));
        Assert.NotSame(wkConverter, renderer.GetConverterForExposed(new TestReport(), new ReportRenderOptions()));
    }

    [Fact]
    public void GetConverterOptions_Customizes_Report()
    {
        var report = new CustomizingReport();
        var renderer = new TestRenderer(new FakeConverter(), new FakeRenderUrlBuilder());

        var options = renderer.GetConverterOptionsExposed(report, new ReportRenderOptions(), out _);

        Assert.True(report.Customized);
        Assert.NotNull(options);
    }

    [Fact]
    public void GetConverterOptions_Disposes_RenderUrl_On_Error()
    {
        var builder = new FakeRenderUrlBuilder();
        builder.RenderUrl.ThrowOnTemporaryFolders = true;
        var renderer = new TestRenderer(new FakeConverter(), builder);

        Assert.Throws<InvalidOperationException>(() =>
            renderer.GetConverterOptionsExposed(new TestReport(), new ReportRenderOptions(), out _));
        Assert.True(builder.RenderUrl.Disposed);
    }

    [Fact]
    public void GetConverterOptions_Sets_DefaultTitle_From_Registry()
    {
        var registry = new FakeRegistry(typeof(TitledReport));
        var renderer = new TestRenderer(new FakeConverter(), new FakeRenderUrlBuilder(), reportRegistry: registry);

        var options = renderer.GetConverterOptionsExposed(new TitledReport(), new ReportRenderOptions(), out _);

        Assert.Equal("Titled Report", options.DefaultTitle);
        Assert.False(registry.ValidatePermission);
    }

    [Fact]
    public void GetConverterOptions_Uses_ReportKey_Of_RenderOptions_For_DefaultTitle()
    {
        var registry = new FakeRegistry(typeof(TitledReport));
        var renderer = new TestRenderer(new FakeConverter(), new FakeRenderUrlBuilder(), reportRegistry: registry);

        var options = renderer.GetConverterOptionsExposed(new TestReport(),
            new ReportRenderOptions { ReportKey = "Test.Titled" }, out _);

        Assert.Equal("Titled Report", options.DefaultTitle);
    }

    [Fact]
    public void GetConverterOptions_Has_No_DefaultTitle_Without_Registry_Or_Title()
    {
        var withoutRegistry = new TestRenderer(new FakeConverter(), new FakeRenderUrlBuilder());
        Assert.Null(withoutRegistry.GetConverterOptionsExposed(new TitledReport(), new ReportRenderOptions(), out _).DefaultTitle);

        // not registered, and registered with no display name
        var registry = new FakeRegistry(typeof(CustomizingReport));
        var renderer = new TestRenderer(new FakeConverter(), new FakeRenderUrlBuilder(), reportRegistry: registry);
        Assert.Null(renderer.GetConverterOptionsExposed(new TestReport(), new ReportRenderOptions(), out _).DefaultTitle);
        Assert.Null(renderer.GetConverterOptionsExposed(new CustomizingReport(), new ReportRenderOptions(), out _).DefaultTitle);
    }

    [Fact]
    public void GetConverterOptions_Lets_Report_Change_DefaultTitle()
    {
        var report = new TitledCustomizingReport();
        var registry = new FakeRegistry(typeof(TitledCustomizingReport));
        var renderer = new TestRenderer(new FakeConverter(), new FakeRenderUrlBuilder(), reportRegistry: registry);

        var options = renderer.GetConverterOptionsExposed(report, new ReportRenderOptions(), out _);

        Assert.Equal("Titled Report", report.TitleSeen);
        Assert.Equal("Custom Title", options.DefaultTitle);
    }
}
