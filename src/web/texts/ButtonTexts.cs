namespace Serenity.Web;

/// <summary>
/// The texts of the buttons that many pages and dialogs share, e.g. Save, Refresh or Discard changes, so that they are
/// translated once. A text that a page means differently, e.g. a Delete that deletes something else than the record of
/// the page, can still be its own.
/// </summary>
[NestedLocalTexts(Prefix = "Controls.Buttons.")]
public static class ButtonTexts
{
    public static readonly LocalText Clear = "Clear";
    public static readonly LocalText ClearFilters = "Clear filters";
    public static readonly LocalText Close = "Close";
    public static readonly LocalText CopyLink = "Copy link";
    public static readonly LocalText Delete = "Delete";
    public static readonly LocalText Discard = "Discard changes";
    public static readonly LocalText Edit = "Edit";
    public static readonly LocalText ExportCsv = "Export CSV";
    public static readonly LocalText MoreActions = "More actions";
    public static readonly LocalText Open = "Open";
    public static readonly LocalText Refresh = "Refresh";
    public static readonly LocalText Retry = "Retry";
    public static readonly LocalText Save = "Save";
}
