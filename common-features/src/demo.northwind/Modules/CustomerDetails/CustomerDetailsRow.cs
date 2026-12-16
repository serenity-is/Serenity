namespace Serenity.Demo.Northwind;

[NorthwindConnection, NorthwindModule, TableName("CustomerDetails")]
[DisplayText("Customer Details"), InstanceName("Customer Details")]
[ReadPermission(PermissionKeys.General)]
[ModifyPermission(PermissionKeys.General)]
public sealed class CustomerDetailsRow : Row<CustomerDetailsRow.RowFields>, IIdRow, INameRow
{
    const string jLastContactedBy = nameof(jLastContactedBy);

    [DisplayText("Customer"), Size(5), PrimaryKey, IdProperty]
    public string? CustomerID { get => fields.CustomerID[this]; set => fields.CustomerID[this] = value; }

    [DisplayText("Last Contact Date")]
    public DateTime? LastContactDate { get => fields.LastContactDate[this]; set => fields.LastContactDate[this] = value; }

    [DisplayText("Last Contacted By"), ForeignKey(typeof(EmployeeRow)), LeftJoin(jLastContactedBy), TextualField(nameof(LastContactedByFullName))]
    public int? LastContactedBy { get => fields.LastContactedBy[this]; set => fields.LastContactedBy[this] = value; }

    [DisplayText("Last Contacted By"), Origin(jLastContactedBy, nameof(EmployeeRow.FullName))]
    public string? LastContactedByFullName { get => fields.LastContactedByFullName[this]; set => fields.LastContactedByFullName[this] = value; }

    [DisplayText("Email"), Size(100), QuickSearch, NameProperty]
    public string? Email { get => fields.Email[this]; set => fields.Email[this] = value; }

    [DisplayText("Send Bulletin"), NotNull]
    public bool? SendBulletin { get => fields.SendBulletin[this]; set => fields.SendBulletin[this] = value; }

    public class RowFields : RowFieldsBase
    {
        public StringField CustomerID = null!;
        public DateTimeField LastContactDate = null!;
        public Int32Field LastContactedBy = null!;
        public StringField Email = null!;
        public BooleanField SendBulletin = null!;

        public StringField LastContactedByFullName = null!;
    }
}