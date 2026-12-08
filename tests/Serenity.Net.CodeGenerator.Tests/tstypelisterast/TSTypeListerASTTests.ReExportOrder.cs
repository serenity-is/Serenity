namespace Serenity.CodeGenerator;

public partial class TSTypeListerASTTests
{
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void Type_Declared_In_A_File_Comes_Before_The_Same_Type_Re_Exported_By_Another(bool pageFirst)
    {
        var fileSystem = new MockFileSystem();
        fileSystem.CreateDirectory(root);
        string viewFile = root + "Modules/CardView/CustomerCardView.tsx";
        string pageFile = root + "Modules/CardView/CardViewPage.tsx";
        fileSystem.CreateDirectory(fileSystem.GetDirectoryName(viewFile));
        fileSystem.WriteAllText(viewFile, /*lang=typescript*/ """
            export interface CustomerCardProps { name: string }

            export class CustomerCardView {
                static [Symbol.typeInfo] = this.registerClass("MyApp.CustomerCardView");
            }
            """);
        fileSystem.WriteAllText(pageFile, /*lang=typescript*/ """
            export { CustomerCardView, type CustomerCardProps } from "./CustomerCardView";

            export default () => {
            };
            """);

        var tl = new TSTypeListerAST(fileSystem, tsConfigDir: root, tsConfig: new TSConfig
        {
            CompilerOptions = new TSConfig.CompilerConfig
            {
                Module = "ES2015"
            }
        });

        foreach (var file in pageFirst ? new[] { pageFile, viewFile } : [viewFile, pageFile])
            tl.AddInputFile(file);

        var types = tl.ExtractTypes();

        foreach (var name in new[] { "CustomerCardView", "CustomerCardProps" })
        {
            var modules = types.Where(x => x.Name == name).Select(x => x.Module).ToArray();
            Assert.Equal(["/Modules/CardView/CustomerCardView", "/Modules/CardView/CardViewPage"], modules);
        }
    }

    [Fact]
    public void Files_Are_Listed_By_Path_With_Index_Files_Last()
    {
        var fileSystem = new MockFileSystem();
        fileSystem.CreateDirectory(root);
        string indexFile = root + "Modules/Shared/index.ts";
        string zetaFile = root + "Modules/Shared/zeta.ts";
        string alphaFile = root + "Modules/Shared/alpha.ts";
        fileSystem.CreateDirectory(fileSystem.GetDirectoryName(indexFile));
        foreach (var file in new[] { indexFile, zetaFile, alphaFile })
            fileSystem.WriteAllText(file, /*lang=typescript*/ """
                export class SharedView {
                    static [Symbol.typeInfo] = this.registerClass("MyApp.SharedView");
                }
                """);

        var tl = new TSTypeListerAST(fileSystem, tsConfigDir: root, tsConfig: new TSConfig
        {
            CompilerOptions = new TSConfig.CompilerConfig
            {
                Module = "ES2015"
            }
        });
        tl.AddInputFile(indexFile);
        tl.AddInputFile(zetaFile);
        tl.AddInputFile(alphaFile);

        var modules = tl.ExtractTypes().Where(x => x.Name == "SharedView").Select(x => x.Module).ToArray();

        Assert.Equal(["/Modules/Shared/alpha", "/Modules/Shared/zeta", "/Modules/Shared/"], modules);
    }
}
