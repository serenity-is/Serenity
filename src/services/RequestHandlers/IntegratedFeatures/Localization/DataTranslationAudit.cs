namespace Serenity.Data;

/// <summary>
/// Who changes a translation in <see cref="DataTranslationTable"/> and when.
/// </summary>
/// <param name="Date">The UTC time of the change.</param>
/// <param name="UserId">The ID of the user, in the type of the ID of the user row, or null.</param>
/// <param name="Username">The username of the user, or null.</param>
public record DataTranslationAudit(DateTime Date, object? UserId, string? Username);
