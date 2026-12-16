namespace Serene.Administration;

[DefaultConnection, AdministrationModule, TableName("UserRoles")]
[DisplayText("User Roles"), InstanceName("User Role")]
[ReadPermission(PermissionKeys.Security)]
[ModifyPermission(PermissionKeys.Security)]
[TwoLevelCached(typeof(UserPermissionRow))]
public sealed class UserRoleRow : Row<UserRoleRow.RowFields>, IIdRow, IUserRoleRow
{
    const string jRole = nameof(jRole);
    const string jUser = nameof(jUser);

    [DisplayText("User Role Id"), Identity, IdProperty]
    public long? UserRoleId { get => fields.UserRoleId[this]; set => fields.UserRoleId[this] = value; }

    [DisplayText("User Id"), NotNull, ForeignKey(typeof(UserRow)), LeftJoin(jUser)]
    public int? UserId { get => fields.UserId[this]; set => fields.UserId[this] = value; }

    [DisplayText("Role Id"), NotNull, ForeignKey(typeof(RoleRow)), LeftJoin(jRole)]
    public int? RoleId { get => fields.RoleId[this]; set => fields.RoleId[this] = value; }

    [DisplayText("Username"), Expression($"{jUser}.[Username]")]
    public string? Username { get => fields.Username[this]; set => fields.Username[this] = value; }

    [DisplayText("User Display Name"), Expression($"{jUser}.[DisplayName]")]
    public string? User { get => fields.User[this]; set => fields.User[this] = value; }

    [DisplayText("Role"), Expression($"{jRole}.[RoleName]")]
    public string? RoleName { get => fields.RoleName[this]; set => fields.RoleName[this] = value; }

    public Field UserIdField => fields.UserId;

    public StringField RoleKeyOrNameField => fields.RoleName;

    public class RowFields : RowFieldsBase
    {
        public Int64Field UserRoleId = null!;
        public Int32Field UserId = null!;
        public Int32Field RoleId = null!;

        public StringField Username = null!;
        public StringField User = null!;
        public StringField RoleName = null!;
    }
}