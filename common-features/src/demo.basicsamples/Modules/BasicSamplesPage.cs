using Serenity.Demo.Northwind;

namespace Serenity.Demo.BasicSamples;

[PageAuthorize, Route("BasicSamples/[action]")]
[BasicSamplesLayout]
public partial class BasicSamplesPage : Controller
{
    [Route("~/Samples/CustomDialogs/Chart"), MovedSample("~/BasicSamples/ChartInDialog")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult ChartInDialog()
    {
        return this.PanelPage(ESM.ChartInDialogPage, "Chart in a Dialog");
    }

    [Route("~/Samples/Lookups/ItemText"), MovedSample("~/BasicSamples/ChangingLookupText")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult ChangingLookupText()
    {
        return this.PanelPage(ESM.ChangingLookupTextPage, "Customizing Lookup Display Text");
    }

    [Route("~/Samples/DialogButtons/Duplicate"), MovedSample("~/BasicSamples/CloneableEntityDialog")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult CloneableEntityDialog()
    {
        return this.GridPage(ESM.CloneableEntityDialogPage, "Entity Dialog with Duplicate Action");
    }

    [Route("~/Samples/Cells/Links"), MovedSample("~/BasicSamples/CustomLinksInGrid")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult CustomLinksInGrid()
    {
        return this.GridPage(ESM.CustomLinksInGridPage, "Custom Links in a Grid");
    }

    [Route("~/Samples/Filling/Defaults"), MovedSample("~/BasicSamples/DefaultValuesInNewDialog")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult DefaultValuesInNewDialog()
    {
        return this.GridPage(ESM.DefaultValuesInNewDialogPage, "Default Values in a New Dialog");
    }

    [Route("~/Samples/CustomDialogs/Messages"), MovedSample("~/BasicSamples/DialogBoxes")]
    public ActionResult DialogBoxes()
    {
        return this.PanelPage(ESM.DialogBoxesPage, "Dialog Boxes");
    }

    [Route("~/Samples/Selection/Rows"), MovedSample("~/BasicSamples/EnablingRowSelection")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult EnablingRowSelection()
    {
        return this.GridPage(ESM.EnablingRowSelectionPage, "Enabling Row Selection");
    }

    // the navigation link has no ID, so the menu shows this page as the active one for all orders
    [Route("~/Samples/DialogInPage/Panel/{orderID?}"), MovedSample("~/BasicSamples/EntityDialogAsPanel/{orderID?}")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult EntityDialogAsPanel(string orderID = "11077")
    {
        // an address that ends with "new" is for a new order
        return this.PanelPage(ESM.EntityDialogAsPanelPage, "Entity Dialog as Panel",
            options: int.TryParse(orderID, CultureInfo.InvariantCulture, out var id) ? id : null);
    }

    [Route("~/Samples/Lookups/InDetails"), MovedSample("~/BasicSamples/FilteredLookupInDetailDialog")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult FilteredLookupInDetailDialog()
    {
        return this.GridPage(ESM.FilteredLookupInDetailPage, "Filtered Lookup in Order Details");
    }

    [Route("~/Samples/Filling/NewID"), MovedSample("~/BasicSamples/GetInsertedRecordId")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult GetInsertedRecordId()
    {
        return this.GridPage(ESM.GetInsertedRecordIdPage, "Get Inserted Record ID");
    }

    [Route("~/Samples/Filters/Criteria"), MovedSample("~/BasicSamples/GridFilteredByCriteria")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult GridFilteredByCriteria()
    {
        return this.GridPage(ESM.GridFilteredByCriteriaPage, "Grid Filtered by Criteria");
    }

    [Route("~/Samples/Grouping/Code"), MovedSample("~/BasicSamples/GroupingAndSummariesInGrid")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult GroupingAndSummariesInGrid()
    {
        return this.GridPage(ESM.GroupingAndSummariesInGridPage, "Grouping and Summaries in a Grid");
    }

    [Route("~/Samples/Filters/InitialValues"), MovedSample("~/BasicSamples/InitialValuesForQuickFilters")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult InitialValuesForQuickFilters()
    {
        return this.GridPage(ESM.InitialValuesForQuickFiltersPage, "Initial Values for Quick Filters");
    }

    [Route("~/Samples/RowActions/Buttons"), MovedSample("~/BasicSamples/InlineActionButtons")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult InlineActionButtons()
    {
        return this.GridPage(ESM.InlineActionButtonsPage, "Inline Action Buttons");
    }

    [Route("~/Samples/Cells/Images"), MovedSample("~/BasicSamples/InlineImageInGrid")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult InlineImageInGrid()
    {
        return this.GridPage(ESM.InlineImageInGridPage, "Inline Images in a Grid");
    }

    [Route("~/Samples/Lookups/MultipleValues"), MovedSample("~/BasicSamples/LookupFilterByMultipleValues")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult LookupFilterByMultipleValues()
    {
        return this.GridPage(ESM.LookupFilterByMultipleValuesPage, "Filtering a Lookup by Multiple Values");
    }

    [Route("~/Samples/Filling/LinkedData"), MovedSample("~/BasicSamples/PopulateLinkedData")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult PopulateLinkedData()
    {
        return this.GridPage(ESM.PopulateLinkedDataPage, "Populate Linked Data");
    }

    [Route("~/Samples/DialogButtons/ReadOnly"), MovedSample("~/BasicSamples/ReadOnlyDialog")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult ReadOnlyDialog()
    {
        return this.GridPage(ESM.ReadOnlyDialogPage, "Read-Only Dialog");
    }

    [Route("~/Samples/TwoForms/SeparateSave"), MovedSample("~/BasicSamples/OtherFormInTab")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult OtherFormInTab()
    {
        return this.GridPage(ESM.OtherFormInTabPage, "Another Form in a Tab");
    }

    [Route("~/Samples/TwoForms/OneSave"), MovedSample("~/BasicSamples/OtherFormInTabOneBar")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult OtherFormInTabOneBar()
    {
        return this.GridPage(ESM.OtherFormInTabOneBarPage, "Two Forms, One Save Button");
    }

    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult RemovingAddButton()
    {
        return View(MVC.Views.Grids.RemovingAddButton.Index);
    }

    [Route("~/Samples/SelectItems/Code"), MovedSample("~/BasicSamples/SelectWithHardcodedValues")]
    public ActionResult SelectWithHardcodedValues()
    {
        return this.PanelPage(ESM.SelectWithHardcodedValuesPage, "Select with Hardcoded Values");
    }

    [Route("~/Samples/Filling/Numbering"), MovedSample("~/BasicSamples/SerialAutoNumber")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult SerialAutoNumber()
    {
        return this.GridPage(ESM.SerialAutoNumberPage, "Automatic Sequential Numbering");
    }

    public ActionResult StaticTextBlock()
    {
        return View(MVC.Views.Editors.StaticTextBlock.Index);
    }

    [Route("~/Samples/DataSources/View"), MovedSample("~/BasicSamples/ViewWithoutID")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult ViewWithoutID()
    {
        return this.GridPage(ESM.ViewWithoutIDPage, "Database View Without an ID");
    }

    [Route("~/Samples/Columns/Headers"), MovedSample("~/BasicSamples/WrappedHeaders")]
    [PageAuthorize(Northwind.PermissionKeys.General)]
    public ActionResult WrappedHeaders()
    {
        return this.GridPage(ESM.WrappedHeadersPage, "Multiline Column Headers");
    }
}

[Obsolete("Use BasicSamplesPage")]
public abstract class BasicSamplesController : BasicSamplesPage
{
}
