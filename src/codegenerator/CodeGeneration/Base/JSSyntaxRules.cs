namespace Serenity.CodeGeneration;

/// <summary>
/// Rules for the names in the generated TypeScript code.
/// </summary>
internal static class JSSyntaxRules
{
    // unlike CodeWriter.IsJSKeyword, only the words that can't be the name of a constant in a module
    private static readonly HashSet<string> ReservedWords = new(StringComparer.Ordinal)
    {
        "arguments", "await", "break", "case", "catch", "class", "const", "continue", "debugger", "default", "delete",
        "do", "else", "enum", "eval", "export", "extends", "false", "finally", "for", "function", "if", "implements",
        "import", "in", "instanceof", "interface", "let", "new", "null", "package", "private", "protected", "public",
        "return", "static", "super", "switch", "this", "throw", "true", "try", "typeof", "var", "void", "while",
        "with", "yield"
    };

    /// <summary>
    /// Gets the name of a constant, with an underscore after a word that can't be one, e.g. delete_ for delete.
    /// </summary>
    /// <param name="name">The name.</param>
    public static string ToConstantName(string name)
    {
        return ReservedWords.Contains(name) ? name + "_" : name;
    }

    /// <summary>
    /// Gets the name of a member of an interface, which is quoted when it isn't an identifier, e.g. 'my-prop'.
    /// </summary>
    /// <param name="name">The name.</param>
    public static string ToMemberName(string name)
    {
        return name.Length > 0 && !char.IsDigit(name[0]) &&
            name.All(c => c == '$' || LocalTextKeyRules.IsIdentifierPart(c)) ? name : name.ToSingleQuoted();
    }
}
