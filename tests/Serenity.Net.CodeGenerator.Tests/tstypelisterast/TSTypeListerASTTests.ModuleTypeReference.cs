namespace Serenity.CodeGenerator;

public partial class TSTypeListerASTTests
{
    [Fact]
    public void Resolves_Imported_Type_From_Serenity_Module()
    {
        var fileSystem = new MockFileSystem();
        fileSystem.CreateDirectory(root);
        string myDialog = root + "Modules/Test/MyDialog.ts";
        fileSystem.CreateDirectory(fileSystem.GetDirectoryName(myDialog));
        fileSystem.WriteAllText(myDialog, /*lang=typescript*/ """
            import { EntityDialog } from '@serenity-is/corelib';

            export class MyDialog extends EntityDialog {
            }
            """);
        string corelibPackage = root + "node_modules/@serenity-is/corelib/package.json";
        string serenityIndexTS = root + "node_modules/@serenity-is/corelib/src/serenity/index.ts";
        fileSystem.CreateDirectory(fileSystem.GetDirectoryName(serenityIndexTS));

        fileSystem.WriteAllText(corelibPackage, /*lang=json*/ """
            {
                "types": "src/index.ts",
                "typesVersions": {
                    "*": {
                        "serenity": [ "src/serenity/index.ts" ]
                    }
                }
            }
            """);

        fileSystem.WriteAllText(serenityIndexTS, /*lang=typescript*/ """
            export class Dummy {
            }
            """);

        var tl = new TSTypeListerAST(fileSystem, tsConfigDir: root, tsConfig: new TSConfig
        {
        });
        tl.AddInputFile(myDialog);

        var types = tl.ExtractTypes();

        var myDialogType = Assert.Single(types, x => x.FullName == "/Modules/Test/MyDialog:MyDialog");
        Assert.Equal("@serenity-is/corelib:EntityDialog", myDialogType.BaseType);
    }
    [Theory]
    [InlineData("@/Shared/MyBase", "/Modules/Shared/MyBase:MyBase")]
    [InlineData("../Shared/MyBase", "/Modules/Shared/MyBase:MyBase")]
    [InlineData("@/Shared/Missing", "@/Shared/Missing:MyBase")]
    [InlineData("outside", "outside:MyBase")]
    public void Resolves_Base_Type_Imported_With_Path(string module, string expected)
    {
        var fileSystem = new MockFileSystem();
        var projectDir = root + "app/";
        void write(string path, string content)
        {
            fileSystem.CreateDirectory(fileSystem.GetDirectoryName(path));
            fileSystem.WriteAllText(path, content);
        }

        var derived = projectDir + "Modules/Test/Derived.ts";
        write(derived, $$"""
            import { MyBase } from '{{module}}';

            export class Derived extends MyBase {
            }
            """);
        write(projectDir + "Modules/Shared/MyBase.ts", "export class MyBase { }");
        write(root + "lib/outside.ts", "export class MyBase { }");

        var tl = new TSTypeListerAST(fileSystem, tsConfigDir: projectDir, tsConfig: new TSConfig
        {
            CompilerOptions = new()
            {
                Paths = new()
                {
                    ["@/*"] = ["./Modules/*"],
                    ["outside"] = ["../lib/outside"]
                }
            }
        });
        tl.AddInputFile(derived);

        var type = Assert.Single(tl.ExtractTypes(), x => x.Name == "Derived");
        Assert.Equal(expected, type.BaseType);
    }
}
