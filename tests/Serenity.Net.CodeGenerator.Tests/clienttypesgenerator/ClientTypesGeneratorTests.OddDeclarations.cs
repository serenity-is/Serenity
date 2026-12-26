namespace Serenity.CodeGeneration;

public partial class ClientTypesGeneratorTests
{
    [Fact]
    public void Options_That_Can_Not_Be_Properties_Are_Skipped()
    {
        var text = Read(Generate(null, true, ("Modules/TestEditor.ts", /*lang=typescript*/ """
            import { Decorators, Widget } from "@serenity-is/corelib"

            @Decorators.registerEditor('MyProject.TestEditor')
            export class TestEditor extends Widget {
                constructor(props: { 'data-x'?: string, key?: string, id?: string, ID?: string, normal?: string }) {
                }
            }
            """)), "TestEditorAttribute.cs");

        Assert.Contains("public string Normal", text);
        Assert.DoesNotContain("data-x", text, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("public string Key", text);
        Assert.Equal(2, text.Split("public string ID").Length);
    }

    [Fact]
    public void Base_Class_Imported_With_Another_Name_Is_Found()
    {
        var text = Read(Generate(null, true, ("Modules/TestEditor.ts", /*lang=typescript*/ """
            import { LookupEditorBase as Base } from "@serenity-is/corelib"

            export class TestEditor extends Base {
                static [Symbol.typeInfo] = this.registerEditor("MyProject.TestEditor");
            }
            """)), "TestEditorAttribute.cs");

        Assert.Contains("TestEditorAttribute : LookupEditorBaseAttribute", text);
    }

    [Fact]
    public void Class_In_An_Export_List_Is_Included()
    {
        var files = Generate(null, true, ("Modules/TestEditor.ts", /*lang=typescript*/ """
            import { StringEditor } from "@serenity-is/corelib"

            class TestEditor extends StringEditor {
                static [Symbol.typeInfo] = this.registerEditor("MyProject.TestEditor");
            }

            class PrivateEditor extends StringEditor {
                static [Symbol.typeInfo] = this.registerEditor("MyProject.PrivateEditor");
            }

            export { TestEditor };
            """));

        Assert.Contains(files, x => x.Filename == "TestEditorAttribute.cs");
        Assert.DoesNotContain(files, x => x.Filename == "PrivateEditorAttribute.cs");
    }

    [Fact]
    public void Default_Export_Without_A_Name_Is_Skipped()
    {
        Assert.DoesNotContain(Generate(null, true, ("Modules/TestEditor.ts", /*lang=typescript*/ """
            import { StringEditor } from "@serenity-is/corelib"

            export default class extends StringEditor {
                static [Symbol.typeInfo] = this.registerEditor("MyProject.TestEditor");
            }
            """)), x => x.Filename.EndsWith("Attribute.cs", StringComparison.Ordinal));
    }
}
