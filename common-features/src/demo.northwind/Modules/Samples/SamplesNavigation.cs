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

// the pages whose tabs are samples, which are in the packages of the samples too. A page without any tabs is not shown.
[assembly: SampleTabs(100, SamplesNavigation.Filling, "Filling",
    Description = "Set the default values, get linked data and the next number, and use the ID after a record is saved.")]
[assembly: SampleTabs(110, SamplesNavigation.DialogButtons, "DialogButtons",
    Description = "Add a button that duplicates a record, or leave out the ones that change it.")]
[assembly: SampleTabs(120, SamplesNavigation.TwoForms, "TwoForms",
    Description = "Edit an order and its customer in the tabs of a dialog, and save them together or separately.")]
[assembly: SampleTabs(130, SamplesNavigation.CustomDialogs, "CustomDialogs",
    Description = "Put your own content in a dialog, or ask, inform and warn with the ready ones.")]
[assembly: SampleTabs(140, SamplesNavigation.DialogInPage, "DialogInPage",
    Description = "Edit a record in the page itself, or next to the grid.")]
[assembly: SampleTabs(120, SamplesNavigation.SelectItems, "SelectItems",
    Description = "Give a select editor its items with attributes, or in code.")]
[assembly: SampleTabs(130, SamplesNavigation.Lookups, "Lookups",
    Description = "Filter the items of a lookup editor, and change their texts.")]
[assembly: SampleTabs(100, SamplesNavigation.Cells, "Cells",
    Description = "Show links and images in the cells of a grid.")]
[assembly: SampleTabs(110, SamplesNavigation.Columns, "Columns",
    Description = "Put the columns under common headers, wrap their titles, and fit their widths.")]
[assembly: SampleTabs(120, SamplesNavigation.Grouping, "Grouping",
    Description = "Group the rows and show their totals, in code or as the user likes.")]
[assembly: SampleTabs(260, SamplesNavigation.TreeGrid, "TreeGrid",
    Description = "Show the rows under their parents, and move them by dragging.")]
[assembly: SampleTabs(100, SamplesNavigation.Filters, "Filters",
    Description = "Filter a grid in code, set and change its quick filters, or add menus to the column headers.")]
[assembly: SampleTabs(110, SamplesNavigation.Selection, "Selection",
    Description = "Let the user select rows, and see how selected, checked and active rows look.")]
[assembly: SampleTabs(120, SamplesNavigation.RowActions, "RowActions",
    Description = "Put the actions of a row in buttons or in a menu.")]
[assembly: SampleTabs(130, SamplesNavigation.BulkActions, "BulkActions",
    Description = "Run an action for many records, with its progress and a cancel button.")]
[assembly: SampleTabs(140, SamplesNavigation.InlineEditing, "InlineEditing",
    Description = "Edit the cells of a list, or the details of a record.")]
[assembly: SampleTabs(310, SamplesNavigation.DataSources, "DataSources",
    Description = "List a database view without an ID, or the results of a stored procedure.")]
[assembly: SampleTabs(100, SamplesNavigation.SleekBasics, "SleekBasics",
    Description = "Use the grid by itself, with an array, functions that draw its cells, and its events.")]
[assembly: SampleTabs(110, SamplesNavigation.SleekEditing, "SleekEditing",
    Description = "Edit the cells in place, and take the edits back.")]
[assembly: SampleTabs(120, SamplesNavigation.SleekColumns, "SleekColumns",
    Description = "Put columns under common headers, and keep rows and columns in view.")]
[assembly: SampleTabs(130, SamplesNavigation.SleekUpdates, "SleekUpdates",
    Description = "Show data that changes all the time, e.g. prices.")]
[assembly: SampleTabs(200, SamplesNavigation.Components, "Components",
    Description = "The components that a page is made of, each with an example and its code.")]
[assembly: SampleTabs(150, SamplesNavigation.Libraries, "Libraries",
    Description = "Use DataTables, or plain Razor pages with Bootstrap, in a Serenity application.")]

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
    /// <summary>The page of the samples for the components of a page.</summary>
    public const string Components = PageElements + "/Components";
    /// <summary>The page of the samples for the values of a form.</summary>
    public const string Filling = Forms + "/Filling in a Form";
    /// <summary>The page of the samples for the buttons of a dialog.</summary>
    public const string DialogButtons = Forms + "/Dialog Buttons";
    /// <summary>The page of the samples for two records in a dialog.</summary>
    public const string TwoForms = Forms + "/Two Forms in One Dialog";
    /// <summary>The page of the samples for message dialogs and the ones with other contents.</summary>
    public const string CustomDialogs = Forms + "/Messages & Custom Dialogs";
    /// <summary>The page of the samples for a dialog that is a part of the page.</summary>
    public const string DialogInPage = Forms + "/Dialog in the Page";
    /// <summary>The page of the samples for the items of a select editor.</summary>
    public const string SelectItems = Editors + "/Select Items";
    /// <summary>The page of the samples for lookup editors.</summary>
    public const string Lookups = Editors + "/Lookups";
    /// <summary>The page of the samples for the contents of cells.</summary>
    public const string Cells = GridDisplay + "/Cells";
    /// <summary>The page of the samples for columns.</summary>
    public const string Columns = GridDisplay + "/Columns";
    /// <summary>The page of the samples for groups and totals.</summary>
    public const string Grouping = GridDisplay + "/Grouping & Summaries";
    /// <summary>The page of the samples for tree grids.</summary>
    public const string TreeGrid = GridDisplay + "/Tree Grid";
    /// <summary>The page of the samples for filters.</summary>
    public const string Filters = GridActions + "/Filters";
    /// <summary>The page of the samples for selecting rows.</summary>
    public const string Selection = GridActions + "/Selection";
    /// <summary>The page of the samples for the actions of a row.</summary>
    public const string RowActions = GridActions + "/Row Actions";
    /// <summary>The page of the samples for actions on many records.</summary>
    public const string BulkActions = GridActions + "/Bulk & Long Actions";
    /// <summary>The page of the samples for editing in a grid.</summary>
    public const string InlineEditing = GridActions + "/Inline Editing";
    /// <summary>The page of the samples for lists that are not from a table.</summary>
    public const string DataSources = GridActions + "/Other Data Sources";
    /// <summary>Small applications and other libraries.</summary>
    public const string Apps = Root + "/Apps & Integrations";
    /// <summary>The page of the first samples for SleekGrid.</summary>
    public const string SleekBasics = SleekGrid + "/Basics";
    /// <summary>The page of the samples for editing in SleekGrid.</summary>
    public const string SleekEditing = SleekGrid + "/Editing";
    /// <summary>The page of the samples for the columns of SleekGrid.</summary>
    public const string SleekColumns = SleekGrid + "/Frozen & Grouped Columns";
    /// <summary>The page of the samples for changing data in SleekGrid.</summary>
    public const string SleekUpdates = SleekGrid + "/Live Updates";
    /// <summary>The page of the samples for other libraries.</summary>
    public const string Libraries = Apps + "/Other Libraries";
}
