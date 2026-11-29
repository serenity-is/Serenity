namespace Serenity.ComponentModel;

/// <summary>
/// Tells that a change of a setting, or of any setting of a class, only applies after the application
/// restarts, e.g. as its value is read once at startup. A settings page says so next to the setting.
/// </summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Property, AllowMultiple = false, Inherited = false)]
public class RequiresRestartAttribute : Attribute
{
}
