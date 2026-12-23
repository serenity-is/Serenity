namespace Serenity.Web;

/// <summary>
/// A generation of the content of a dynamic script that is in progress. It is only read and
/// changed inside the lock of <see cref="DynamicScriptManager"/>, except for <see cref="Completion"/>.
/// </summary>
/// <param name="number">The order in which it was started.</param>
/// <param name="time">The time it was started.</param>
internal sealed class ScriptGeneration(long number, DateTime time)
{
    /// <summary>
    /// The generations that this one can't end without, e.g. the parts of a bundle.
    /// </summary>
    private readonly List<ScriptGeneration> dependencies = [];

    /// <summary>
    /// Gets the order in which it was started.
    /// </summary>
    public long Number => number;

    /// <summary>
    /// Gets the time it was started. A change after that may be missing in the content.
    /// </summary>
    public DateTime Time => time;

    /// <summary>
    /// Gets the completion that the other requests for the same content wait for.
    /// </summary>
    public TaskCompletionSource<ScriptContent>? Completion { get; private set; } = new();

    /// <summary>
    /// Adds a generation that this one can't end without.
    /// </summary>
    public void AddDependency(ScriptGeneration generation)
    {
        dependencies.Add(generation);
    }

    /// <summary>
    /// Removes a generation that this one has waited for.
    /// </summary>
    public void RemoveDependency(ScriptGeneration generation)
    {
        dependencies.Remove(generation);
    }

    /// <summary>
    /// Returns true if this one can't end before the other one does.
    /// </summary>
    public bool DependsOn(ScriptGeneration other)
    {
        // there can't be a loop, as a generation is only waited for when it doesn't make one
        return ReferenceEquals(this, other) || dependencies.Any(x => x.DependsOn(other));
    }

    /// <summary>
    /// Frees what it refers to, as the execution context of a task or timer that
    /// was started by the script may keep this object.
    /// </summary>
    public void End()
    {
        dependencies.Clear();
        Completion = null;
    }
}
