namespace Serenity.TypeScript;

public class ScannerEscapeSequenceTests
{
    [Theory]
    [InlineData(@"'\0'", "\0")]
    [InlineData(@"'\0a'", "\0a")]
    [InlineData(@"'a\tb\n\'\x41\u0042'", "a\tb\n'AB")]
    [InlineData(@"'\u{1F600}'", "\U0001F600")]
    // the old octal ones are an error, but still have a value
    [InlineData(@"'\1'", "\u0001")]
    [InlineData(@"'\012'", "\n")]
    [InlineData(@"'\101\47'", "A'")]
    [InlineData(@"'\08'", "\08")]
    [InlineData(@"'\8'", "8")]
    public void Value_Of_A_String(string source, string expected)
    {
        var scanner = new Scanner(ScriptTarget.Latest, skipTrivia: true, textInitial: source);
        Assert.Equal(SyntaxKind.StringLiteral, scanner.Scan());
        Assert.Equal(expected, scanner.GetTokenValue());
        Assert.Equal(source, scanner.GetTokenText());
    }

    [Theory]
    [InlineData(@"'\u{1F600}'")]
    [InlineData(@"'\1'", 1487)]
    [InlineData(@"'\8'", 1488)]
    [InlineData(@"'\x4'", 1125)]
    public void Errors_Of_A_String(string source, params int[] expected)
    {
        var errors = new List<int>();
        var scanner = new Scanner(ScriptTarget.Latest, skipTrivia: true, textInitial: source,
            onError: (message, length, arg0) => errors.Add(message.Code));
        scanner.Scan();
        Assert.Equal(expected, errors);
    }
}
