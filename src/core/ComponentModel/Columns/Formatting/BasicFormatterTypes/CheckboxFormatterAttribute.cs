namespace Serenity.ComponentModel;

/// <summary>
/// Sets formatting type to "Checkbox", which is a checkbox in the cells that can be edited, and a check mark for true and nothing for false
/// in the others.
/// </summary>
/// <seealso cref="CustomFormatterAttribute" />
public class CheckboxFormatterAttribute : CustomFormatterAttribute
{
    /// <summary>
    /// Formatter type key
    /// </summary>
    public const string Key = "Checkbox";

    /// <summary>
    /// Initializes a new instance of the <see cref="CheckboxFormatterAttribute"/> class.
    /// </summary>
    public CheckboxFormatterAttribute()
        : base(Key)
    {
    }

    /// <summary>
    /// Gets or sets the icon corresponding to falsy value.
    /// </summary>
    /// <value>
    /// The false icon.
    /// </value>
    public string? FalseIcon
    {
        get { return GetOption<string>("falseIcon"); }
        set { SetOption("falseIcon", value); }
    }

    /// <summary>
    /// Gets or sets the text corresponding to falsy value.
    /// </summary>
    /// <value>
    /// The false text.
    /// </value>
    public string? FalseText
    {
        get { return GetOption<string>("falseText"); }
        set { SetOption("falseText", value); }
    }

    /// <summary>
    /// Gets or sets the icon corresponding to nullish value.
    /// </summary>
    /// <value>
    /// The null icon.
    /// </value>
    public string? NullIcon
    {
        get { return GetOption<string>("nullIcon"); }
        set { SetOption("nullIcon", value); }
    }

    /// <summary>
    /// Gets or sets the icon corresponding to truthy value.
    /// </summary>
    /// <value>
    /// The true icon.
    /// </value>
    public string? TrueIcon
    {
        get { return GetOption<string>("trueIcon"); }
        set { SetOption("trueIcon", value); }
    }

    /// <summary>
    /// Gets or sets the text corresponding to truthy value.
    /// </summary>
    /// <value>
    /// The true text.
    /// </value>
    public string? TrueText
    {
        get { return GetOption<string>("trueText"); }
        set { SetOption("trueText", value); }
    }

    /// <summary>
    /// Gets or sets a value indicating whether to show text next to checkbox icon.
    /// When displayed in header filter, defaults to true, otherwise defaults to false.
    /// </summary>
    public bool? ShowText
    {
        get { return GetOption<bool?>("showText"); }
        set { SetOption("showText", value); }
    }

    /// <summary>
    /// Gets or sets a value indicating whether to show a checkbox. By default, only the cells that can be edited have it.
    /// Set it to true when the value is changed by clicking it without an editor, or to false for a check mark in all the cells.
    /// </summary>
    public bool? ShowCheckbox
    {
        get { return GetOption<bool?>("showCheckbox"); }
        set { SetOption("showCheckbox", value); }
    }

    /// <summary>
    /// Gets or sets a value indicating whether to show hint (text) on hover when
    /// text is not displayed next to checkbox icon.
    /// When displayed in header filter, defaults to false, otherwise defaults to true
    /// when showText is false and any of the texts are provided, or there is a check mark.
    /// </summary>
    public bool? ShowHint
    {
        get { return GetOption<bool?>("showHint"); }
        set { SetOption("showHint", value); }
    }
}