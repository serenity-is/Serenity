namespace Serenity.Extensions;

/// <summary>
/// Local text keys for bulk service actions.
/// </summary>
[NestedLocalTexts(Prefix = "Site.BulkServiceAction.")]
public static class BulkServiceActionTexts
{
    public static readonly LocalText AllHadErrorsFormat = "All {0} records failed to process.";
    public static readonly LocalText AllSuccessFormat = "Successfully processed {0} records.";
    public static readonly LocalText ConfirmationFormat = "Perform this operation on {0} selected record(s)?";
    public static readonly LocalText ErrorCount = "{0} error(s)";
    public static readonly LocalText NothingToProcess = "Please select some records to process!";
    public static readonly LocalText SomeHadErrorsFormat = "Successfully processed {0} records. Failed to process {1} records.";
    public static readonly LocalText SuccessCount = "{0} done";
}