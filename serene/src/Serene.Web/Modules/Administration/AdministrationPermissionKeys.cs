namespace Serene.Administration;

[NestedPermissionKeys]
[DisplayText("Administration")]
public class PermissionKeys
{
    [DescriptionText("User, Role and Permission Management")]
    [PermissionGrantTier(PermissionGrantTier.SuperAdminOnly)]
    public const string Security = "Administration:Security";

    [DescriptionText("Languages and Translations")]
    public const string Translation = "Administration:Translation";
}
