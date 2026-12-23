namespace Serenity.Data;

public class GuidFieldTextColumnTests
{
    [TableName("Docs")]
    public class DocRow : Row<DocRow.RowFields>, IIdRow
    {
        public DocRow()
        {
        }

        public DocRow(RowFields fields)
            : base(fields)
        {
        }

        [IdProperty, Size(36)]
        public Guid? TextId { get => fields.TextId[this]; set => fields.TextId[this] = value; }

        public Guid? Other { get => fields.Other[this]; set => fields.Other[this] = value; }

        public class RowFields : RowFieldsBase
        {
            public GuidField TextId = null!;
            public GuidField Other = null!;
        }
    }

    private static DocRow CreateRow(ISqlDialect dialect)
    {
        var fields = new DocRow.RowFields();
        fields.Initialize(annotations: null, dialect, userEntityOptions: null);
        return new DocRow(fields);
    }

    [Fact]
    public void Text_Is_Only_Sent_To_Oracle_For_A_Column_With_The_Size_Of_It()
    {
        var guid = Guid.NewGuid();
        foreach (var dialect in new ISqlDialect[] { Oracle12cDialect.Instance, SqlServer2012Dialect.Instance, FirebirdDialect.Instance })
        {
            var row = CreateRow(dialect);
            row.TextId = guid;
            row.Other = guid;
            object expected = dialect is Oracle12cDialect ? guid.ToString() : guid;

            Assert.Equal(expected, ((DocRow.RowFields)((IRow)row).Fields).TextId.AsSqlValue(row));
            Assert.Equal(guid, ((DocRow.RowFields)((IRow)row).Fields).Other.AsSqlValue(row));
            Assert.Equal(guid, ((DocRow.RowFields)((IRow)row).Fields).TextId.AsObject(row));

            var criteria = new CriteriaFieldExpressionReplacer(row, new MockPermissions(), dialect: dialect)
                .Process(new Criteria("TextId") == new ValueCriteria(guid.ToString("N")));
            Assert.Equal(expected, ((ValueCriteria)((BinaryCriteria)criteria).RightOperand).Value);
        }
    }

    [Fact]
    public void Text_In_Oracle_Needs_The_Size()
    {
        var guid = Guid.NewGuid();
        var row = CreateRow(Oracle12cDialect.Instance);
        using var reader = new MockDbDataReader([new { Value = guid.ToString() }]);
        reader.Read();

        ((DocRow.RowFields)((IRow)row).Fields).TextId.GetFromReader(reader, 0, row);
        Assert.Equal(guid, row.TextId);

        var exception = Assert.Throws<InvalidOperationException>(() => ((DocRow.RowFields)((IRow)row).Fields).Other.GetFromReader(reader, 0, row));
        Assert.Contains("[Size(36)]", exception.Message);
    }
}
