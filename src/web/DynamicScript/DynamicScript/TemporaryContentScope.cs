namespace Serenity.Web;

/// <summary>
/// Used while the content of a dynamic script is generated, so that anything that takes part in it can tell that the
/// content is only good for a short time, e.g. as it could not be minified.
/// </summary>
internal sealed class TemporaryContentScope : IDisposable
{
    private static readonly AsyncLocal<TemporaryContentScope?> current = new();

    private readonly TemporaryContentScope? parent = current.Value;
    private volatile bool isTemporary;

    /// <summary>
    /// Creates a new instance of the class, which is the current one until it is disposed.
    /// </summary>
    public TemporaryContentScope()
    {
        current.Value = this;
    }

    /// <summary>
    /// Gets whether the content that is generated in this scope should be generated again after a while.
    /// </summary>
    public bool IsTemporary => isTemporary;

    /// <summary>
    /// Marks the content that is generated now, if any, as a temporary one.
    /// </summary>
    public static void Mark()
    {
        if (current.Value is { } scope)
            scope.isTemporary = true;
    }

    /// <inheritdoc/>
    public void Dispose()
    {
        current.Value = parent;
    }
}
