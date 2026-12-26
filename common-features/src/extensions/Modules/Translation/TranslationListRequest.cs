namespace Serenity.Extensions;

/// <summary>
/// The request model for listing translations.
/// </summary>
public class TranslationListRequest : ListRequest
{
    /// <summary>
    /// The source language ID.
    /// </summary>
    public string? SourceLanguageID { get; set; }

    /// <summary>
    /// The target language ID.
    /// </summary>
    public string? TargetLanguageID { get; set; }

    /// <summary>
    /// The keys to list, e.g. the ones that were just saved, or null for all of them. The response has no
    /// <see cref="TranslationListResponse.KeysByAssembly"/> then.
    /// </summary>
    public string[]? Keys { get; set; }
}