namespace Serenity.CodeGeneration;

public partial class ClientTypesGeneratorTests
{
    const string MarkedEditor = /*lang=typescript*/ """
        import { Widget, LazyLoadInclude } from "@serenity-is/corelib";
        export class MarkedEditor extends Widget<any> implements LazyLoadInclude {
            static [Symbol.typeInfo] = this.registerEditor("MyProject.MarkedEditor");
        }
        export class PlainEditor extends Widget<any> {
            static [Symbol.typeInfo] = this.registerEditor("MyProject.PlainEditor");
        }
        export class DerivedEditor extends MarkedEditor {
            static [Symbol.typeInfo] = this.registerEditor("MyProject.DerivedEditor");
        }
        export class AnotherEditor extends Widget<any> implements LazyLoadInclude {
            static [Symbol.typeInfo] = this.registerEditor("MyProject.AnotherEditor");
        }
        """;

    [Fact]
    public void Declares_Only_The_Types_Directly_Implementing_The_Marker()
    {
        var code = Read(Generate(null, true, ("Modules/MarkedEditor.ts", MarkedEditor)), "LazyLoadTypes.cs");

        Assert.Contains("[assembly: global::Serenity.Web.LazyLoadTypes(\"~/esm/Modules/ServerTypes/LazyTypeLoader.js\", " +
            "\"MyProject.AnotherEditor\", \"MyProject.MarkedEditor\")]", code);
        Assert.DoesNotContain("PlainEditor", code);
        Assert.DoesNotContain("DerivedEditor", code);
    }

    [Fact]
    public void Declares_The_Types_Of_A_Lazy_Group()
    {
        var code = Read(Generate(null, true, ("Modules/GroupedEditor.ts", /*lang=typescript*/ """
            import { Widget, LazyLoadInclude } from "@serenity-is/corelib";
            export class GroupedEditor extends Widget<any> implements LazyLoadInclude<"Viewer"> {
                static [Symbol.typeInfo] = this.registerEditor("MyProject.GroupedEditor");
            }
            """)), "LazyLoadTypes.cs");

        Assert.Contains("\"MyProject.GroupedEditor\"", code);
    }

    const string LazyEnums = /*lang=typescript*/ """
        import { registerEnum } from "@serenity-is/corelib";
        export enum LazyRule {
            Timesheet = 0,
            Everywhere = 1
        }
        registerEnum(LazyRule, 'MyProject.Rules.LazyRule', {
            enumKey: 'Rules.Lazy',
            lazyLoadInclude: true
        });
        export enum GroupedRule {
            A = 1
        }
        registerEnum(GroupedRule, 'MyProject.Rules.GroupedRule', {
            lazyLoadInclude: 'Settings'
        });
        export enum PlainRule {
            A = 1
        }
        registerEnum(PlainRule, 'MyProject.Rules.PlainRule', 'Rules.Plain');
        export enum NotLazyRule {
            A = 1
        }
        registerEnum(NotLazyRule, 'MyProject.Rules.NotLazyRule', {
            enumFlags: true,
            lazyLoadInclude: false
        });
        """;

    [Fact]
    public void Declares_The_Enums_Registered_With_LazyLoadInclude_By_Their_Enum_Keys()
    {
        var code = Read(Generate(null, true, ("Modules/LazyEnums.ts", LazyEnums)), "LazyLoadTypes.cs");

        // an enum without an enumKey option has its full name as its key
        Assert.Contains("[assembly: global::Serenity.Web.LazyLoadTypes(\"~/esm/Modules/ServerTypes/LazyTypeLoader.js\", " +
            "\"MyProject.Rules.GroupedRule\", \"Rules.Lazy\")]", code);
        Assert.DoesNotContain("Plain", code);
        Assert.DoesNotContain("NotLazy", code);
    }

    [Fact]
    public void Does_Not_Generate_LazyLoadTypes_Without_A_Marked_Type()
    {
        var files = Generate(null, true, ("Modules/PlainEditor.ts", /*lang=typescript*/ """
            import { Widget } from "@serenity-is/corelib";
            export class PlainEditor extends Widget<any> {
                static [Symbol.typeInfo] = this.registerEditor("MyProject.PlainEditor");
            }
            """));

        Assert.DoesNotContain(files, x => x.Filename == "LazyLoadTypes.cs");
    }
}
