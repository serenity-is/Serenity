namespace Serene;

// public, as the login and other account pages show the site title to anonymous users
[NestedLocalTexts(Prefix = "Forms.", Permission = SpecialPermissionKeys.Public)]
public static partial class SiteFormTexts
{
    public static readonly LocalText SiteTitle = "Serene";
}