namespace Serenity.Web;

/// <summary>
/// A statement in front of the rules of a stylesheet, which is an <c>@import</c>, or an <c>@layer</c> before it.
/// </summary>
/// <param name="Text">The text of an <c>@layer</c> statement, null for an import.</param>
/// <param name="Url">The address of the import.</param>
/// <param name="Condition">The text after the address of the import.</param>
internal sealed record CssImportStatement(string? Text, string Url, string Condition);
