using ServerTypingsTest.LazyEnums;

namespace Serenity.CodeGeneration
{
    public partial class ServerTypingsGeneratorTests
    {
        private static ServerTypingsGenerator CreateLazyEnumGenerator() =>
            CreateGenerator(typeof(LazyRule), typeof(GroupedLazyRule), typeof(NotLazyRule));

        [Fact]
        public void Lazy_Enum_Is_Generated_Even_If_No_Generated_Type_Uses_It()
        {
            var result = CreateLazyEnumGenerator().Run();

            var code = Assert.Single(result, x => x.Filename == "LazyEnums/LazyRule.ts").Text;
            Assert.Contains("registerEnum(LazyRule, 'ServerTypingsTest.LazyEnums.LazyRule', {", code);
            Assert.Contains("    enumKey: 'Test.LazyRule',", code);
            Assert.Contains("    lazyLoadInclude: true", code);

            var grouped = Assert.Single(result, x => x.Filename == "LazyEnums/GroupedLazyRule.ts").Text;
            Assert.Contains("    lazyLoadInclude: 'Settings'", grouped);

            // an enum that is not lazy loaded is still only generated when a generated type uses it
            Assert.DoesNotContain(result, x => x.Filename.Contains("NotLazyRule", StringComparison.Ordinal));
        }

        [Fact]
        public void Lazy_Enums_Are_Loaded_By_Their_Enum_Keys_In_The_Same_Run()
        {
            var result = CreateLazyEnumGenerator().Run();

            var loader = Assert.Single(result, x => x.Filename == "LazyTypeLoader.mts").Text;
            Assert.Contains("\"Test.LazyRule\": async () => (await import(\"./LazyEnums/LazyRule\")).LazyRule", loader);
            Assert.Contains("\"Test.GroupedRule\": async () => (await import(\"./LazyTypeGroup.Settings\")).lazyTypeGroupSettings[\"Test.GroupedRule\"]",
                loader);

            var group = Assert.Single(result, x => x.Filename == "LazyTypeGroup.Settings.ts").Text;
            Assert.Contains("import { GroupedLazyRule } from \"./LazyEnums/GroupedLazyRule\";", group);
            Assert.Contains("\"Test.GroupedRule\": GroupedLazyRule", group);
        }

        private static ExternalType ListedLazyEnum(string name, string module, string enumKey)
        {
            return new ExternalType
            {
                Name = name,
                Module = module,
                IsEnum = true,
                Attributes =
                [
                    new ExternalAttribute
                    {
                        Type = "registerEnum",
                        Arguments =
                        [
                            new() { Value = "ServerTypingsTest." + name },
                            new() { Name = "enumKey", Value = enumKey },
                            new() { Name = "lazyLoadInclude", Value = true }
                        ]
                    }
                ]
            };
        }

        [Fact]
        public void Lazy_Enums_Of_Generated_Files_Come_From_The_Run_And_Hand_Written_Ones_From_The_Lister()
        {
            var generator = CreateGenerator();
            generator.TypeFilter = _ => false;
            // listed in a file of the last run, but no longer generated as lazy loaded: its file is deleted
            generator.AddTSType(ListedLazyEnum("OldRule", "/Modules/ServerTypes/LazyEnums/OldRule", "Test.OldRule"));
            generator.AddTSType(ListedLazyEnum("HandRule", "/Modules/Rules/HandRule", "Test.HandRule"));

            var loader = Assert.Single(generator.Run(), x => x.Filename == "LazyTypeLoader.mts").Text;

            Assert.Contains("\"Test.HandRule\": async () => (await import(\"", loader);
            Assert.Contains("Rules/HandRule\")).HandRule", loader);
            Assert.DoesNotContain("OldRule", loader);
        }
    }
}

namespace ServerTypingsTest.LazyEnums
{
    [EnumKey("Test.LazyRule", LazyLoadInclude = true)]
    public enum LazyRule
    {
        Timesheet = 0,
        Everywhere = 1
    }

    [EnumKey("Test.GroupedRule", LazyLoadGroup = "Settings")]
    public enum GroupedLazyRule
    {
        First = 1
    }

    [EnumKey("Test.NotLazy")]
    public enum NotLazyRule
    {
        First = 1
    }
}
