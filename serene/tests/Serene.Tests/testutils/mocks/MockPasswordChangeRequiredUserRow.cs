using Serenity.Extensions;

namespace Serenity.Testing;

[DefaultConnection]
public class MockPasswordChangeRequiredUserRow : Row<MockPasswordChangeRequiredUserRow.RowFields>, IIdRow, INameRow, IEmailRow,
    IPasswordRow, IPasswordChangeRequiredRow
{
    [IdProperty]
    public int? UserId { get => fields.UserId[this]; set => fields.UserId[this] = value; }

    [NameProperty]
    public string? Name { get => fields.Name[this]; set => fields.Name[this] = value; }

    public string? Email { get => fields.Email[this]; set => fields.Email[this] = value; }
    public string? PasswordHash { get => fields.PasswordHash[this]; set => fields.PasswordHash[this] = value; }
    public string? PasswordSalt { get => fields.PasswordSalt[this]; set => fields.PasswordSalt[this] = value; }
    public bool? PasswordChangeRequired { get => fields.PasswordChangeRequired[this]; set => fields.PasswordChangeRequired[this] = value; }

    StringField IEmailRow.EmailField => fields.Email;
    StringField IPasswordRow.PasswordHashField => fields.PasswordHash;
    StringField IPasswordRow.PasswordSaltField => fields.PasswordSalt;
    BooleanField IPasswordChangeRequiredRow.PasswordChangeRequiredField => fields.PasswordChangeRequired;

    public class RowFields : RowFieldsBase
    {
        public Int32Field UserId = null!;
        public StringField Name = null!;
        public StringField Email = null!;
        public StringField PasswordHash = null!;
        public StringField PasswordSalt = null!;
        public BooleanField PasswordChangeRequired = null!;
    }
}
