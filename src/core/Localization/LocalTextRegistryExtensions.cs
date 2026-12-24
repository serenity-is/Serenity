namespace Serenity.Localization;

/// <summary>
/// Extensions for <see cref="ILocalTextRegistry"/>.
/// </summary>
public static class LocalTextRegistryExtensions
{
    /// <summary>
    /// Replaces all the texts of a registry with the ones that a method adds to it. A registry that is an
    /// <see cref="IReloadTexts"/> returns the texts it had until the new ones are complete, any other one is cleared
    /// first when it is an <see cref="IRemoveAll"/>. Reset the dynamic scripts afterwards, not before, as they would
    /// be created with the old texts again.
    /// </summary>
    /// <param name="registry">The text registry.</param>
    /// <param name="load">Adds the texts to the registry.</param>
    public static void ReloadTexts(this ILocalTextRegistry registry, Action load)
    {
        if (registry is null)
            throw new ArgumentNullException(nameof(registry));

        if (load is null)
            throw new ArgumentNullException(nameof(load));

        if (registry is IReloadTexts reloadable)
        {
            reloadable.ReloadTexts(load);
            return;
        }

        (registry as IRemoveAll)?.RemoveAll();
        load();
    }
}
