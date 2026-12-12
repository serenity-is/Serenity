namespace Serenity.Extensions;

/// <summary>
/// Writes the entries of the audit log: what users did, to which record, and the changes of its fields. The audit log
/// of Serenity.Pro.Extensions keeps them in a table, which its Audit Log page and the history of a record show.
/// </summary>
public interface IAuditLog
{
    /// <summary>
    /// Writes an event. The user, the IP address, the user agent and the request ID that it doesn't set are taken from
    /// the current request.
    /// </summary>
    /// <param name="auditEvent">The event.</param>
    /// <param name="connection">A connection to the database of the log to write it with, e.g. the one of a unit of work
    /// when the log is in the same database, so that it is written in its transaction and only if it commits. It is
    /// written with a connection of its own when null.</param>
    /// <returns>The ID of the event, or null when it is not written, e.g. as the log is turned off.</returns>
    long? Write(AuditEvent auditEvent, IDbConnection? connection = null);

    /// <summary>
    /// Writes an event of a unit of work, only if it commits: in its transaction when the log is in the database of the
    /// record, else after it commits, which is what it does by default. An error of an event that is written after the
    /// commit doesn't reach the caller, as the change is done.
    /// </summary>
    /// <param name="auditEvent">The event.</param>
    /// <param name="unitOfWork">The unit of work that changes the record.</param>
    /// <param name="rowType">The type of the row that the unit of work changes, whose connection tells the database.</param>
    void Write(AuditEvent auditEvent, IUnitOfWork unitOfWork, Type rowType)
    {
        ArgumentNullException.ThrowIfNull(auditEvent);
        ArgumentNullException.ThrowIfNull(unitOfWork);
        ArgumentNullException.ThrowIfNull(rowType);

        unitOfWork.OnCommit += () =>
        {
            try
            {
                Write(auditEvent);
            }
            catch (Exception ex)
            {
                // the change is committed, so it doesn't fail for its event; an implementation can log it instead
                System.Diagnostics.Trace.TraceError("Error writing an audit log event: " + ex);
            }
        };
    }

    /// <summary>
    /// Sets the texts of the values of the changes of an event that is written, e.g. the names of the records that the IDs
    /// of foreign keys refer to, which are found after the transaction of a save commits, so that finding them doesn't
    /// hold its locks. The changes are the ones of the event, in their order; the ones without texts are left as they are.
    /// </summary>
    /// <param name="eventId">The ID of the event.</param>
    /// <param name="changes">The changes of the event, in the order they were written.</param>
    void UpdateChangeTexts(long eventId, IReadOnlyList<AuditChange> changes);

    /// <summary>
    /// Sets the labels of an event that is written, and of the detail records of its changes, e.g. the ones with the
    /// name of a record that a foreign key refers to, which is found after the transaction of a save commits. Does
    /// nothing by default.
    /// </summary>
    /// <param name="eventId">The ID of the event.</param>
    /// <param name="auditEvent">The event, with its changes in the order they were written.</param>
    void UpdateLabels(long eventId, AuditEvent auditEvent) { }
}
