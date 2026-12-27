using System.Collections.Concurrent;
using System.IO;

namespace Serenity.Localization;

/// <summary>
/// Reads and changes the JSON files that have the translations of the users, e.g. <c>App_Data/texts/user.texts.de.json</c>.
/// </summary>
public static class UserTextsFile
{
    private static readonly ConcurrentDictionary<string, Lock> locks = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>
    /// Reads the texts of a file.
    /// </summary>
    /// <param name="path">The path of the file.</param>
    /// <returns>The texts by their keys, which are none when there is no such file.</returns>
    public static Dictionary<string, string> Read(string path)
    {
        ArgumentException.ThrowIfNullOrEmpty(path);

        var texts = new Dictionary<string, string>(StringComparer.Ordinal);
        string? json;
        // Windows doesn't open a file at the moment it is replaced
        lock (GetLock(path))
            json = File.Exists(path) ? File.ReadAllText(path).TrimToNull() : null;

        if (json is not null &&
            JSON.Parse<Dictionary<string, object>>(json) is { } nested)
            JsonLocalTextRegistration.ProcessNestedDictionary(nested, "", texts);
        return texts;
    }

    /// <summary>
    /// Changes some texts of a file and keeps the others. The changes of others at the same time are kept too, unless
    /// they are made on another server.
    /// </summary>
    /// <param name="path">The path of the file.</param>
    /// <param name="changes">The texts by their keys. A null or empty one removes the text.</param>
    public static void Update(string path, IEnumerable<KeyValuePair<string, string?>> changes)
    {
        ArgumentNullException.ThrowIfNull(changes);

        lock (GetLock(path))
        {
            var texts = Read(path);
            foreach (var pair in changes)
                texts[pair.Key] = pair.Value!;
            Write(path, texts);
        }
    }

    /// <summary>
    /// Writes a file, whose old texts stay when the application stops before the new ones are complete.
    /// </summary>
    /// <param name="path">The path of the file.</param>
    /// <param name="texts">All the texts by their keys. The empty ones are left out.</param>
    public static void Write(string path, IEnumerable<KeyValuePair<string, string>> texts)
    {
        ArgumentException.ThrowIfNullOrEmpty(path);
        ArgumentNullException.ThrowIfNull(texts);

        var sorted = new SortedDictionary<string, string>(StringComparer.Ordinal);
        foreach (var pair in texts)
            if (!string.IsNullOrEmpty(pair.Value))
                sorted[pair.Key] = pair.Value;

        lock (GetLock(path))
        {
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            // the extension is another one, as all the JSON files of the folder are loaded
            var temporary = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
            try
            {
                File.WriteAllText(temporary, JSON.StringifyIndented(sorted));
                Replace(temporary, path);
            }
            catch
            {
                File.Delete(temporary);
                throw;
            }
        }
    }

    private static void Replace(string temporary, string path)
    {
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                File.Move(temporary, path, overwrite: true);
                return;
            }
            // somebody reads the file at the moment, which Windows doesn't allow to replace then
            catch (Exception ex) when (attempt < 100 && (ex is IOException or UnauthorizedAccessException))
            {
                Thread.Sleep(Math.Min(10 * attempt, 50));
            }
        }
    }

    private static Lock GetLock(string path) => locks.GetOrAdd(Path.GetFullPath(path), _ => new());
}
