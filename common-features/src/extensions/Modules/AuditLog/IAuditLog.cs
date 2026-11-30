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
    void Write(AuditEvent auditEvent, IDbConnection? connection = null);
}
