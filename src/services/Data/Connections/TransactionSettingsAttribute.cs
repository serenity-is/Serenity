namespace Serenity.Data;

/// <summary>
/// Determines the transaction isolation level and defer start flag used for
/// a service endpoint action when creating the <see cref="UnitOfWork"/> class.
/// </summary>
public class TransactionSettingsAttribute : Attribute
{
    private bool? deferStart;

    /// <summary>
    /// Initializes a new instance of the attribute.
    /// </summary>
    public TransactionSettingsAttribute()
    {
    }

    /// <summary>
    /// Initializes a new instance of the attribute.
    /// </summary>
    /// <param name="isolationLevel">The isolation level.</param>
    public TransactionSettingsAttribute(IsolationLevel isolationLevel)
    {
        IsolationLevel = isolationLevel;
        HasIsolationLevel = true;
    }

    /// <summary>
    /// Gets the isolation level.
    /// </summary>
    /// <value>
    /// The isolation level.
    /// </value>
    public IsolationLevel IsolationLevel { get; private set; } = IsolationLevel.Unspecified;

    /// <summary>
    /// Gets whether the <see cref="IsolationLevel"/> is specified. When it is not, the one in the
    /// <see cref="TransactionSettings"/> is used.
    /// </summary>
    public bool HasIsolationLevel { get; }

    /// <summary>
    /// Gets or sets whether the transaction start should be deferred if possible
    /// (generally until the connection property of the unit of work object is read).
    /// This might have undesired side effects, so use with care.
    /// </summary>
    public bool DeferStart
    {
        get => deferStart ?? false;
        set => deferStart = value;
    }

    /// <summary>
    /// Gets whether the <see cref="DeferStart"/> property is set.
    /// </summary>
    public bool HasDeferStart => deferStart != null;
}