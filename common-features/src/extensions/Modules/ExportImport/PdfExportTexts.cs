namespace Serenity.Extensions;

/// <summary>
/// The messages of the PdfExportHelper.
/// </summary>
[NestedLocalTexts(Prefix = "Controls.PdfExport.")]
public static class PdfExportTexts
{
    /// <summary>The list returned only the first records; {0} is their number, {1} all the records.</summary>
    public static readonly LocalText PartialList = "The list returns at most {0} rows at once, so the {1} rows can't be exported. Narrow the filter and try again.";
}
