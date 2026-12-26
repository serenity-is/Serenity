using static Serenity.CodeGenerator.CustomerEntityInputs;
using FieldInfo = Serenity.Data.Schema.FieldInfo;

namespace Serenity.CodeGenerator;

public partial class EntityModelFactoryTests
{
    private static EntityModel CreateModel(string table, params FieldInfo[] fields)
    {
        return CreateModel(table, null, fields);
    }

    private static EntityModel CreateModel(string table, Action<CustomerEntityInputs>? setup, params FieldInfo[] fields)
    {
        var inputs = new CustomerEntityInputs
        {
            Identifier = table,
            Table = table
        };

        var schema = (CustomerDataSchema)inputs.DataSchema;
        foreach (var field in fields)
        {
            AddField(schema, table, field);

            if (field.PKTable != null)
                schema.ForeignKeys.Add((TestSchema, table, new()
                {
                    FKName = "FK_" + field.FieldName,
                    FKColumn = field.FieldName,
                    PKSchema = field.PKSchema,
                    PKTable = field.PKTable,
                    PKColumn = field.PKColumn
                }));
        }

        setup?.Invoke(inputs);
        return new EntityModelFactory().Create(inputs);
    }

    [Fact]
    public void Text_Key_Has_A_Single_EditLink_And_Is_In_The_Form()
    {
        var model = CreateModel("Currency",
            F("Code", "nvarchar", pk: true, nullable: false, size: 3),
            F("Rate", "decimal"));

        var code = Assert.Single(model.Fields, x => x.PropertyName == "Code");
        Assert.Equal("Code", model.IdField);
        Assert.Equal("Code", model.NameField);
        Assert.Single(code.ColAttributeList, x => x.TypeName == "Serenity.ComponentModel.EditLink");
        Assert.False(code.OmitInForm);
    }

    [Theory]
    [InlineData("int", true, true)]
    [InlineData("int", false, false)]
    [InlineData("uniqueidentifier", false, true)]
    public void Key_Is_Only_Left_Out_Of_The_Form_When_The_User_Does_Not_Enter_It(string dataType, bool identity, bool omit)
    {
        var model = CreateModel("Stock",
            F("StockId", dataType, pk: true, identity: identity, nullable: false),
            F("Title", "nvarchar", size: 50));

        Assert.Equal(omit, Assert.Single(model.Fields, x => x.PropertyName == "StockId").OmitInForm);
    }

    [Fact]
    public void Column_Names_That_Are_Not_Identifiers_Get_Valid_Property_Names()
    {
        var model = CreateModel("Odd",
            F("OddId", "int", pk: true, identity: true, nullable: false),
            F("2ndName", "nvarchar", size: 50),
            F("#", "int"),
            F("%", "int"));

        Assert.Equal("_2ndName", Assert.Single(model.Fields, x => x.Name == "2ndName").PropertyName);
        Assert.Equal("Field", Assert.Single(model.Fields, x => x.Name == "#").PropertyName);
        Assert.Equal("Field1", Assert.Single(model.Fields, x => x.Name == "%").PropertyName);
    }

    [Fact]
    public void Foreign_Keys_With_The_Same_Join_Name_Get_Different_Joins()
    {
        var model = CreateModel("Trip",
            F("TripId", "int", pk: true, identity: true, nullable: false),
            F("CityId", "int", pkSchema: TestSchema, pkTable: City, pkColumn: CityId),
            F("City_ID", "int", pkSchema: TestSchema, pkTable: City, pkColumn: CityId));

        Assert.Equal(["City", "City1"], model.Joins.Select(x => x.Name));
        Assert.Contains(model.Joins[1].Fields, x => x.Expression.StartsWith("jCity1.", StringComparison.Ordinal));
    }

    [Fact]
    public void Secrets_Of_A_Joined_Table_Are_Left_Out_Unless_Included()
    {
        string[] names(Action<GeneratorConfig>? configure = null) => [.. CreateModel("Login", inputs =>
        {
            configure?.Invoke(inputs.Config);
            var schema = (CustomerDataSchema)inputs.DataSchema;
            AddField(schema, "Account", F("Acc_Id", "int", pk: true, identity: true, nullable: false));
            foreach (var name in new[] { "Acc_Name", "Acc_Salary", "Acc_HashedPassword", "Acc_PasswordHashV2",
                "Acc_SecretKey", "Acc_ApiToken", "Acc_Notes" })
                AddField(schema, "Account", F(name, "nvarchar", size: 50));
        },
            F("LoginId", "int", pk: true, identity: true, nullable: false),
            F("AccountId", "int", pkSchema: TestSchema, pkTable: "Account", pkColumn: "Acc_Id")).Joins[0].Fields.Select(x => x.Name)];

        Assert.Equal(["Acc_Name", "Acc_Salary", "Acc_Notes"], names());
        Assert.Equal(["Acc_Name", "Acc_Notes"], names(x => x.RemoveForeignFields = ["Salary"]));
        Assert.Contains("Acc_SecretKey", names(x => x.IncludeForeignFields = ["Acc_SecretKey"]));
    }

    [Fact]
    public void Brackets_In_The_Names_Of_Joined_Columns_Are_Escaped()
    {
        var model = CreateModel("Trip", inputs =>
        {
            var schema = (CustomerDataSchema)inputs.DataSchema;
            AddField(schema, "Place", F("PlaceId", "int", pk: true, identity: true, nullable: false));
            AddField(schema, "Place", F("a]b", "nvarchar", size: 50));
        },
            F("TripId", "int", pk: true, identity: true, nullable: false),
            F("PlaceId", "int", pkSchema: TestSchema, pkTable: "Place", pkColumn: "PlaceId"));

        Assert.Equal("jPlace.[a]]b]", Assert.Single(model.Joins[0].Fields).Expression);
    }

    [Fact]
    public void Joined_Fields_Use_The_Row_Of_The_Schema_Of_The_Foreign_Key()
    {
        static TestRowMetadata row(string module)
        {
            var row = new TestRowMetadata { Namespace = "App." + module, ClassName = "PlaceRow", Module = module, IdProperty = "PlaceId" };
            row.Props.Add(new() { PropertyName = "PlaceId", ColumnName = "PlaceId" });
            row.Props.Add(new() { PropertyName = "Title", ColumnName = "Title" });
            return row;
        }

        var app = new TestApplicationMetadata();
        app.Rows["Place"] = row("Wrong");
        app.Rows["[test].[Place]"] = row("Right");

        var model = CreateModel("Trip", inputs =>
        {
            inputs.Application = app;
            var schema = (CustomerDataSchema)inputs.DataSchema;
            AddField(schema, "Place", F("PlaceId", "int", pk: true, identity: true, nullable: false));
            AddField(schema, "Place", F("Title", "nvarchar", size: 50));
        },
            F("TripId", "int", pk: true, identity: true, nullable: false),
            F("PlaceId", "int", pkSchema: TestSchema, pkTable: "Place", pkColumn: "PlaceId"));

        var code = string.Join("\n", model.Fields.Concat(model.Joins[0].Fields).SelectMany(x => x.AttributeList)
            .SelectMany(x => x.Arguments).Select(x => x is TypeOfRef type ? type.TypeName : x is NameOfRef name ? name.TypeName : ""));
        Assert.Contains("App.Right.PlaceRow", code, StringComparison.Ordinal);
        Assert.DoesNotContain("App.Wrong", code, StringComparison.Ordinal);
    }

    [Fact]
    public void Namespace_Without_A_Module_Has_No_Dot_At_The_End()
    {
        var model = CreateModel("Stock", x => x.Module = null!,
            F("StockId", "int", pk: true, identity: true, nullable: false));

        Assert.Equal(TestNamespace, model.RootNamespaceDotModule);
        Assert.Equal(TestNamespace + ".", model.RootNamespaceDotModuleDot);
        model.Module = "Sales";
        Assert.Equal(TestNamespace + ".Sales", model.RootNamespaceDotModule);
    }
}
