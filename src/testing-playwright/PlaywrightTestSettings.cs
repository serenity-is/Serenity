using Microsoft.Extensions.Configuration;
using System.IO;

namespace Serenity.Testing.Playwright;

/// <summary>
///   Browser settings of the Playwright tests, bound from the "Playwright" section of testsettings.json and
///   testsettings.machine.json (both copied to the test output folder), so that a developer can change them,
///   e.g. in testsettings.machine.json, which is not checked in, without editing environment variables.
///   A null value keeps the default. The HEADLESS, HEADED and BROWSER environment variables win over them.
/// </summary>
public class PlaywrightTestSettings
{
    public const string SectionKey = "Playwright";

    /// <summary>Whether the browser runs headless. The default is a visible browser on Windows, headless elsewhere.</summary>
    public bool? Headless { get; set; }

    /// <summary>The browser: Chromium (default), Firefox or WebKit.</summary>
    public string Browser { get; set; }

    /// <summary>Milliseconds to wait after each browser operation, to watch what a test does.</summary>
    public float? SlowMo { get; set; }

    /// <summary>Milliseconds the assertions wait for their condition (Playwright's default is 5000).</summary>
    public double? ExpectTimeout { get; set; }

    /// <summary>Loads the settings from testsettings.json and testsettings.machine.json in the test output folder.</summary>
    public static PlaywrightTestSettings Load()
    {
        var configuration = new ConfigurationBuilder()
            .AddJsonFile(Path.Combine(AppContext.BaseDirectory, "testsettings.json"), optional: true)
            .AddJsonFile(Path.Combine(AppContext.BaseDirectory, "testsettings.machine.json"), optional: true)
            .Build();

        return configuration.GetSection(SectionKey).Get<PlaywrightTestSettings>()
            ?? new PlaywrightTestSettings();
    }
}
