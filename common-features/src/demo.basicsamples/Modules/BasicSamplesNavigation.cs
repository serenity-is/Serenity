using Ctrl = Serenity.Demo.BasicSamples.BasicSamplesPage;
using Menus = Serenity.Demo.Northwind.SamplesNavigation;
using Sample = Serenity.Demo.Northwind.SampleLinkAttribute;
using SampleTab = Serenity.Demo.Northwind.SampleTabAttribute;

// Forms
[assembly: SampleTab(100, Menus.Filling + "/Default Values in a New Dialog", typeof(Ctrl), nameof(Ctrl.DefaultValuesInNewDialog),
    Description = "Fill in the fields of a new order before its dialog opens, also from extra buttons of the grid.")]
[assembly: SampleTab(110, Menus.Filling + "/Populate Linked Data", typeof(Ctrl), nameof(Ctrl.PopulateLinkedData),
    Description = "Show the details of the customer as soon as one is selected in an order.")]
[assembly: SampleTab(120, Menus.Filling + "/Automatic Sequential Numbering", typeof(Ctrl), nameof(Ctrl.SerialAutoNumber),
    Description = "Suggest the next number for a prefix, e.g. C0002 after C0001.")]
[assembly: SampleTab(130, Menus.Filling + "/Get Inserted Record ID", typeof(Ctrl), nameof(Ctrl.GetInsertedRecordId),
    Description = "Use the ID of a new record right after its dialog saves it.")]
[assembly: SampleTab(100, Menus.DialogButtons + "/Entity Dialog with Duplicate Action", typeof(Ctrl), nameof(Ctrl.CloneableEntityDialog),
    Description = "Add a button that opens a copy of the record as a new one.")]
[assembly: SampleTab(110, Menus.DialogButtons + "/Read-Only Dialog", typeof(Ctrl), nameof(Ctrl.ReadOnlyDialog),
    Description = "Show a record without letting anyone change it.")]
[assembly: SampleTab(100, Menus.TwoForms + "/Two Forms, One Save Button", typeof(Ctrl), nameof(Ctrl.OtherFormInTabOneBar),
    Description = "Edit the order and its customer in tabs, and save both with the Save button of the dialog.")]
[assembly: SampleTab(110, Menus.TwoForms + "/Another Form in a Tab", typeof(Ctrl), nameof(Ctrl.OtherFormInTab),
    Description = "Edit the customer in a tab of the order dialog, with a toolbar of its own.")]
[assembly: SampleTab(100, Menus.CustomDialogs + "/Chart in a Dialog", typeof(Ctrl), nameof(Ctrl.ChartInDialog),
    Description = "Put your own content in a dialog, here a chart that loads its data from a service.")]
[assembly: SampleTab(110, Menus.CustomDialogs + "/Dialog Boxes", typeof(Ctrl), nameof(Ctrl.DialogBoxes),
    Description = "Ask, inform and warn with the ready message dialogs.")]
[assembly: SampleTab(200, Menus.DialogInPage + "/Entity Dialog as Panel", typeof(Ctrl), nameof(Ctrl.EntityDialogAsPanel),
    Description = "Show the dialog of a record in the page itself.")]

// Editors
[assembly: Sample(190, Menus.Editors + "/Static Text Block", typeof(Ctrl), nameof(Ctrl.StaticTextBlock),
    Description = "Show a text, a local text or the value of a field between the editors of a form.")]
[assembly: SampleTab(100, Menus.Lookups + "/Filtered Lookup in Order Details", typeof(Ctrl), nameof(Ctrl.FilteredLookupInDetailDialog),
    Description = "Filter the products of the detail dialog by the category that is selected in the order.")]
[assembly: SampleTab(110, Menus.Lookups + "/Customizing Lookup Display Text", typeof(Ctrl), nameof(Ctrl.ChangingLookupText),
    Description = "Show more than the name in the items of a lookup editor.")]
[assembly: SampleTab(120, Menus.Lookups + "/Filtering a Lookup by Multiple Values", typeof(Ctrl), nameof(Ctrl.LookupFilterByMultipleValues),
    Description = "Filter the items of a lookup editor by a list of categories.")]
[assembly: SampleTab(200, Menus.SelectItems + "/Select with Hardcoded Values", typeof(Ctrl), nameof(Ctrl.SelectWithHardcodedValues),
    Description = "Give a select editor a fixed list of values in code.")]

// GridDisplay
[assembly: SampleTab(100, Menus.Cells + "/Inline Images", typeof(Ctrl), nameof(Ctrl.InlineImageInGrid),
    Description = "Show the images of the records in the cells of a grid.")]
[assembly: SampleTab(110, Menus.Cells + "/Custom Links", typeof(Ctrl), nameof(Ctrl.CustomLinksInGrid),
    Description = "Make the values in the cells links that run your own code.")]
[assembly: SampleTab(200, Menus.Columns + "/Multiline Column Headers", typeof(Ctrl), nameof(Ctrl.WrappedHeaders),
    Description = "Wrap the long titles of the columns.")]
[assembly: SampleTab(200, Menus.Grouping + "/Grouping in Code", typeof(Ctrl), nameof(Ctrl.GroupingAndSummariesInGrid),
    Description = "Group the rows and show totals for the groups and the grid.")]

// GridActions
[assembly: SampleTab(200, Menus.Filters + "/Initial Values", typeof(Ctrl), nameof(Ctrl.InitialValuesForQuickFilters),
    Description = "Open a grid with some of its quick filters already set.")]
[assembly: SampleTab(210, Menus.Filters + "/Filter by Criteria", typeof(Ctrl), nameof(Ctrl.GridFilteredByCriteria),
    Description = "Always filter a grid by a condition of its class.")]
[assembly: SampleTab(200, Menus.Selection + "/Row Selection", typeof(Ctrl), nameof(Ctrl.EnablingRowSelection),
    Description = "Highlight a row when it is clicked.")]
[assembly: SampleTab(200, Menus.RowActions + "/Inline Action Buttons", typeof(Ctrl), nameof(Ctrl.InlineActionButtons),
    Description = "Put buttons in the rows, e.g. to delete a record or to open a related one.")]
[assembly: SampleTab(200, Menus.DataSources + "/Database View Without an ID", typeof(Ctrl), nameof(Ctrl.ViewWithoutID),
    Description = "List a database view whose rows have no ID.")]
[assembly: Sample(320, Menus.GridActions + "/Removing the Add Button", typeof(Ctrl), nameof(Ctrl.RemovingAddButton),
    Description = "Change the toolbar of a grid, here by removing its add button.")]
