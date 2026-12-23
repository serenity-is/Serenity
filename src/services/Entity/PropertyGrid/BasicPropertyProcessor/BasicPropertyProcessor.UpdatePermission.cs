namespace Serenity.PropertyGrid;

public partial class BasicPropertyProcessor : PropertyProcessor
{
    private static void SetUpdatePermission(IPropertySource source, PropertyItem item)
    {
        // [ModifyPermission] is for both, as it is on the property of a row
        PermissionAttributeBase? attr = source.GetAttribute<UpdatePermissionAttribute>(AttributeOrigin.ExcludeBasedOnField);
        attr ??= source.GetAttribute<ModifyPermissionAttribute>(AttributeOrigin.ExcludeBasedOnField);
        if (attr != null)
        {
            if (attr.Permission != SpecialPermissionKeys.Public)
                item.UpdatePermission = attr.Permission;

            return;
        }

        if (source.BasedOnField is not null)
        {
            if (source.BasedOnField.UpdatePermission != null &&
                source.BasedOnField.UpdatePermission != SpecialPermissionKeys.Public)
                item.UpdatePermission = source.BasedOnField.UpdatePermission;
        }
    }
}