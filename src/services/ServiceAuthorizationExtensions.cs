namespace Serenity.Data;

/// <summary>
///   Contains static extension methods for DbField and Meta objects.</summary>
public static class ServiceAuthorizationExtensions
{
    private static string? GetPermissionFor(Type sourceType, params Type[] attributeTypes)
    {
        ArgumentNullException.ThrowIfNull(sourceType);

        if (attributeTypes.IsEmptyOrNull())
            throw new ArgumentNullException(nameof(attributeTypes));

        PermissionAttributeBase? attr = null;
        foreach (var attributeType in attributeTypes)
        {
            var lst = sourceType.GetCustomAttributes(attributeType, true);
            if (lst.Length > 0)
            {
                attr = lst[0] as PermissionAttributeBase ?? throw new ArgumentOutOfRangeException(attributeType.Name +
                        " is not a subclass of PermissionAttributeBase!");
                break;
            }
        }

        if (attr == null)
        {
            throw new ArgumentOutOfRangeException(nameof(sourceType),
                "ServiceAuthorize method is created with source type of " +
                sourceType.Name + ", but it has no " +
                string.Join(" OR ", attributeTypes.Select(x => x.Name)) + " attribute(s)");
        }

        return attr.Permission;
    }

    private static void AuthorizeOperation(IPermissionService permissions, ITextLocalizer localizer, Type sourceType, params Type[] attributeTypes)
    {
        var permission = GetPermissionFor(sourceType, attributeTypes);
        permissions.ValidatePermission(permission, localizer);
    }

    /// <summary>
    /// Authorizes list request access similar to [AuthorizeList] attribute.
    /// </summary>
    /// <typeparam name="TRow">Type of row to get ReadPermissionAttribute from</typeparam>
    /// <param name="permissions">Permission service</param>
    /// <param name="localizer">Text localizer</param>
    public static void AuthorizeList<TRow>(this IPermissionService permissions, ITextLocalizer localizer)
    {
        AuthorizeOperation(permissions, localizer, typeof(TRow), typeof(ReadPermissionAttribute));
    }

    /// <summary>
    /// Authorizes list request access similar to [AuthorizeList] attribute.
    /// </summary>
    /// <typeparam name="TRow">Type of row to get ReadPermissionAttribute from</typeparam>
    /// <param name="context">Request context</param>
    public static void AuthorizeList<TRow>(this IRequestContext context)
    {
        AuthorizeOperation(context.Permissions, context.Localizer, typeof(TRow), typeof(ReadPermissionAttribute));
    }

    /// <summary>
    /// Authorizes create request access similar to [AuthorizeCreate] attribute.
    /// </summary>
    /// <typeparam name="TRow">Type of row to get Insert/Modify/Read permission attribute from</typeparam>
    /// <param name="permissions">Permission service</param>
    /// <param name="localizer">Text localizer</param>
    public static void AuthorizeCreate<TRow>(this IPermissionService permissions, ITextLocalizer localizer)
    {
        AuthorizeOperation(permissions, localizer, typeof(TRow), typeof(InsertPermissionAttribute), typeof(ModifyPermissionAttribute), typeof(ReadPermissionAttribute));
    }

    /// <summary>
    /// Authorizes create request access similar to [AuthorizeCreate] attribute.
    /// </summary>
    /// <typeparam name="TRow">Type of row to get Insert/Modify/Read permission attribute from</typeparam>
    /// <param name="context">Request context</param>
    public static void AuthorizeCreate<TRow>(this IRequestContext context)
    {
        AuthorizeOperation(context.Permissions, context.Localizer, typeof(TRow), typeof(InsertPermissionAttribute), typeof(ModifyPermissionAttribute), typeof(ReadPermissionAttribute));
    }

    /// <summary>
    /// Authorizes delete request access similar to [AuthorizeUpdate] attribute.
    /// </summary>
    /// <typeparam name="TRow">Type of row to get Insert/Modify/Read permission attribute from</typeparam>
    /// <param name="permissions">Permission service</param>
    /// <param name="localizer">Text localizer</param>
    public static void AuthorizeUpdate<TRow>(this IPermissionService permissions, ITextLocalizer localizer)
    {
        AuthorizeOperation(permissions, localizer, typeof(TRow), typeof(UpdatePermissionAttribute), typeof(ModifyPermissionAttribute), typeof(ReadPermissionAttribute));
    }

    /// <summary>
    /// Authorizes delete request access similar to [AuthorizeUpdate] attribute.
    /// </summary>
    /// <typeparam name="TRow">Type of row to get Insert/Modify/Read permission attribute from</typeparam>
    /// <param name="context">Request context</param>
    public static void AuthorizeUpdate<TRow>(this IRequestContext context)
    {
        AuthorizeOperation(context.Permissions, context.Localizer, typeof(TRow), typeof(UpdatePermissionAttribute), typeof(ModifyPermissionAttribute), typeof(ReadPermissionAttribute));
    }

    /// <summary>
    /// Authorizes update request access similar to [AuthorizeDelete] attribute.
    /// </summary>
    /// <typeparam name="TRow">Type of row to get Delete/Modify/Read permission attribute from</typeparam>
    /// <param name="permissions">Permission service</param>
    /// <param name="localizer">Text localizer</param>
    public static void AuthorizeDelete<TRow>(this IPermissionService permissions, ITextLocalizer localizer)
    {
        AuthorizeOperation(permissions, localizer, typeof(TRow), typeof(DeletePermissionAttribute), typeof(ModifyPermissionAttribute), typeof(ReadPermissionAttribute));
    }

    /// <summary>
    /// Authorizes update request access similar to [AuthorizeDelete] attribute.
    /// </summary>
    /// <typeparam name="TRow">Type of row to get Delete/Modify/Read permission attribute from</typeparam>
    /// <param name="context">Request context</param>
    public static void AuthorizeDelete<TRow>(this IRequestContext context)
    {
        AuthorizeOperation(context.Permissions, context.Localizer, typeof(TRow), typeof(DeletePermissionAttribute), typeof(ModifyPermissionAttribute), typeof(ReadPermissionAttribute));
    }

    /// <summary>
    /// Authorizes undelete request access similar to [AuthorizeUndelete] attribute.
    /// </summary>
    /// <typeparam name="TRow">Type of row to get Undelete/Delete/Modify/Read permission attribute from</typeparam>
    /// <param name="permissions">Permission service</param>
    /// <param name="localizer">Text localizer</param>
    public static void AuthorizeUndelete<TRow>(this IPermissionService permissions, ITextLocalizer localizer)
    {
        AuthorizeOperation(permissions, localizer, typeof(TRow), typeof(UndeletePermissionAttribute), typeof(DeletePermissionAttribute), typeof(ModifyPermissionAttribute), typeof(ReadPermissionAttribute));
    }

    /// <summary>
    /// Authorizes undelete request access similar to [AuthorizeUndelete] attribute.
    /// </summary>
    /// <typeparam name="TRow">Type of row to get Undelete/Delete/Modify/Read permission attribute from</typeparam>
    /// <param name="context">Request context</param>
    public static void AuthorizeUndelete<TRow>(this IRequestContext context)
    {
        AuthorizeOperation(context.Permissions, context.Localizer, typeof(TRow), typeof(UndeletePermissionAttribute), typeof(DeletePermissionAttribute), typeof(ModifyPermissionAttribute), typeof(ReadPermissionAttribute));
    }

    /// <summary>
    /// Gets the permission to see the history of the records of a row type: its <see cref="HistoryPermissionAttribute"/>,
    /// else its <see cref="ReadPermissionAttribute"/>, or null when it has neither, which should be denied.
    /// </summary>
    /// <param name="rowType">The row type.</param>
    public static string? GetHistoryPermission(Type rowType)
    {
        ArgumentNullException.ThrowIfNull(rowType);
        return (rowType.GetCustomAttribute<HistoryPermissionAttribute>(true) as PermissionAttributeBase ??
            rowType.GetCustomAttribute<ReadPermissionAttribute>(true))?.Permission;
    }

    /// <summary>
    /// Authorizes seeing the history of the records of a row type, by its History, else Read permission attribute.
    /// </summary>
    /// <param name="context">Request context</param>
    /// <param name="rowType">The row type.</param>
    public static void AuthorizeHistory(this IRequestContext context, Type rowType)
    {
        ArgumentNullException.ThrowIfNull(context);
        context.Permissions.ValidatePermission(GetHistoryPermission(rowType) ?? SpecialPermissionKeys.Deny, context.Localizer);
    }
}