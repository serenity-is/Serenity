namespace Serenity.TypeScript;

public class ScannerRegExpTests
{
    /// <summary>Scans a regular expression with the check of its content, and returns the position and code of each error.</summary>
    private static List<string> GetErrors(string source)
    {
        var errors = new List<string>();
        Scanner scanner = null;
        scanner = new Scanner(ScriptTarget.Latest, skipTrivia: true, textInitial: source,
            onError: (message, length, arg0) => errors.Add($"{scanner.GetTokenEnd()}+{length}: {message.Code}"));

        Assert.Equal(SyntaxKind.SlashToken, scanner.Scan());
        Assert.Equal(SyntaxKind.RegularExpressionLiteral, scanner.ReScanSlashToken(reportErrors: true));
        Assert.Equal(source, scanner.GetTokenText());
        return errors;
    }

    [Theory]
    [InlineData(@"/a\.b/")]
    [InlineData(@"/\d+\w\s\//")]
    [InlineData(@"/^\(\[\)$/u")]
    [InlineData(@"/\u{1F600}\x41\n/u")]
    [InlineData(@"/(a)(b)\1\2/")]
    [InlineData(@"/(?<year>\d{4})-\k<year>/")]
    [InlineData(@"/[\d\]]\*/")]
    [InlineData(@"/[a-\d]/")]
    [InlineData(@"/a{1,99999999999999999999}/")]
    [InlineData(@"/[\q{abc|d}--[a-z]]/v")]
    public void Valid_Escapes_Have_No_Error(string source)
    {
        Assert.Empty(GetErrors(source));
    }

    [Theory]
    // what the TypeScript compiler reports for the same expressions
    [InlineData(@"/(?<y>\d)\k<z>/", "12+1: 1532")]
    [InlineData(@"/a{,2}/u", "3+0: 1505")]
    [InlineData(@"/a{x}/u", "2+1: 1508", "4+1: 1508")]
    [InlineData(@"/a{99999999999999999999,1}/", "3+22: 1506")]
    [InlineData(@"/[\d-z]/u", "2+2: 1516")]
    [InlineData(@"/[z-a]/", "2+3: 1517")]
    [InlineData(@"/\x4/", "4+0: 1125")]
    [InlineData(@"/\u{41}/", "1+6: 1538")]
    [InlineData(@"/\00/", "1+3: 1487")]
    [InlineData(@"/[\8]/", "2+2: 1537")]
    [InlineData(@"/(a/", "3+0: 1005")]
    public void Invalid_Expressions(string source, params string[] expected)
    {
        Assert.Equal(expected, GetErrors(source));
    }

    [Theory]
    // there are only {0} capturing groups
    [InlineData(@"/(a)\2/", "5+1: 1533")]
    [InlineData(@"/(a)\1\12/", "7+2: 1533")]
    // there are no capturing groups
    [InlineData(@"/a\1/", "3+1: 1534")]
    [InlineData(@"/\99999999999999999999999999999999/", "2+32: 1534")]
    public void Backreference_To_A_Group_That_Does_Not_Exist(string source, string expected)
    {
        Assert.Equal([expected], GetErrors(source));
    }
}
