using ServerTypingsTest.OddTypes;

namespace Serenity.CodeGeneration
{
    public partial class ServerTypingsGeneratorTests
    {
        private static string GenerateOdd(string filename, params Type[] types)
        {
            return Assert.Single(CreateGenerator(types).Run(), x => x.Filename == "OddTypes/" + filename).Text;
        }

        [Fact]
        public void Columns_With_Two_Enums_Reference_Both()
        {
            var code = GenerateOdd("TwoEnumColumns.ts", typeof(TwoEnumColumns));
            Assert.Contains("[OddEnumA, OddEnumB]; // referenced types", code);
            Assert.Contains("import { OddEnumB } from \"./OddEnumB\";", code);
        }

        [Fact]
        public void Generic_Types_Are_Written_To_The_Files_That_Others_Import()
        {
            var files = CreateGenerator(typeof(UsesOddTypes)).Run();
            var code = Assert.Single(files, x => x.Filename == "OddTypes/UsesOddTypes.ts").Text;

            Assert.Contains("Generic?: OddPaged<number>;", code);
            Assert.Contains("Plain?: OddPaged_;", code);
            Assert.Contains("Two?: OddPaged_2<string, number>;", code);
            Assert.Contains("import { OddPaged } from \"./OddPaged\";", code);
            Assert.Contains("export interface OddPaged<T>", Assert.Single(files, x => x.Filename == "OddTypes/OddPaged.ts").Text);
            Assert.Contains("export interface OddPaged_ {", Assert.Single(files, x => x.Filename == "OddTypes/OddPaged_.ts").Text);
            Assert.Contains("export interface OddPaged_2<T, K>", Assert.Single(files, x => x.Filename == "OddTypes/OddPaged_2.ts").Text);
        }

        [Fact]
        public void Members_Of_A_Generic_Base_Class_Have_The_Type_Arguments()
        {
            var code = GenerateOdd("OddDerived.ts", typeof(OddDerived));
            Assert.Contains("Value?: number;", code);
            Assert.Contains("Values?: number[];", code);
            Assert.Contains("ByKey?: { [key: string]: number[] };", code);
        }

        [Fact]
        public void Nested_Types_With_The_Same_Name_Get_Their_Own_Files()
        {
            var files = CreateGenerator(typeof(UsesOddTypes)).Run();
            var code = Assert.Single(files, x => x.Filename == "OddTypes/UsesOddTypes.ts").Text;

            Assert.Contains("First?: Item;", code);
            Assert.Contains("Second?: OddOuterB_Item;", code);
            Assert.Contains("A?: number;", Assert.Single(files, x => x.Filename == "OddTypes/Item.ts").Text);
            Assert.Contains("B?: number;", Assert.Single(files, x => x.Filename == "OddTypes/OddOuterB_Item.ts").Text);
        }

        [Fact]
        public void Rows_With_The_Same_Name_Have_One_Name_For_The_Interface_And_The_Class()
        {
            var files = CreateGenerator(typeof(UsesSameRows)).Run().ToList();
            var code = Assert.Single(files, x => x.Filename == "OddTypes/OddOuterB_SameRow.ts").Text;

            Assert.Contains("export interface OddOuterB_SameRow {", code);
            Assert.Contains("export abstract class OddOuterB_SameRow {", code);
            Assert.Contains("fieldsProxy<OddOuterB_SameRow>()", code);
        }

        [Fact]
        public void A_Type_With_The_Name_Of_A_Service_Gets_Another_File()
        {
            var files = CreateGenerator(typeof(OddService), typeof(OddEndpoint)).Run().ToList();
            Assert.Contains("export namespace OddService", Assert.Single(files, x => x.Filename == "OddTypes/OddService.ts").Text);
            Assert.Contains("export interface OddService_ {", Assert.Single(files, x => x.Filename == "OddTypes/OddService_.ts").Text);
        }

        [Fact]
        public void Collections_And_System_Types_Are_Mapped()
        {
            var code = GenerateOdd("OddMembers.ts", typeof(OddMembers));
            Assert.Contains("Jagged?: string[][];", code);
            Assert.Contains("Nullables?: number[];", code);
            Assert.Contains("Lists?: number[][];", code);
            Assert.Contains("Collection?: string[];", code);
            Assert.Contains("ReadOnlyList?: string[];", code);
            Assert.Contains("ReadOnlyDictionary?: { [key: string]: number };", code);
            Assert.Contains("ByEnum?: { [key: string]: number };", code);
            Assert.Contains("Letter?: string;", code);
            Assert.Contains("Time?: string;", code);
            Assert.Contains("Address?: string;", code);
        }

        [Fact]
        public void Names_From_Json_Attributes_Are_Valid()
        {
            var code = GenerateOdd("OddMembers.ts", typeof(OddMembers));
            Assert.Contains("'my-name'?: string;", code);
            Assert.Contains("fromArgument?: string;", code);
        }

        [Fact]
        public void Enum_Keys_With_Quotes_And_Large_Values_Are_Written()
        {
            var code = GenerateOdd("OddBigEnum.ts", typeof(OddBigEnum));
            Assert.Contains("All = 18446744073709551615", code);
            Assert.Contains(@"'It\'s'", code);
        }

        [Fact]
        public void Service_With_A_Short_Name_Or_Without_The_Controller_Suffix()
        {
            Assert.Contains("baseUrl = 'OddTypes/X'", GenerateOdd("XService.ts", typeof(XEndpoint)));
            Assert.Contains("baseUrl = 'OddTypes/OddEndpoint'", GenerateOdd("OddService.ts", typeof(OddEndpoint)));
        }

        [Fact]
        public void Wrapped_Service_Responses_Are_Unwrapped()
        {
            var code = GenerateOdd("OddService.ts", typeof(OddEndpoint));
            Assert.Contains("function FromValueTask(request: ServiceRequest, onSuccess?: (response: ServiceResponse)", code);
            Assert.Contains("function FromActionResult(request: ServiceRequest, onSuccess?: (response: ServiceResponse)", code);
        }

        [Fact]
        public void Nested_Permission_Keys_Can_Be_Ignored_And_Reserved_Words_Are_Renamed()
        {
            var code = GenerateOdd("OddKeys.ts", typeof(OddKeys));
            Assert.Contains("export namespace Shown", code);
            Assert.Contains("export const delete_ = \"Odd:Delete\";", code);
            Assert.DoesNotContain("Hidden", code);
        }
    }
}

namespace ServerTypingsTest.OddTypes
{
    public enum OddEnumA { One = 1 }

    public enum OddEnumB { Two = 2 }

    [ColumnsScript("Odd.TwoEnum")]
    public class TwoEnumColumns
    {
        public OddEnumA A { get; set; }
        public OddEnumB B { get; set; }
    }

    public class OddPaged<T>
    {
        public T Value { get; set; }
        public List<T> Values { get; set; }
        public Dictionary<string, T[]> ByKey { get; set; }
    }

    public class OddPaged { public int Total { get; set; } }

    public class OddPaged<T, K>
    {
        public T First { get; set; }
        public K Second { get; set; }
    }

    [ScriptInclude]
    public class OddDerived : OddPaged<int> { }

    public class OddOuterA
    {
        public class Item { public int A { get; set; } }

        public class SameRow : Row<SameRow.RowFields>
        {
            public int? A { get => fields.A[this]; set => fields.A[this] = value; }
            public class RowFields : RowFieldsBase { public Int32Field A; }
        }
    }

    public class OddOuterB
    {
        public class Item { public int B { get; set; } }

        public class SameRow : Row<SameRow.RowFields>
        {
            public int? B { get => fields.B[this]; set => fields.B[this] = value; }
            public class RowFields : RowFieldsBase { public Int32Field B; }
        }
    }

    [ScriptInclude]
    public class UsesSameRows
    {
        public OddOuterA.SameRow First { get; set; }
        public OddOuterB.SameRow Second { get; set; }
    }

    [ScriptInclude]
    public class OddService { public int Own { get; set; } }

    [ScriptInclude]
    public class UsesOddTypes
    {
        public OddPaged<int> Generic { get; set; }
        public OddPaged Plain { get; set; }
        public OddPaged<string, int> Two { get; set; }
        public OddOuterA.Item First { get; set; }
        public OddOuterB.Item Second { get; set; }
    }

    [ScriptInclude]
    public class OddMembers
    {
        public string[][] Jagged { get; set; }
        public int?[] Nullables { get; set; }
        public List<int>[] Lists { get; set; }
        public ICollection<string> Collection { get; set; }
        public IReadOnlyList<string> ReadOnlyList { get; set; }
        public IReadOnlyDictionary<string, int> ReadOnlyDictionary { get; set; }
        public Dictionary<OddEnumA, int> ByEnum { get; set; }
        public char Letter { get; set; }
        public TimeOnly Time { get; set; }
        public Uri Address { get; set; }
        [System.Text.Json.Serialization.JsonPropertyName("my-name")]
        public string Quoted { get; set; }
        [Newtonsoft.Json.JsonProperty(PropertyName = "fromArgument")]
        public string Renamed { get; set; }
    }

    [ScriptInclude, EnumKey("It's")]
    public enum OddBigEnum : ulong { None = 0, All = ulong.MaxValue }

    [Microsoft.AspNetCore.Mvc.Route("Services/OddTypes/X/[action]")]
    public class XEndpoint : ServiceEndpoint
    {
        public ServiceResponse Run(ServiceRequest request) => new();
    }

    [Microsoft.AspNetCore.Mvc.Route("Services/OddTypes/[controller]/[action]")]
    public class OddEndpoint : ServiceEndpoint
    {
        public ValueTask<ServiceResponse> FromValueTask(ServiceRequest request) => new(new ServiceResponse());
        public Microsoft.AspNetCore.Mvc.ActionResult<ServiceResponse> FromActionResult(ServiceRequest request) => new ServiceResponse();
    }

    [NestedPermissionKeys]
    public class OddKeys
    {
        public class Shown { public const string delete = "Odd:Delete"; }

        [TransformIgnore]
        public class Hidden { public const string Secret = "Odd:Secret"; }
    }
}
