namespace Serenity.CodeGeneration;

/// <summary>
/// Names of the nested classes and constants that are generated for files, e.g. MVC.Views and ESM.
/// </summary>
/// <param name="rootClass">The name of the class that contains them.</param>
/// <param name="names">The paths of all files, without extension, with forward slashes.</param>
internal sealed class PathConstantNames(string rootClass, IEnumerable<string> names)
{
    private readonly HashSet<string> classes = new(names.SelectMany(name =>
    {
        var parts = GetParts(rootClass, name);
        return Enumerable.Range(1, parts.Length - 1).Select(count => string.Join("/", parts.Take(count)));
    }), StringComparer.Ordinal);

    private readonly HashSet<string> constants = new(StringComparer.Ordinal);

    /// <summary>
    /// Gets the name for a part of a path, e.g. IndexPage for indexPage and _404 for 404
    /// </summary>
    public static string NormalizePart(string s)
    {
        foreach (var character in s)
        {
            if (!char.IsLetterOrDigit(character) && character != '_')
                s = s.Replace(character, '_');
        }

        if (!char.IsLetter(s[0]) && s[0] != '_')
            s = $"_{s}";

        if (char.IsLetter(s[0]) && !char.IsUpper(s[0]))
            s = char.ToUpperInvariant(s[0]) + s[1..];

        return s;
    }

    private static string[] GetParts(string rootClass, string name)
    {
        var parts = name.Split('/');
        for (var i = 0; i < parts.Length; i++)
        {
            parts[i] = NormalizePart(parts[i]);

            // a member can't have the name of its class
            if (parts[i] == (i > 0 ? parts[i - 1] : rootClass))
                parts[i] += "_";
        }

        return parts;
    }

    /// <summary>
    /// Gets the names of the classes for the folders of a file, followed by the name of its constant, which gets underscores
    /// while there is a folder, or another file, with the same name.
    /// </summary>
    /// <param name="name">The path of the file, without extension, with forward slashes.</param>
    public string[] GetUniqueParts(string name)
    {
        var parts = GetParts(rootClass, name);

        while (classes.Contains(string.Join("/", parts)) || !constants.Add(string.Join("/", parts)))
            parts[^1] += "_";

        return parts;
    }
}
