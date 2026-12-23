using System.Data.Common;

namespace Serenity.Data;

/// <summary>
/// Tests of queries whose results must be read from a database.
/// </summary>
public class EntityQuery_Database_Tests : IDisposable
{
    public enum PersonKind
    {
        Normal = 1,
        Special = 2
    }

    [TableName("Countries")]
    public class CountryRow : Row<CountryRow.RowFields>, IIdRow
    {
        [Identity, IdProperty]
        public int? ID { get => fields.ID[this]; set => fields.ID[this] = value; }
        public string Name { get => fields.Name[this]; set => fields.Name[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field ID;
            public StringField Name;
        }
    }

    [TableName("People")]
    public class PersonRow : Row<PersonRow.RowFields>, IIdRow
    {
        private const string jBoss = nameof(jBoss);

        [Identity, IdProperty]
        public int? ID { get => fields.ID[this]; set => fields.ID[this] = value; }
        public string Name { get => fields.Name[this]; set => fields.Name[this] = value; }
        public PersonKind? Kind { get => fields.Kind[this]; set => fields.Kind[this] = value; }
        public decimal? Credit { get => fields.Credit[this]; set => fields.Credit[this] = value; }
        public int? CountryID { get => fields.CountryID[this]; set => fields.CountryID[this] = value; }

        [ForeignKey(typeof(PersonRow)), LeftJoin(jBoss)]
        public int? BossID { get => fields.BossID[this]; set => fields.BossID[this] = value; }

        [ForeignRow(nameof(BossID))]
        public PersonRow Boss { get => fields.Boss[this]; set => fields.Boss[this] = value; }

        [Origin(jBoss, nameof(CountryID)), ForeignKey(typeof(CountryRow))]
        public int? BossCountryID { get => fields.BossCountryID[this]; set => fields.BossCountryID[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public Int32Field ID;
            public StringField Name;
            public EnumField<PersonKind> Kind;
            public DecimalField Credit;
            public Int32Field CountryID;
            public Int32Field BossID;
            public RowField<PersonRow> Boss;
            public Int32Field BossCountryID;
        }
    }

    private sealed class PeopleDb : MemoryDbBase
    {
        public PeopleDb()
        {
            DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);
            byKey["Default"] = new MemoryDbInstance("EntityQueryTests_");
            this.CreateTable<CountryRow.RowFields>();
            this.CreateTable<PersonRow.RowFields>();
        }
    }

    private sealed record NumberItem(int? Id)
    {
        public string Name { get; set; }
    }

    private sealed class WideItem
    {
        public decimal? Id { get; set; }
        public double? Credit { get; set; }
    }

    private readonly PeopleDb db = new();
    private readonly IDbConnection connection;

    public EntityQuery_Database_Tests()
    {
        connection = db.NewByKey("Default");
        connection.Insert(new CountryRow { Name = "Spain" });
        connection.Insert(new CountryRow { Name = "Turkey" });
        connection.Insert(new PersonRow { Name = "Top", Kind = PersonKind.Special, Credit = 1.5m, CountryID = 2 });
        connection.Insert(new PersonRow { Name = "Mid", Kind = PersonKind.Normal, Credit = 2m, CountryID = 1, BossID = 1 });
        connection.Insert(new PersonRow { Name = "Low", BossID = 2 });
    }

    public void Dispose()
    {
        connection.Dispose();
        db.Dispose();
        GC.SuppressFinalize(this);
    }

    private static SqlQuery People() => new SqlQuery().From(PersonRow.Fields).OrderBy(PersonRow.Fields.ID);

    [Fact]
    public void Projection_Reads_Enum_Members()
    {
        Assert.Equal([PersonKind.Special, PersonKind.Normal, null],
            People().ListProjected(connection, (PersonRow r) => new { r.Kind }).Select(x => x.Kind));

        Assert.Equal([PersonKind.Special, PersonKind.Normal, default],
            People().ListProjected(connection, (PersonRow r) => new { Kind = (PersonKind)r.Kind }).Select(x => x.Kind));
    }

    [Fact]
    public void Projection_Converts_Numbers_To_The_Type_Of_The_Member()
    {
        Assert.Equal([1L, 2L, 3L],
            People().ListProjected(connection, (PersonRow r) => new { Id = (long?)r.ID }).Select(x => x.Id.Value));

        var list = People().ListProjected(connection, (PersonRow r) => new WideItem { Id = r.ID, Credit = (double?)r.Credit });
        Assert.Equal([1m, 2m, 3m], list.Select(x => x.Id.Value));
        Assert.Equal([1.5, 2, null], list.Select(x => x.Credit));
    }

    [Fact]
    public void Projection_Converts_Sql_Expressions()
    {
        var item = Assert.Single(new SqlQuery().From(PersonRow.Fields).ListProjected(connection, (PersonRow r) => new
        {
            Count = Sql.Expr<int>("COUNT(*)"),
            Any = Sql.Expr<bool>("CASE WHEN COUNT(*) > 0 THEN 1 ELSE 0 END"),
            Total = Sql.Expr<decimal?>("SUM(T0.Credit * 1.0)"),
            Text = Sql.Expr<string>("COUNT(*)"),
            Kind = Sql.Expr<PersonKind?>("MAX(T0.Kind)"),
            Day = Sql.Expr<DateOnly?>("'2024-03-04'"),
            Time = Sql.Expr<TimeSpan?>("'10:20:30'")
        }));

        Assert.Equal(3, item.Count);
        Assert.True(item.Any);
        Assert.Equal(3.5m, item.Total);
        Assert.Equal("3", item.Text);
        Assert.Equal(PersonKind.Special, item.Kind);
        Assert.Equal(new DateOnly(2024, 3, 4), item.Day);
        Assert.Equal(new TimeSpan(10, 20, 30), item.Time);
    }

    [Fact]
    public void Projection_Does_Not_Drop_A_Fraction()
    {
        Assert.Throws<InvalidCastException>(() => new SqlQuery().From(PersonRow.Fields)
            .ListProjected(connection, (PersonRow r) => new { Value = Sql.Expr<int>("1.5") }));
    }

    [Fact]
    public void Projection_Can_Have_Constructor_Arguments_And_An_Initializer()
    {
        var list = People().ListProjected(connection, (PersonRow r) => new NumberItem(r.ID) { Name = r.Name });

        Assert.Equal([new NumberItem(1) { Name = "Top" }, new(2) { Name = "Mid" }, new(3) { Name = "Low" }], list);
    }

    private static string[] ListBosses(IDbConnection connection, SqlQuery query, PersonRow row)
    {
        return [.. query.List(connection, row).Select(x => x.Name + ":" + x.Boss?.Name)];
    }

    [Fact]
    public void IntoForeignRow_Uses_The_Alias_Of_The_Row()
    {
        var row = new PersonRow();
        var query = new SqlQuery().From(row, "P", out var p).Select(p.Name).OrderBy(p.ID)
            .IntoForeignRow<PersonRow.RowFields>(p.Boss, (boss, q) => q.Select(boss.Name, "BossName"));
        Assert.Equal(["Top:", "Mid:Top", "Low:Mid"], ListBosses(connection, query, row));

        // the fields without an alias are the ones of the only source with that row
        row = new PersonRow();
        query = new SqlQuery().From(row, "P", out p).Select(p.Name).OrderBy(p.ID)
            .IntoForeignRow<PersonRow.RowFields>(PersonRow.Fields.Boss, (boss, q) => q.Select(boss.Name, "BossName"));
        Assert.Equal(["Top:", "Mid:Top", "Low:Mid"], ListBosses(connection, query, row));
    }

    [Fact]
    public void IntoForeignRow_Does_Not_Use_The_Key_Of_Another_Source()
    {
        var row = new PersonRow();
        var query = new SqlQuery().From(PersonRow.Fields).From(row, out var p)
            .Select(p.Name).Where("T0.ID = 3").OrderBy(p.ID)
            .IntoForeignRow<PersonRow.RowFields>(p.Boss, (boss, q) => q.Select(boss.Name, "BossName"));

        Assert.Equal(["Top:", "Mid:Top", "Low:Mid"], ListBosses(connection, query, row));

        // T0 is a table of another type here
        row = new PersonRow();
        query = new SqlQuery().From(CountryRow.Fields).From(row, out p)
            .Select(p.Name).Where("T0.ID = 1").OrderBy(p.ID)
            .IntoForeignRow<PersonRow.RowFields>(row.GetFields().Boss, (boss, q) => q.Select(boss.Name, "BossName"));
        Assert.Equal(["Top:", "Mid:Top", "Low:Mid"], ListBosses(connection, query, row));
    }

    [Fact]
    public void IntoForeignRow_Can_Be_Nested()
    {
        var row = new PersonRow();
        var query = new SqlQuery().From(row, out var fld).Select(fld.Name).OrderBy(fld.ID)
            .IntoForeignRow<PersonRow.RowFields>(fld.Boss, (boss, q) => q
                .Select(boss.Name, "BossName")
                .IntoForeignRow<PersonRow.RowFields>(boss.Boss, (top, q2) => q2.Select(top.Name, "TopName")));

        Assert.Equal([null, null, "Top"], query.List(connection, row).Select(x => x.Boss?.Boss?.Name));
    }

    [Fact]
    public void SelectTableFields_Uses_The_Source_Of_The_Row_When_T0_Is_Another_Table()
    {
        var row = new PersonRow();
        var query = new SqlQuery().From(CountryRow.Fields).From(row).SelectTableFields().Where("T0.ID = 1");

        Assert.Equal(["Low", "Mid", "Top"], query.List(connection, row).Select(x => x.Name).Order());
    }

    [Fact]
    public void Joins_By_A_Joined_Key_Add_The_Join_Of_The_Key()
    {
        var people = People();
        var query = people.LeftJoinVia(CountryRow.Fields, PersonRow.Fields.BossCountryID, out var c)
            .Select(c.Name);
        Assert.Equal([null, "Turkey", "Spain"], connection.Query<string>(query));

        people = People();
        query = people.LeftJoin(CountryRow.Fields, x => x.ID == PersonRow.Fields.BossCountryID, out c)
            .Select(c.Name);
        Assert.Equal([null, "Turkey", "Spain"], connection.Query<string>(query));
    }

    [Fact]
    public void Join_Can_Have_The_Alias_Of_A_Declared_Join()
    {
        var sql = People().LeftJoin(PersonRow.Fields.As("jBoss"),
            x => x.ID == PersonRow.Fields.BossID, out var boss).Select(boss.Name).ToString();

        Assert.Equal(1, sql.Split("LEFT JOIN").Length - 1);
    }

    [Fact]
    public void Table_Fields_Of_A_Joined_Row_Are_The_Ones_Of_Its_Table()
    {
        var country = CountryRow.Fields.As("c");
        var target = new CountryRow();
        var query = new SqlQuery().Dialect(connection.GetDialect()).From(PersonRow.Fields)
            .LeftJoin(country, country.ID == new Criteria(PersonRow.Fields.CountryID))
            .Into(target).SelectTableFields()
            .Where(PersonRow.Fields.ID == 2);

        Assert.Contains("c.", query.ToString());
        Assert.True(query.GetFirst(connection));
        Assert.Equal(1, target.ID);
        Assert.Equal(connection.ById<CountryRow>(1).Name, target.Name);
    }
}
