using Serenity.Demo.Northwind;

// the menus of the samples, which are in the packages of the samples. A menu without any samples is not shown.
[assembly: NavigationMenu(7950, SamplesNavigation.Root, icon: "fa-magic")]
[assembly: NavigationMenu(100, SamplesNavigation.Forms)]
[assembly: NavigationMenu(200, SamplesNavigation.Editors)]
[assembly: NavigationMenu(300, SamplesNavigation.GridDisplay)]
[assembly: NavigationMenu(400, SamplesNavigation.GridActions)]
[assembly: NavigationMenu(500, SamplesNavigation.SleekGrid)]
[assembly: NavigationMenu(600, SamplesNavigation.PageElements)]
[assembly: NavigationMenu(700, SamplesNavigation.Apps)]

namespace Serenity.Demo.Northwind;

/// <summary>
/// The paths of the menus of the samples.
/// </summary>
public static class SamplesNavigation
{
    /// <summary>The menu that all samples are in.</summary>
    public const string Root = "Samples";
    /// <summary>The link of the samples page.</summary>
    public const string AllSamples = Root + "/All";
    /// <summary>Samples for forms and dialogs.</summary>
    public const string Forms = Root + "/Forms & Dialogs";
    /// <summary>Samples for editors.</summary>
    public const string Editors = Root + "/Editors";
    /// <summary>Samples for how a grid looks.</summary>
    public const string GridDisplay = Root + "/Grid Display";
    /// <summary>Samples for the data of a grid, and what can be done with its rows.</summary>
    public const string GridActions = Root + "/Grid Data & Actions";
    /// <summary>Samples for using SleekGrid by itself.</summary>
    public const string SleekGrid = Root + "/SleekGrid";
    /// <summary>The elements that pages are made of.</summary>
    public const string PageElements = Root + "/Page Elements";
    /// <summary>Small applications and other libraries.</summary>
    public const string Apps = Root + "/Apps & Integrations";
}
