namespace Serenity.ComponentModel;

/// <summary>
/// Makes the value of a property of a <see cref="DbSettingsAttribute"/> class, when it is set in the database,
/// also the value of another configuration key, e.g. "Localization:BaseLanguage", so that the existing options
/// class of that section gets it. This is the only way a value from the database can reach a key outside the
/// "DbSettings" section, and only the one key that is named here.
/// </summary>
[AttributeUsage(AttributeTargets.Property, AllowMultiple = false, Inherited = false)]
public class OverlayConfigAttribute : Attribute
{
    /// <summary>
    /// Creates an instance of the attribute for a configuration key.
    /// </summary>
    /// <param name="key">The full configuration key to overlay, e.g. "Localization:BaseLanguage".</param>
    public OverlayConfigAttribute(string key)
    {
        Key = key ?? throw new ArgumentNullException(nameof(key));
    }

    /// <summary>
    /// Creates an instance of the attribute for a property of an options class, e.g.
    /// <c>[OverlayConfig(typeof(LocalizationSettings), nameof(LocalizationSettings.BaseLanguage))]</c>. The key
    /// is the section key of the <see cref="DefaultSectionKeyAttribute"/> of the class and the property name.
    /// </summary>
    /// <param name="optionsType">The options class, which must have a <see cref="DefaultSectionKeyAttribute"/>.</param>
    /// <param name="propertyName">The name of the property of the options class.</param>
    /// <exception cref="ArgumentException">The class has no default section key, or no such property.</exception>
    public OverlayConfigAttribute(Type optionsType, string propertyName)
    {
        if (optionsType is null)
            throw new ArgumentNullException(nameof(optionsType));

        if (string.IsNullOrEmpty(propertyName))
            throw new ArgumentNullException(nameof(propertyName));

        var sectionKey = optionsType.GetCustomAttribute<DefaultSectionKeyAttribute>(inherit: false)?.SectionKey;
        if (string.IsNullOrEmpty(sectionKey))
            throw new ArgumentException($"{optionsType.FullName} has no [DefaultSectionKey] attribute, " +
                "so its section key is not known. Specify the configuration key to overlay instead.", nameof(optionsType));

        if (optionsType.GetProperty(propertyName, BindingFlags.Public | BindingFlags.Instance) == null)
            throw new ArgumentException($"{optionsType.FullName} has no public property named \"{propertyName}\".",
                nameof(propertyName));

        OptionsType = optionsType;
        Key = sectionKey + ":" + propertyName;
    }

    /// <summary>
    /// The full configuration key that is overlaid.
    /// </summary>
    public string Key { get; }

    /// <summary>
    /// The options class of the overlaid property, when the attribute was created with one.
    /// </summary>
    public Type? OptionsType { get; }
}
