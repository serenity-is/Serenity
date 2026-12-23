namespace Serenity.Web;

/// <summary>
/// The languages that have texts, which are found by looking at all of the texts.
/// </summary>
/// <param name="LanguageIds">The languages.</param>
/// <param name="Timestamp">The time they were read, from <see cref="Environment.TickCount64"/>.</param>
internal sealed record RegisteredLanguages(HashSet<string> LanguageIds, long Timestamp);
