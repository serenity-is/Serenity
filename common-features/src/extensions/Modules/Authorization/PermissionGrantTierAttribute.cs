namespace Serenity.Extensions;

/// <summary>
/// Declares who can grant or revoke a permission by default, on the constant of its key in a
/// <see cref="NestedPermissionKeysAttribute"/> class, so a feature brings the tier of its permissions with it instead of
/// each application listing them in the "PermissionGrants" settings, e.g.
/// <code>
/// [DescriptionText("Schedule reports without limits")]
/// [PermissionGrantTier(PermissionGrantTier.SuperAdminOnly)]
/// public const string ScheduleUnlimited = "Reports:ScheduleUnlimited";
/// </code>
/// The settings lists add to these tiers, and the most restrictive one applies, see
/// <see cref="PermissionGrantOptions.UseDefaultTiers"/>.
/// </summary>
/// <param name="tier">The tier of the permission.</param>
[AttributeUsage(AttributeTargets.Field, AllowMultiple = false)]
public sealed class PermissionGrantTierAttribute(PermissionGrantTier tier) : Attribute
{
    /// <summary>The tier of the permission.</summary>
    public PermissionGrantTier Tier { get; } = tier;
}
