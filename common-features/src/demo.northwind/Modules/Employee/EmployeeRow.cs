using System.IO;

namespace Serenity.Demo.Northwind;

[NorthwindConnection, NorthwindModule, TableName("Employees")]
[DisplayText("Employees"), InstanceName("Employee")]
[ReadPermission(PermissionKeys.General)]
[ModifyPermission(PermissionKeys.General)]
[LookupScript]
public sealed class EmployeeRow : Row<EmployeeRow.RowFields>, IIdRow, INameRow
{
    [DisplayText("Employee Id"), Identity, IdProperty]
    public int? EmployeeID { get => fields.EmployeeID[this]; set => fields.EmployeeID[this] = value; }

    [DisplayText("Last Name"), Size(20), NotNull]
    public string? LastName { get => fields.LastName[this]; set => fields.LastName[this] = value; }

    [DisplayText("First Name"), Size(10), NotNull]
    public string? FirstName { get => fields.FirstName[this]; set => fields.FirstName[this] = value; }

    [DisplayText("Full Name"), NameProperty, QuickSearch]
    [Concat($"T0.[{nameof(FirstName)}]", "' '", $"T0.[{nameof(LastName)}]")]
    public string? FullName { get => fields.FullName[this]; set => fields.FullName[this] = value; }

    [DisplayText("Gender"), Case($"T0.[{nameof(TitleOfCourtesy)}] LIKE '%s%'", 2,
        $"T0.[{nameof(TitleOfCourtesy)}] LIKE '%Mr%'", 1)]
    public Gender? Gender { get => (Gender?)Fields.Gender[this]; set => fields.Gender[this] = (int?)value; } 

    [DisplayText("Title"), Size(30)]
    public string? Title { get => fields.Title[this]; set => fields.Title[this] = value; }

    [DisplayText("Courtesy Title"), Size(25)]
    public string? TitleOfCourtesy { get => fields.TitleOfCourtesy[this]; set => fields.TitleOfCourtesy[this] = value; }

    [DisplayText("Birth Date")]
    public DateTime? BirthDate { get => fields.BirthDate[this]; set => fields.BirthDate[this] = value; }

    [DisplayText("Hire Date")]
    public DateTime? HireDate { get => fields.HireDate[this]; set => fields.HireDate[this] = value; }

    [DisplayText("Address"), Size(60)]
    public string? Address { get => fields.Address[this]; set => fields.Address[this] = value; }

    [DisplayText("City"), Size(15)]
    public string? City { get => fields.City[this]; set => fields.City[this] = value; }

    [DisplayText("Region"), Size(15)]
    public string? Region { get => fields.Region[this]; set => fields.Region[this] = value; }

    [DisplayText("Postal Code"), Size(10)]
    public string? PostalCode { get => fields.PostalCode[this]; set => fields.PostalCode[this] = value; }

    [DisplayText("Country"), Size(15)]
    public string? Country { get => fields.Country[this]; set => fields.Country[this] = value; }

    [DisplayText("Home Phone"), Size(24)]
    public string? HomePhone { get => fields.HomePhone[this]; set => fields.HomePhone[this] = value; }

    [DisplayText("Phone Extension"), Size(4)]
    public string? Extension { get => fields.Extension[this]; set => fields.Extension[this] = value; }

    [DisplayText("Photo"), NotMapped]
    public Stream? Photo { get => fields.Photo[this]; set => fields.Photo[this] = value; }

    [DisplayText("Notes")]
    public string? Notes { get => fields.Notes[this]; set => fields.Notes[this] = value; }

    [DisplayText("Manager"), ForeignKey(typeof(EmployeeRow)), LeftJoin("jReportsTo")]
    public int? ReportsTo { get => fields.ReportsTo[this]; set => fields.ReportsTo[this] = value; }

    [DisplayText("Photo Path"), Size(255)]
    public string? PhotoPath { get => fields.PhotoPath[this]; set => fields.PhotoPath[this] = value; }

    [DisplayText("Manager's Full Name"), Origin("jReportsTo", nameof(FullName))]
    public string? ReportsToFullName { get => fields.ReportsToFullName[this]; set => fields.ReportsToFullName[this] = value; }

    public class RowFields : RowFieldsBase
    {
        public Int32Field EmployeeID = null!;
        public StringField LastName = null!;
        public StringField FirstName = null!;
        public StringField FullName = null!;
        public StringField Title = null!;
        public StringField TitleOfCourtesy = null!;
        public DateTimeField BirthDate = null!;
        public DateTimeField HireDate = null!;
        public StringField Address = null!;
        public StringField City = null!;
        public StringField Region = null!;
        public StringField PostalCode = null!;
        public StringField Country = null!;
        public StringField HomePhone = null!;
        public StringField Extension = null!;
        public StreamField Photo = null!;
        public StringField Notes = null!;
        public Int32Field ReportsTo = null!;
        public StringField PhotoPath = null!;

        public StringField ReportsToFullName = null!;

        public Int32Field Gender = null!;
    }
}