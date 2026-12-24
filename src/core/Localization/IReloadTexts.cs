namespace Serenity.Localization;

/// <summary>
/// A text registry that can load its texts again while it is used: the texts it has are returned until the new ones
/// are complete.
/// </summary>
public interface IReloadTexts
{
    /// <summary>
    /// Replaces all the texts with the ones that a method adds to the registry. They are only seen by the method itself
    /// until it returns. When it fails, the registry keeps the texts it had.
    /// </summary>
    /// <param name="load">Adds the texts to the registry, on the same thread or in the same asynchronous flow.</param>
    void ReloadTexts(Action load);
}
