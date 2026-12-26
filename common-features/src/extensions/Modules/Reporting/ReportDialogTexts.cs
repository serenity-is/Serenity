namespace Serenity.Extensions;

/// <summary>
/// The texts of the report dialog, the report page and the report buttons.
/// </summary>
[NestedLocalTexts(Prefix = "Controls.ReportDialog.")]
public static class ReportDialogTexts
{
    /// <summary>The title of the page that lists the reports.</summary>
    public static readonly LocalText PageTitle = "Reports";

    /// <summary>The button that shows the report.</summary>
    public static readonly LocalText Preview = "Preview";

    /// <summary>The title of a button that opens a report.</summary>
    public static readonly LocalText Report = "Report";

    /// <summary>The button that runs an external report.</summary>
    public static readonly LocalText Run = "Run";
}
