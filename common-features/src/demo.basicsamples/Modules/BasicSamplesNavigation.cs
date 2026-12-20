using Ctrl = Serenity.Demo.BasicSamples.BasicSamplesPage;
using Menus = Serenity.Demo.Northwind.SamplesNavigation;
using Sample = Serenity.Demo.Northwind.SampleLinkAttribute;

// Forms
[assembly: Sample(100, Menus.Forms + "/Default Values in a New Dialog", typeof(Ctrl), nameof(Ctrl.DefaultValuesInNewDialog),
    Description = "Fill in the fields of a new order before its dialog opens, also from extra buttons of the grid.")]
[assembly: Sample(110, Menus.Forms + "/Populate Linked Data", typeof(Ctrl), nameof(Ctrl.PopulateLinkedData),
    Description = "Show the details of the customer as soon as one is selected in an order.")]
[assembly: Sample(120, Menus.Forms + "/Automatic Sequential Numbering", typeof(Ctrl), nameof(Ctrl.SerialAutoNumber),
    Description = "Suggest the next number for a prefix, e.g. C0002 after C0001.")]
[assembly: Sample(130, Menus.Forms + "/Get Inserted Record ID", typeof(Ctrl), nameof(Ctrl.GetInsertedRecordId),
    Description = "Use the ID of a new record right after its dialog saves it.")]
[assembly: Sample(140, Menus.Forms + "/Entity Dialog with Duplicate Action", typeof(Ctrl), nameof(Ctrl.CloneableEntityDialog),
    Description = "Add a button that opens a copy of the record as a new one.")]
[assembly: Sample(150, Menus.Forms + "/Read-Only Dialog", typeof(Ctrl), nameof(Ctrl.ReadOnlyDialog),
    Description = "Show a record without letting anyone change it.")]
[assembly: Sample(160, Menus.Forms + "/Another Form in a Tab", typeof(Ctrl), nameof(Ctrl.OtherFormInTab),
    Description = "Edit the customer in a tab of the order dialog, with a toolbar of its own.")]
[assembly: Sample(170, Menus.Forms + "/Two Forms, One Save Button", typeof(Ctrl), nameof(Ctrl.OtherFormInTabOneBar),
    Description = "Edit the order and its customer in tabs, and save both with the Save button of the dialog.")]
[assembly: Sample(180, Menus.Forms + "/Dialog Boxes", typeof(Ctrl), nameof(Ctrl.DialogBoxes),
    Description = "Ask, inform and warn with the ready message dialogs.")]
[assembly: Sample(190, Menus.Forms + "/Chart in a Dialog", typeof(Ctrl), nameof(Ctrl.ChartInDialog),
    Description = "Put your own content in a dialog, here a chart that loads its data from a service.")]
[assembly: Sample(200, Menus.Forms + "/Entity Dialog as Panel", typeof(Ctrl), nameof(Ctrl.EntityDialogAsPanel),
    Description = "Show the dialog of a record in the page itself.")]

// Editors
[assembly: Sample(100, Menus.Editors + "/Static Text Block", typeof(Ctrl), nameof(Ctrl.StaticTextBlock),
    Description = "Show a text, a local text or the value of a field between the editors of a form.")]
[assembly: Sample(110, Menus.Editors + "/Select with Hardcoded Values", typeof(Ctrl), nameof(Ctrl.SelectWithHardcodedValues),
    Description = "Give a select editor a fixed list of values in code.")]
[assembly: Sample(120, Menus.Editors + "/Customizing Lookup Display Text", typeof(Ctrl), nameof(Ctrl.ChangingLookupText),
    Description = "Show more than the name in the items of a lookup editor.")]
[assembly: Sample(130, Menus.Editors + "/Filtered Lookup in Order Details", typeof(Ctrl), nameof(Ctrl.FilteredLookupInDetailDialog),
    Description = "Filter the products of the detail dialog by the category that is selected in the order.")]
[assembly: Sample(140, Menus.Editors + "/Filtering a Lookup by Multiple Values", typeof(Ctrl), nameof(Ctrl.LookupFilterByMultipleValues),
    Description = "Filter the items of a lookup editor by a list of categories.")]

// GridDisplay
[assembly: Sample(100, Menus.GridDisplay + "/Custom Links in a Grid", typeof(Ctrl), nameof(Ctrl.CustomLinksInGrid),
    Description = "Make the values in the cells links that run your own code.")]
[assembly: Sample(110, Menus.GridDisplay + "/Inline Images in a Grid", typeof(Ctrl), nameof(Ctrl.InlineImageInGrid),
    Description = "Show the images of the records in the cells of a grid.")]
[assembly: Sample(120, Menus.GridDisplay + "/Multiline Column Headers", typeof(Ctrl), nameof(Ctrl.WrappedHeaders),
    Description = "Wrap the long titles of the columns.")]
[assembly: Sample(130, Menus.GridDisplay + "/Grouping and Summaries in a Grid", typeof(Ctrl), nameof(Ctrl.GroupingAndSummariesInGrid),
    Description = "Group the rows and show totals for the groups and the grid.")]

// GridActions
[assembly: Sample(100, Menus.GridActions + "/Grid Filtered by Criteria", typeof(Ctrl), nameof(Ctrl.GridFilteredByCriteria),
    Description = "Always filter a grid by a condition of its class.")]
[assembly: Sample(110, Menus.GridActions + "/Initial Values for Quick Filters", typeof(Ctrl), nameof(Ctrl.InitialValuesForQuickFilters),
    Description = "Open a grid with some of its quick filters already set.")]
[assembly: Sample(120, Menus.GridActions + "/Enabling Row Selection", typeof(Ctrl), nameof(Ctrl.EnablingRowSelection),
    Description = "Highlight a row when it is clicked.")]
[assembly: Sample(130, Menus.GridActions + "/Inline Action Buttons", typeof(Ctrl), nameof(Ctrl.InlineActionButtons),
    Description = "Put buttons in the rows, e.g. to delete a record or to open a related one.")]
[assembly: Sample(140, Menus.GridActions + "/Database View Without an ID", typeof(Ctrl), nameof(Ctrl.ViewWithoutID),
    Description = "List a database view whose rows have no ID.")]

// PageElements
[assembly: Sample(100, Menus.PageElements + "/Removing the Add Button", typeof(Ctrl), nameof(Ctrl.RemovingAddButton),
    Description = "Change the toolbar of a grid, here by removing its add button.")]
