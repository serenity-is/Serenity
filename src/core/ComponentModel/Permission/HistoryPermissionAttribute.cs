namespace Serenity.Data;

/// <summary>
/// Sets the permission to see the history of the records of the row, e.g. its changes in the audit log. Without it, the
/// history of a record needs the read permission of its row (<see cref="ReadPermissionAttribute"/>), so everyone who can
/// open a record can see who changed what in it. With it, e.g. <c>[HistoryPermission("Northwind:Management")]</c>, only
/// the users with that permission can.
/// </summary>
/// <seealso cref="PermissionAttributeBase" />
public class HistoryPermissionAttribute : PermissionAttributeBase
{
    /// <summary>
    /// Initializes a new instance of the <see cref="HistoryPermissionAttribute"/> class.
    /// </summary>
    /// <param name="permission">The permission.</param>
    public HistoryPermissionAttribute(object permission)
        : base(permission)
    {
    }

    /// <summary>
    /// Initializes a new instance of the <see cref="HistoryPermissionAttribute"/> class.
    /// A colon is inserted between module and permission to generate permission key.
    /// </summary>
    /// <param name="module">The module.</param>
    /// <param name="permission">The permission.</param>
    public HistoryPermissionAttribute(object module, object permission)
        : base(module, permission)
    {
    }

    /// <summary>
    /// Initializes a new instance of the <see cref="HistoryPermissionAttribute"/> class.
    /// A colon is inserted between module, submodule and permission to generate permission key.
    /// </summary>
    /// <param name="module">The module.</param>
    /// <param name="submodule">The submodule.</param>
    /// <param name="permission">The permission.</param>
    public HistoryPermissionAttribute(object module, object submodule, object permission)
        : base(module, submodule, permission)
    {
    }
}
