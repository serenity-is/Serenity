using Serenity.Extensions.Entities;

namespace Serene.Administration;

[DefaultConnection, AdministrationModule, TableName("Users")]
[DisplayText("Users"), InstanceName("User")]
[ReadPermission(PermissionKeys.Security)]
[ModifyPermission(PermissionKeys.Security)]
[LookupScript(Permission = PermissionKeys.Security)]
public sealed class UserRow : LoggingRow<UserRow.RowFields>, IIdRow, INameRow, INormalizedUsernameRow, INormalizedEmailRow, IIsActiveRow, IDisplayNameRow, IEmailRow, IPasswordRow, IDirectoryUserRow
{
    [DisplayText("User Id"), Identity, IdProperty]
    public int? UserId { get => fields.UserId[this]; set => fields.UserId[this] = value; }

    [DisplayText("Username"), Size(100), NotNull, QuickSearch, LookupInclude, NameProperty]
    public string? Username { get => fields.Username[this]; set => fields.Username[this] = value; }

    [DisplayText("Normalized Username"), Size(100), NotNull, Insertable(false), Updatable(false), MinSelectLevel(SelectLevel.Never)]
    public string? NormalizedUsername { get => fields.NormalizedUsername[this]; set => fields.NormalizedUsername[this] = value; }

    [DisplayText("Source"), Size(4), NotNull, Insertable(false), Updatable(false), DefaultValue("site")]
    public string? Source { get => fields.Source[this]; set => fields.Source[this] = value; }

    [DisplayText("Password Hash"), Size(86), NotNull, Insertable(false), Updatable(false), MinSelectLevel(SelectLevel.Never)]
    public string? PasswordHash { get => fields.PasswordHash[this]; set => fields.PasswordHash[this] = value; }

    [DisplayText("Password Salt"), Size(10), NotNull, Insertable(false), Updatable(false), MinSelectLevel(SelectLevel.Never)]
    public string? PasswordSalt { get => fields.PasswordSalt[this]; set => fields.PasswordSalt[this] = value; }

    [DisplayText("Display Name"), Size(100), NotNull, LookupInclude]
    public string? DisplayName { get => fields.DisplayName[this]; set => fields.DisplayName[this] = value; }

    [DisplayText("Email"), Size(100)]
    public string? Email { get => fields.Email[this]; set => fields.Email[this] = value; }

    [DisplayText("Normalized Email"), Size(100), Insertable(false), Updatable(false), MinSelectLevel(SelectLevel.Never)]
    public string? NormalizedEmail { get => fields.NormalizedEmail[this]; set => fields.NormalizedEmail[this] = value; }

    [DisplayText("User Image"), Size(100)]
    [ImageUploadEditor(FilenameFormat = "UserImage/~", CopyToHistory = true)]
    public string? UserImage { get => fields.UserImage[this]; set => fields.UserImage[this] = value; }

    [DisplayText("Password"), Size(50), NotMapped]
    public string? Password { get => fields.Password[this]; set => fields.Password[this] = value; }

    [DisplayText("Activated"), NotNull, Insertable(false), Updatable(true)]
    public short? IsActive { get => fields.IsActive[this]; set => fields.IsActive[this] = value; }

    [DisplayText("Confirm Password"), Size(50), NotMapped]
    public string? PasswordConfirm { get => fields.PasswordConfirm[this]; set => fields.PasswordConfirm[this] = value; }

    [DisplayText("Last Directory Update"), Insertable(false), Updatable(false)]
    public DateTime? LastDirectoryUpdate { get => fields.LastDirectoryUpdate[this]; set => fields.LastDirectoryUpdate[this] = value; }

    [DisplayText("Roles"), LinkingSetRelation(typeof(UserRoleRow), nameof(UserRoleRow.UserId), nameof(UserRoleRow.RoleId))]
    [AsyncLookupEditor(typeof(RoleRow), Multiple = true)]
    public List<int>? Roles { get => fields.Roles[this]; set => fields.Roles[this] = value; }

    StringField INormalizedUsernameRow.NormalizedUsernameField => fields.NormalizedUsername;
    StringField INormalizedEmailRow.NormalizedEmailField => fields.NormalizedEmail;
    StringField IDisplayNameRow.DisplayNameField => fields.DisplayName;
    StringField IEmailRow.EmailField => fields.Email;
    Int16Field IIsActiveRow.IsActiveField => fields.IsActive;
    StringField IPasswordRow.PasswordHashField => fields.PasswordHash;
    StringField IPasswordRow.PasswordSaltField => fields.PasswordSalt;
    StringField IDirectoryUserRow.SourceField => fields.Source;
    DateTimeField IDirectoryUserRow.LastDirectoryUpdateField => fields.LastDirectoryUpdate;

    public class RowFields : LoggingRowFields
    {
        public Int32Field UserId = null!;
        public StringField Username = null!;
        public StringField NormalizedUsername = null!;
        public StringField Source = null!;
        public StringField PasswordHash = null!;
        public StringField PasswordSalt = null!;
        public StringField DisplayName = null!;
        public StringField Email = null!;
        public StringField NormalizedEmail = null!;
        public StringField UserImage = null!;
        public DateTimeField LastDirectoryUpdate = null!;
        public Int16Field IsActive = null!;

        public StringField Password = null!;
        public StringField PasswordConfirm = null!;

        public ListField<int> Roles = null!;
    }
}