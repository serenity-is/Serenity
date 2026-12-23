namespace Serenity.Extensions;

/// <summary>
/// Who can grant or revoke which permissions, read from the "PermissionGrants" section of the settings, as a list of
/// permission key patterns (see <see cref="PermissionPattern"/>) for each <see cref="PermissionGrantTier"/>, separated by
/// commas, semicolons or white space (see <see cref="SettingsList"/>), e.g.
/// <code>
/// "PermissionGrants": {
///   "Grantable": "*",
///   "HolderOnly": "Administration:*",
///   "SuperAdminOnly": "Administration:Security, Administration:Credentials"
/// }
/// </code>
/// A key gets the most restrictive tier with a pattern that matches it, so a broad "Grantable" never loosens a stricter
/// one, and a key that matches no pattern is <see cref="PermissionGrantTier.HolderOnly"/>. Without the section, everything
/// is grantable, as before. The lists add to the tiers the permission keys declare in code with
/// <see cref="PermissionGrantTierAttribute"/>, which <see cref="UseDefaultTiers"/> turns off.
/// <para>
/// A pattern that starts with "!" excludes the keys it matches from its tier: from the other patterns of the list, and
/// from the tier the keys declare in code, e.g. <c>"HolderOnly": "Administration:*, !Administration:Translation"</c>, or
/// <c>"SuperAdminOnly": "!Administration:Settings"</c> for a key that declares that tier. An excluded key gets the tier of
/// the other lists. An exclusion only takes away what the same tier gives, so a list of exclusions alone matches nothing,
/// and a "Grantable" list that excludes something has to include the rest, e.g. <c>"*, !MyModule:Secret"</c>.
/// </para>
/// <para>
/// The members of a role have its key as a permission, e.g. "Role:Board", so a "HolderOnly" or "SuperAdminOnly" pattern
/// for it, e.g. "Role:Board" or "Role:*", decides who can add members to the role or remove them, besides the permissions
/// of the role. Only the patterns that start with "Role:" match such a key: with "*", a role can still be given by who
/// can grant its permissions.
/// </para> The lists are texts rather than arrays, as a settings file or an environment variable replaces
/// a text as a whole, where the items of an array would be merged by their index.
/// </summary>
[DefaultSectionKey(SectionKey)]
public class PermissionGrantOptions
{
    /// <summary>
    /// The default section key in appsettings.json
    /// </summary>
    public const string SectionKey = "PermissionGrants";

    /// <summary>
    /// The grantable patterns when <see cref="Grantable"/> is not set: everything.
    /// </summary>
    public const string DefaultGrantable = "*";

    /// <summary>
    /// The patterns of the permissions that any administrator who can manage permissions can grant, also one who does not
    /// have them. When not set, <see cref="DefaultGrantable"/>; an empty text means none.
    /// </summary>
    public string? Grantable { get; set; }

    /// <summary>
    /// The patterns of the permissions that only an administrator who has them can grant.
    /// </summary>
    public string? HolderOnly { get; set; }

    /// <summary>
    /// The patterns of the permissions that only a super admin can grant.
    /// </summary>
    public string? SuperAdminOnly { get; set; }

    /// <summary>
    /// Whether the tiers that the permission keys declare with <see cref="PermissionGrantTierAttribute"/> apply, true by
    /// default; a key then gets the most restrictive of its declared tier and the one of these lists. Set it to false to
    /// decide every tier by these lists alone, e.g. to let administrators grant a permission that a feature declares as
    /// super admin only.
    /// </summary>
    public bool UseDefaultTiers { get; set; } = true;

    /// <summary>
    /// Gets who can grant a permission: the most restrictive tier with a pattern that matches it, else
    /// <see cref="PermissionGrantTier.HolderOnly"/>.
    /// </summary>
    /// <param name="permissionKey">The permission key.</param>
    /// <returns>The tier.</returns>
    public PermissionGrantTier GetTier(string permissionKey)
    {
        return GetTier(permissionKey, null);
    }

    /// <summary>
    /// Gets who can grant a permission: the most restrictive of the tier it declares, unless
    /// <see cref="UseDefaultTiers"/> is off, and the one of these lists, see <see cref="GetTier(string)"/>.
    /// </summary>
    /// <param name="permissionKey">The permission key.</param>
    /// <param name="defaultTiers">The tiers the permission keys declare, see <see cref="PermissionGrantDefaults"/>.</param>
    /// <returns>The tier.</returns>
    public PermissionGrantTier GetTier(string permissionKey, IReadOnlyDictionary<string, PermissionGrantTier>? defaultTiers)
    {
        var tier = GetListTier(permissionKey);
        // a declared tier applies unless the list of that tier excludes the key
        if (UseDefaultTiers && defaultTiers != null && permissionKey != null &&
            defaultTiers.TryGetValue(permissionKey, out var declared) && declared > tier &&
            !IsExcluded(GetList(declared), permissionKey))
            tier = declared;

        return tier;
    }

    /// <summary>The prefix of the permission key that the members of a role have, e.g. "Role:Board".</summary>
    public const string RoleKeyPrefix = "Role:";

    /// <summary>Whether a permission key is the one that the members of a role have, e.g. "Role:Board".</summary>
    /// <param name="permissionKey">The permission key.</param>
    public static bool IsRoleKey(string? permissionKey) =>
        permissionKey?.StartsWith(RoleKeyPrefix, StringComparison.OrdinalIgnoreCase) == true;

    /// <summary>The list of a tier.</summary>
    private string? GetList(PermissionGrantTier tier) => tier switch
    {
        PermissionGrantTier.SuperAdminOnly => SuperAdminOnly,
        PermissionGrantTier.HolderOnly => HolderOnly,
        _ => Grantable ?? DefaultGrantable
    };

    private PermissionGrantTier GetListTier(string permissionKey)
    {
        if (IsMatch(SuperAdminOnly, permissionKey))
            return PermissionGrantTier.SuperAdminOnly;

        if (IsMatch(HolderOnly, permissionKey))
            return PermissionGrantTier.HolderOnly;

        // no rule names the role, so its permissions decide who can give it
        if (IsRoleKey(permissionKey))
            return PermissionGrantTier.Grantable;

        if (IsMatch(Grantable ?? DefaultGrantable, permissionKey))
            return PermissionGrantTier.Grantable;

        return PermissionGrantTier.HolderOnly;
    }

    /// <summary>The prefix of a pattern that excludes the keys it matches from its tier.</summary>
    public const char ExcludePrefix = '!';

    /// <summary>
    /// Whether a pattern of a list includes the key, and none of its exclusions excludes it. The key of a role is only
    /// included by a pattern that is for roles, e.g. "Role:Board" or "Role:*".
    /// </summary>
    private static bool IsMatch(string? patterns, string permissionKey)
    {
        var included = false;
        var isRoleKey = IsRoleKey(permissionKey);
        foreach (var pattern in SettingsList.Split(patterns))
        {
            if (pattern.Length > 0 && pattern[0] == ExcludePrefix)
            {
                if (PermissionPattern.IsMatch(pattern[1..], permissionKey))
                    return false;
            }
            else if (!included && (!isRoleKey || IsRoleKey(pattern)) && PermissionPattern.IsMatch(pattern, permissionKey))
                included = true;
        }

        return included;
    }

    /// <summary>Whether an exclusion of a list excludes the key.</summary>
    private static bool IsExcluded(string? patterns, string permissionKey)
    {
        foreach (var pattern in SettingsList.Split(patterns))
            if (pattern.Length > 1 && pattern[0] == ExcludePrefix && PermissionPattern.IsMatch(pattern[1..], permissionKey))
                return true;

        return false;
    }
}
