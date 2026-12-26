using System.Globalization;

namespace Serenity.TypeScript;

public class ScannerNumberTests
{
    [Theory]
    [InlineData("0", "0")]
    [InlineData("0b1", "1")]
    [InlineData("0o17", "15")]
    [InlineData("017", "15")]
    [InlineData("0xff", "255")]
    [InlineData("0x7fffffffffffffff", "9223372036854775807")]
    [InlineData("0xffffffffffffffff", "1.8446744073709552e+19")]
    [InlineData("0xfffffffffffffffff", "2.9514790517935283e+20")]
    [InlineData("1.5", "1.5")]
    [InlineData("1e3", "1000")]
    [InlineData("1e400", "Infinity")]
    [InlineData("123", "123")]
    public void Value_Of_A_Number(string source, string expected)
    {
        var old = CultureInfo.CurrentCulture;
        CultureInfo.CurrentCulture = new CultureInfo("tr-TR");
        try
        {
            var scanner = new Scanner(ScriptTarget.Latest, skipTrivia: true, textInitial: source);
            Assert.Equal(SyntaxKind.NumericLiteral, scanner.Scan());
            Assert.Equal(expected, scanner.GetTokenValue());
            Assert.Equal(SyntaxKind.EndOfFileToken, scanner.Scan());
        }
        finally
        {
            CultureInfo.CurrentCulture = old;
        }
    }

    [Theory]
    [InlineData("const a = 0")]
    [InlineData("const a = 0b1")]
    [InlineData("const a = 0o7")]
    [InlineData("const a = 1e")]
    [InlineData("a !=")]
    [InlineData("a >>>")]
    [InlineData("<a b=")]
    [InlineData("const a = \"\\u{FFFFFFFFF}\"")]
    public void A_File_Can_End_Anywhere(string source)
    {
        var file = new Parser().ParseSourceFile("test.tsx", "export class A { }\n" + source);
        Assert.IsType<ClassDeclaration>(file.Statements![0]);
    }
}
