namespace Serenity.Reporting;

/// <summary>
/// The messages of <see cref="ListExportFilter"/>.
/// </summary>
[NestedLocalTexts(Prefix = "Validation.ListExport.")]
public static class ListExportTexts
{
    /// <summary>Exports are turned off for the list.</summary>
    public static readonly LocalText NotAllowed = "This list can't be exported.";

    /// <summary>The call that asked for an export is not a List call.</summary>
    public static readonly LocalText NotAList = "Only a list can be exported.";

    /// <summary>A format that a list can't be exported to.</summary>
    public static readonly LocalText UnknownFormat = "A list can't be exported as \"{0}\".";

    /// <summary>A columns key that is not known.</summary>
    public static readonly LocalText UnknownColumns = "\"{0}\" is not a list that can be exported.";

    /// <summary>A column of the export that the list does not have.</summary>
    public static readonly LocalText UnknownColumn = "The list has no column \"{0}\" to export.";

    /// <summary>An export without columns.</summary>
    public static readonly LocalText NoColumns = "Choose at least one column to export.";

    /// <summary>The columns of the export are of another list than the one that is called.</summary>
    public static readonly LocalText ColumnsOfAnotherList = "The columns \"{0}\" are not of this list.";

    /// <summary>Other large exports are being written, and none ended in time.</summary>
    public static readonly LocalText TooManyExports = "Too many large exports are being prepared at the moment. Please try again in a minute.";

    /// <summary>An export that has more rows than allowed.</summary>
    public static readonly LocalText TooManyRows = "The export has more than {0} rows. Narrow the filter and try again.";
}
