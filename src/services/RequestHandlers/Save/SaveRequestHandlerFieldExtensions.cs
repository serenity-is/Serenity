namespace Serenity.Services;

/// <summary>
/// Field permission helpers for the save handlers and their behaviors
/// </summary>
internal static class SaveRequestHandlerFieldExtensions
{
    /// <summary>
    /// Returns true if the user has the read permission of the field, if it has one.
    /// </summary>
    /// <param name="handler">The save handler</param>
    /// <param name="field">The field</param>
    public static bool CanRead(this ISaveRequestHandler handler, Field field)
    {
        return field.ReadPermission is null || handler.Context.Permissions.HasPermission(field.ReadPermission);
    }
}
