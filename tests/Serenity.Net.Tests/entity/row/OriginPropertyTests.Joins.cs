namespace Serenity.Data;

public class OriginPropertyTestsJoins
{
    [TableName("Cities")]
    public class CityRow : Row<CityRow.RowFields>
    {
        [Identity]
        public int? CityID { get => fields.CityID[this]; set => fields.CityID[this] = value; }
        public string Name { get => fields.Name[this]; set => fields.Name[this] = value; }
        public string Code { get => fields.Code[this]; set => fields.Code[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field CityID;
            public StringField Name;
            public StringField Code;
        }
    }

    [TableName("Customers")]
    [LeftJoin("cd", "CustomerDetails", "cd.[ID] = T0.[CustomerID]")]
    [LeftJoin("cn", "CustomerNotes", "[NoteCustomerID] = T0.[CustomerID]")]
    [LeftJoin("cx", "CustomerExtras", "cx.[DetailID] = cd.[ID]")]
    [OuterApply("ca", "SELECT ca.[Total] FROM Orders ca WHERE ca.[CustomerID] = T0.[CustomerID]")]
    public class CustomerRow : Row<CustomerRow.RowFields>
    {
        private const string jCity = nameof(jCity);

        [Identity]
        public int? CustomerID { get => fields.CustomerID[this]; set => fields.CustomerID[this] = value; }

        [ForeignKey(typeof(CityRow)), LeftJoin(jCity)]
        public int? CityID { get => fields.CityID[this]; set => fields.CityID[this] = value; }

        [Origin(jCity, nameof(CityRow.Name))]
        public string CityName { get => fields.CityName[this]; set => fields.CityName[this] = value; }

        [Origin(jCity, nameof(CityRow.Code))]
        public string CityCode { get => fields.CityCode[this]; set => fields.CityCode[this] = value; }

        [Expression("cd.[Email]")]
        public string Email { get => fields.Email[this]; set => fields.Email[this] = value; }

        [Expression("cn.[Note]")]
        public string Note { get => fields.Note[this]; set => fields.Note[this] = value; }

        [Expression("cx.[Extra]")]
        public string Extra { get => fields.Extra[this]; set => fields.Extra[this] = value; }

        [Expression("ca.[Total]")]
        public decimal? Total { get => fields.Total[this]; set => fields.Total[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field CustomerID;
            public Int32Field CityID;
            public StringField CityName;
            public StringField CityCode;
            public StringField Email;
            public StringField Note;
            public StringField Extra;
            public DecimalField Total;
        }
    }

    [TableName("Orders")]
    public class OrderRow : Row<OrderRow.RowFields>
    {
        private const string jCustomer = nameof(jCustomer);

        [Identity]
        public int? OrderID { get => fields.OrderID[this]; set => fields.OrderID[this] = value; }

        [ForeignKey(typeof(CustomerRow)), LeftJoin(jCustomer)]
        public int? CustomerID { get => fields.CustomerID[this]; set => fields.CustomerID[this] = value; }

        [Origin(jCustomer, nameof(CustomerRow.CityName))]
        public string CityName { get => fields.CityName[this]; set => fields.CityName[this] = value; }

        [Origin(jCustomer, nameof(CustomerRow.CityCode))]
        public string CityCode { get => fields.CityCode[this]; set => fields.CityCode[this] = value; }

        [Origin(jCustomer, nameof(CustomerRow.Email))]
        public string Email { get => fields.Email[this]; set => fields.Email[this] = value; }

        [Origin(jCustomer, nameof(CustomerRow.Note))]
        public string Note { get => fields.Note[this]; set => fields.Note[this] = value; }

        [Origin(jCustomer, nameof(CustomerRow.Extra))]
        public string Extra { get => fields.Extra[this]; set => fields.Extra[this] = value; }

        [Origin(jCustomer, nameof(CustomerRow.Total))]
        public decimal? Total { get => fields.Total[this]; set => fields.Total[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field OrderID;
            public Int32Field CustomerID;
            public StringField CityName;
            public StringField CityCode;
            public StringField Email;
            public StringField Note;
            public StringField Extra;
            public DecimalField Total;
        }
    }

    [TableName("Lines")]
    public class LineRow : Row<LineRow.RowFields>
    {
        private const string jOrder = nameof(jOrder);

        [ForeignKey(typeof(OrderRow)), LeftJoin(jOrder)]
        public int? OrderID { get => fields.OrderID[this]; set => fields.OrderID[this] = value; }

        [Origin(jOrder, nameof(OrderRow.CityName))]
        public string CityName { get => fields.CityName[this]; set => fields.CityName[this] = value; }

        [Origin(jOrder, nameof(OrderRow.CityCode))]
        public string CityCode { get => fields.CityCode[this]; set => fields.CityCode[this] = value; }

        [Origin(jOrder, nameof(OrderRow.Extra))]
        public string Extra { get => fields.Extra[this]; set => fields.Extra[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field OrderID;
            public StringField CityName;
            public StringField CityCode;
            public StringField Extra;
        }
    }

    private static string Select(RowFieldsBase fields, Field field)
    {
        return new SqlQuery().From(fields).Select(field).ToString().Replace("\r", "").Replace("\n", " ");
    }

    [Fact]
    public void Two_Fields_Can_Come_Through_The_Same_Nested_Join()
    {
        var fld = OrderRow.Fields;

        foreach (var (field, column) in new[] { (fld.CityName, "Name"), (fld.CityCode, "Code") })
        {
            var sql = Select(fld, field);
            Assert.Contains($"jCustomer_jCity.[{column}]", sql);
            Assert.Contains("LEFT JOIN [Customers] jCustomer ON", sql);
            Assert.Contains("jCustomer_jCity ON", sql);
        }

        Assert.Single(fld.Joins.Keys, x => x == "jCustomer_jCity");
    }

    [Fact]
    public void Fields_Can_Come_Through_Joins_Of_The_Third_Level()
    {
        var fld = LineRow.Fields;
        var sql = Select(fld, fld.CityCode);

        Assert.Contains("jOrder_jCustomer_jCity.[Code]", sql);
        Assert.Contains("jOrder_jCustomer ON", sql);
        Assert.Contains("jOrder_jCustomer_jCity ON", sql);
        Assert.Contains("jOrder_jCustomer_cx.[DetailID] = jOrder_jCustomer_cd.[ID]", Select(fld, fld.Extra));
    }

    [Fact]
    public void Field_Can_Come_Through_A_Join_On_The_Class_Of_The_Other_Row()
    {
        var fld = OrderRow.Fields;
        var sql = Select(fld, fld.Email);

        Assert.Contains("jCustomer_cd.[Email]", sql);
        Assert.Contains("CustomerDetails jCustomer_cd ON (jCustomer_cd.[ID] = jCustomer.[CustomerID])", sql.Replace("[CustomerDetails]", "CustomerDetails"));
        Assert.Contains(" jCustomer ON", sql);
    }

    [Fact]
    public void Join_On_The_Class_Gets_The_New_Alias_When_Its_Criteria_Does_Not_Have_It()
    {
        var fld = OrderRow.Fields;
        var sql = Select(fld, fld.Note);

        Assert.Contains("jCustomer_cn.[Note]", sql);
        Assert.Contains("jCustomer_cn ON ([NoteCustomerID] = jCustomer.[CustomerID])", sql);
    }

    [Fact]
    public void Join_On_The_Class_Can_Use_Another_One()
    {
        var fld = OrderRow.Fields;
        var sql = Select(fld, fld.Extra);

        Assert.Contains("jCustomer_cx ON (jCustomer_cx.[DetailID] = jCustomer_cd.[ID])", sql);
        Assert.Contains("jCustomer_cd ON", sql);
    }

    [Fact]
    public void Outer_Apply_Keeps_The_Aliases_Of_Its_Own_Query()
    {
        var fld = OrderRow.Fields;
        var sql = Select(fld, fld.Total);

        Assert.Contains("jCustomer_ca.[Total]", sql);
        Assert.Contains("SELECT ca.[Total] FROM Orders ca WHERE ca.[CustomerID] = jCustomer.[CustomerID]", sql);
        Assert.DoesNotContain("SELECT jCustomer_ca", sql);
    }

    [TableName("Stores")]
    [LeftJoin("p", "Partners", "p.[ID] = T0.[PartnerID] AND 1=1", ServerType.SqlServer, RowType = typeof(CityRow), TitlePrefix = "Sql")]
    [LeftJoin("p", "PartnersMy", "p.[ID] = T0.[PartnerID] AND 2=2", ServerType.MySql, RowType = typeof(CustomerRow), TitlePrefix = "My")]
    public class StoreRow : Row<StoreRow.RowFields>
    {
        private const string jCity = nameof(jCity);

        [Identity]
        public int? StoreID { get => fields.StoreID[this]; set => fields.StoreID[this] = value; }

        [Column("CityID"), ForeignKey(typeof(CityRow)), LeftJoin(jCity)]
        public int? CityID { get => fields.CityID[this]; set => fields.CityID[this] = value; }

        [Expression("P.[Code]")]
        public string PartnerCode { get => fields.PartnerCode[this]; set => fields.PartnerCode[this] = value; }

        [Expression("(JCITY.[Name] || jCity.[Code])")]
        public string CityText { get => fields.CityText[this]; set => fields.CityText[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field StoreID;
            public Int32Field CityID;
            public StringField PartnerCode;
            public StringField CityText;
        }
    }

    [TableName("Sales")]
    public class SaleRow : Row<SaleRow.RowFields>
    {
        private const string jStore = nameof(jStore);

        [ForeignKey(typeof(StoreRow)), LeftJoin(jStore)]
        public int? StoreID { get => fields.StoreID[this]; set => fields.StoreID[this] = value; }

        [Origin(jStore, nameof(StoreRow.PartnerCode))]
        public string PartnerCode { get => fields.PartnerCode[this]; set => fields.PartnerCode[this] = value; }

        [Origin(jStore, nameof(StoreRow.CityText))]
        public string CityText { get => fields.CityText[this]; set => fields.CityText[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field StoreID;
            public StringField PartnerCode;
            public StringField CityText;
        }
    }

    private static string SelectFor(ISqlDialect dialect, Func<SaleRow.RowFields, Field> getField)
    {
        var fields = new SaleRow.RowFields();
        fields.Initialize(annotations: null, dialect, userEntityOptions: null);
        return new SqlQuery().Dialect(dialect).From(fields).Select(getField(fields)).ToString();
    }

    [Fact]
    public void Join_On_The_Class_Is_The_One_For_The_Dialect()
    {
        var sqlServer = SelectFor(SqlServer2012Dialect.Instance, x => x.PartnerCode);
        var mySql = SelectFor(MySqlDialect.Instance, x => x.PartnerCode);

        Assert.Contains("1=1", sqlServer);
        Assert.DoesNotContain("2=2", sqlServer);
        Assert.Contains("2=2", mySql);
        Assert.DoesNotContain("1=1", mySql);
    }

    [Fact]
    public void Alias_In_Another_Case_Is_The_Same_Join()
    {
        var sql = SelectFor(SqlServer2012Dialect.Instance, x => x.CityText);

        Assert.Contains("(jStore_jCity.[Name] || jStore_jCity.[Code])", sql);
        Assert.Equal(1, sql.Split("LEFT JOIN").Count(x => x.Contains("jStore_jCity ON")));
    }
}
