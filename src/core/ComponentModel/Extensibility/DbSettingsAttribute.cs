namespace Serenity.ComponentModel;

/// <summary>
/// Marks an options class whose properties can be changed at runtime, e.g. on a settings page, with the
/// changed values kept in the database. The class must also have a <see cref="DefaultSectionKeyAttribute"/>
/// with a section key under <see cref="SectionPrefix"/>, e.g. "DbSettings:Site", as a value from the database
/// is only ever provided under that section. A property can provide its value for another configuration key
/// as well, with an <see cref="OverlayConfigAttribute"/>.
/// </summary>
/// <remarks>
/// The public read/write properties of simple types (texts, numbers, booleans, enumerations, dates) of the
/// class are the settings. A property with an <see cref="IgnoreAttribute"/> is not one, and a
/// read-only one is shown but not changed. The permission attributes work as on a row: the read and modify
/// permissions of the class are needed for any of its settings, a property can ask for one more, and the field
/// read and modify permissions of the class are the defaults of the properties that have none.
/// <para>The texts of the attributes of the class are translated like the ones of a form whose key is the
/// section key: the display name of a property of "DbSettings:Site" has the local text key
/// <c>Forms.DbSettings.Site.PropertyName</c>, its hint <c>Forms.DbSettings.Site.PropertyName_Hint</c>, and the
/// display name and the description of the class <c>Forms.DbSettings.Site.GroupTitle</c> and
/// <c>Forms.DbSettings.Site.GroupDescription</c>.</para>
/// </remarks>
[AttributeUsage(AttributeTargets.Class, AllowMultiple = false, Inherited = false)]
public class DbSettingsAttribute : Attribute, IPropertyItemsTextPrefixProvider, IImplicitLocalTextRegistrar
{
    /// <summary>
    /// The configuration section that all the settings from the database are under, "DbSettings".
    /// </summary>
    public const string Section = "DbSettings";

    /// <summary>
    /// The prefix that the section key of a class with this attribute must start with, "DbSettings:".
    /// </summary>
    public const string SectionPrefix = Section + ":";

    /// <summary>
    /// What follows the local text prefix of a class in the key of its title, "GroupTitle".
    /// </summary>
    public const string GroupTitleTextSuffix = "GroupTitle";

    /// <summary>
    /// What follows the local text prefix of a class in the key of its description, "GroupDescription".
    /// </summary>
    public const string GroupDescriptionTextSuffix = "GroupDescription";

    /// <summary>
    /// Gets the prefix of the local text keys of the settings of a class: <c>Forms.</c>, its section key with
    /// dots, and a dot, e.g. <c>Forms.DbSettings.Site.</c>. Null when the class has no section key.
    /// </summary>
    /// <param name="type">The type that has the attribute.</param>
    public string? GetPropertyItemsTextPrefix(Type type)
    {
        var sectionKey = type?.GetCustomAttribute<DefaultSectionKeyAttribute>(inherit: false)?.SectionKey;
        return string.IsNullOrEmpty(sectionKey) ? null : "Forms." + sectionKey.Replace(':', '.') + ".";
    }

    /// <summary>
    /// Adds the display name and the description of the class as the texts of its title and its description,
    /// as a group of settings has no form to have them.
    /// </summary>
    /// <param name="registry">The local text registry.</param>
    /// <param name="memberInfo">The class.</param>
    public void AddLocalTexts(ILocalTextRegistry registry, MemberInfo memberInfo)
    {
        if (registry is null)
            throw new ArgumentNullException(nameof(registry));

        if (memberInfo is not Type type || GetPropertyItemsTextPrefix(type) is not string prefix)
            return;

        void add(Attribute? attribute, string? text, string suffix)
        {
            if (attribute is null)
                return;

            var resolved = LocalText.ResolveFromAttribute(attribute, text, prefix + suffix);
            if (!resolved.Literal && resolved.Key is string key && !string.IsNullOrEmpty(resolved.Text))
                registry.Add(LocalText.InvariantLanguageID, key, resolved.Text);
        }

        var title = type.GetCustomAttribute<DisplayNameAttribute>(inherit: false);
        add(title, title?.DisplayName, GroupTitleTextSuffix);

        var description = type.GetCustomAttribute<DescriptionAttribute>(inherit: false);
        add(description, description?.Description, GroupDescriptionTextSuffix);
    }
}
