namespace Serenity.ComponentModel;

/// <summary>
/// Indicates that the target property should use a "RadioButton" editor.
/// </summary>
/// <seealso cref="CustomEditorAttribute" />
public partial class RadioButtonEditorAttribute : CustomEditorAttribute
{
    /// <summary>
    /// Editor type key
    /// </summary>
    public const string Key = "RadioButton";

    /// <summary>
    /// Initializes a new instance of the <see cref="RadioButtonEditorAttribute"/> class.
    /// </summary>
    /// <param name="enumOrLookupType">Type of the enum or lookup.</param>
    /// <exception cref="ArgumentNullException">Thrown if <paramref name="enumOrLookupType"/> is null.</exception>
    /// <exception cref="ArgumentException">Thrown if the type is not an enum and has no [LookupScript] attribute.</exception>
    public RadioButtonEditorAttribute(Type enumOrLookupType)
        : base(Key)
    {
        if (enumOrLookupType == null)
            throw new ArgumentNullException("enumOrLookupType");

        if (enumOrLookupType.IsEnum)
        {
            var ek = enumOrLookupType.GetCustomAttribute<EnumKeyAttribute>(inherit: false);
            if (ek == null)
                EnumKey = enumOrLookupType.FullName;
            else
                EnumKey = ek.Value ?? EnumKeyAttribute.AutoEnumKeyFor(enumOrLookupType);

            return;
        }

        var lk = enumOrLookupType.GetCustomAttribute<LookupScriptAttribute>(inherit: false) ?? throw new ArgumentException(string.Format(
                "'{0}' type doesn't have a [LookupScript] attribute, so it can't " +
                "be used with a RadioButtonEditor!",
                enumOrLookupType.FullName), "lookupType");
        LookupKey = lk.Key ?? LookupScriptAttribute.AutoLookupKeyFor(enumOrLookupType);
    }

    /// <summary>
    /// Initializes a new instance of the <see cref="RadioButtonEditorAttribute"/> class.
    /// </summary>
    public RadioButtonEditorAttribute()
        : base(Key)
    {
    }

    /// <summary>
    /// Gets or sets the enum key.
    /// </summary>
    /// <value>
    /// The enum key.
    /// </value>
    public string? EnumKey
    {
        get { return GetOption<string>("enumKey"); }
        set { SetOption("enumKey", value); }
    }

    /// <summary>
    /// Gets or sets the lookup key.
    /// </summary>
    /// <value>
    /// The lookup key.
    /// </value>
    public string? LookupKey
    {
        get { return GetOption<string>("lookupKey"); }
        set { SetOption("lookupKey", value); }
    }

    /// <summary>
    /// Gets or sets whether the editor shows its options as a segmented control, a row of joined buttons one of which
    /// is on, instead of radio buttons with their texts. It is for a few options with short texts, as they are side by
    /// side. The value is the same.
    /// </summary>
    public bool Segmented
    {
        get { return GetOption<bool>("segmented"); }
        set { SetOption("segmented", value); }
    }
}