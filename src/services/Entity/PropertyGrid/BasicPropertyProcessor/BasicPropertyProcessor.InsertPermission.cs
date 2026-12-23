namespace Serenity.PropertyGrid;

public partial class BasicPropertyProcessor : PropertyProcessor
{
    private static void SetInsertPermission(IPropertySource source, PropertyItem item)
    {
        // [ModifyPermission] is for both, as it is on the property of a row
        PermissionAttributeBase? attr = source.GetAttribute<InsertPermissionAttribute>(AttributeOrigin.ExcludeBasedOnField);
        attr ??= source.GetAttribute<ModifyPermissionAttribute>(AttributeOrigin.ExcludeBasedOnField);
        if (attr != null)
        {
            if (attr.Permission != SpecialPermissionKeys.Public)
                item.InsertPermission = attr.Permission;

            return;
        }

        if (source.BasedOnField is not null)
        {
            if (source.BasedOnField.InsertPermission != null &&
                source.BasedOnField.InsertPermission != SpecialPermissionKeys.Public)
                item.InsertPermission = source.BasedOnField.InsertPermission;
        }
    }
}