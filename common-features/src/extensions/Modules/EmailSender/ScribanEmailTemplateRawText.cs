namespace Serenity.Extensions;

/// <summary>
/// A value written with <c>raw</c> in an email template, which is not HTML encoded.
/// </summary>
/// <param name="Value">The value.</param>
internal sealed record ScribanEmailTemplateRawText(object? Value);
