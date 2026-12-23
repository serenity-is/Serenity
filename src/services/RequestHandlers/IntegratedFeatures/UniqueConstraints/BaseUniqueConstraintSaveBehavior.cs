namespace Serenity.Services;

/// <summary>
/// Base class for unique constraint save behaviors (e.g. <see cref="UniqueFieldSaveBehavior"/>
/// and <see cref="UniqueConstraintSaveBehavior"/>). Contains the shared query building and
/// validation logic, with virtual hooks so applications can customize how the pre-check query
/// is built, for example to apply row-level (tenant/owner) scoping so the pre-check matches
/// the actual database unique constraint.
/// </summary>
public abstract class BaseUniqueConstraintSaveBehavior : BaseSaveBehaviorAsync, ISaveBehaviorSync,
    IUndeleteBehaviorSync, IUndeleteBehaviorAsync
{
    /// <summary>
    /// Validates that no record violates the unique constraint defined by the passed fields.
    /// </summary>
    /// <param name="handler">Save request handler.</param>
    /// <param name="fields">Fields that make up the unique constraint.</param>
    /// <param name="localizer">Text localizer.</param>
    /// <param name="errorMessage">Optional custom error message.</param>
    /// <param name="groupCriteria">Optional additional criteria to scope the check.</param>
    /// <exception cref="ValidationError">A record with the same unique values already exists.</exception>
    protected virtual void ValidateUniqueConstraint(ISaveRequestHandler handler, IEnumerable<Field> fields,
        ITextLocalizer localizer, string? errorMessage = null, BaseCriteria? groupCriteria = null)
    {
        if (handler.IsUpdate && !fields.Any(x => x.IndexCompare(handler.Old!, handler.Row, StringComparer.Ordinal) != 0))
            return;

        var query = BuildUniqueConstraintQuery(handler, fields, groupCriteria);

        if (query.Exists(handler.UnitOfWork.Connection))
            throw UniqueViolation(fields, localizer, errorMessage);
    }

    /// <summary>
    /// Asynchronous version of <see cref="ValidateUniqueConstraint"/>.
    /// </summary>
    /// <param name="handler">Save request handler.</param>
    /// <param name="fields">Fields that make up the unique constraint.</param>
    /// <param name="localizer">Text localizer.</param>
    /// <param name="errorMessage">Optional custom error message.</param>
    /// <param name="groupCriteria">Optional additional criteria to scope the check.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <exception cref="ValidationError">A record with the same unique values already exists.</exception>
    protected virtual async Task ValidateUniqueConstraintAsync(ISaveRequestHandler handler, IEnumerable<Field> fields,
        ITextLocalizer localizer, string? errorMessage = null, BaseCriteria? groupCriteria = null,
        CancellationToken cancellationToken = default)
    {
        if (handler.IsUpdate && !fields.Any(x => x.IndexCompare(handler.Old!, handler.Row, StringComparer.Ordinal) != 0))
            return;

        var query = BuildUniqueConstraintQuery(handler, fields, groupCriteria);

        if (await query.ExistsAsync(handler.UnitOfWork.Connection, cancellationToken: cancellationToken).ConfigureAwait(false))
            throw UniqueViolation(fields, localizer, errorMessage);
    }

    /// <summary>
    /// Builds the query used to check the unique constraint. Override this method to customize
    /// the pre-check, for example to add row-level scoping (tenant/owner filters) so that the
    /// check matches the actual database unique constraint, or to skip the pre-check entirely.
    /// </summary>
    /// <remarks>
    /// Equality is evaluated by the database, which is the single source of truth for comparison
    /// semantics, so case sensitivity follows the actual column collation and the pre-check matches
    /// the real unique index. The configured field, dialect or <see cref="SqlSettings.DefaultComparer"/>
    /// comparer only approximates that for in-memory change detection and does not affect this query.
    /// </remarks>
    /// <param name="handler">Save request handler.</param>
    /// <param name="fields">Fields that make up the unique constraint.</param>
    /// <param name="groupCriteria">Optional additional criteria to scope the check.</param>
    /// <returns>The query to run.</returns>
    protected virtual SqlQuery BuildUniqueConstraintQuery(ISaveRequestHandler handler,
        IEnumerable<Field> fields, BaseCriteria? groupCriteria)
    {
        return BuildQuery(handler.Connection, handler.Row, handler.IsUpdate ? handler.Old : null,
            fields, groupCriteria);
    }

    /// <summary>
    /// Throws a unique violation error if there is another record with the same values as the one that is undeleted.
    /// The deleted records are not in the check, so it is only needed if they were not in the check of the save.
    /// </summary>
    /// <param name="handler">The undelete request handler</param>
    /// <param name="fields">The list of unique constraint fields</param>
    /// <param name="localizer">Text localizer</param>
    /// <param name="errorMessage">Error message</param>
    protected virtual void ValidateUndeleteUniqueConstraint(IUndeleteRequestHandler handler, IEnumerable<Field> fields,
        ITextLocalizer localizer, string? errorMessage = null)
    {
        if (BuildUndeleteUniqueConstraintQuery(handler, fields, ServiceQueryHelper.GetNotDeletedCriteria(handler.Row))
                .Exists(handler.UnitOfWork.Connection))
            throw UniqueViolation(fields, localizer, errorMessage);
    }

    /// <inheritdoc cref="ValidateUndeleteUniqueConstraint"/>
    /// <param name="handler">The undelete request handler</param>
    /// <param name="fields">The list of unique constraint fields</param>
    /// <param name="localizer">Text localizer</param>
    /// <param name="errorMessage">Error message</param>
    /// <param name="cancellationToken">Cancellation token</param>
    protected virtual async Task ValidateUndeleteUniqueConstraintAsync(IUndeleteRequestHandler handler, IEnumerable<Field> fields,
        ITextLocalizer localizer, string? errorMessage = null, CancellationToken cancellationToken = default)
    {
        if (await BuildUndeleteUniqueConstraintQuery(handler, fields, ServiceQueryHelper.GetNotDeletedCriteria(handler.Row))
                .ExistsAsync(handler.UnitOfWork.Connection, cancellationToken: cancellationToken).ConfigureAwait(false))
            throw UniqueViolation(fields, localizer, errorMessage);
    }

    /// <summary>
    /// Builds the query that is used to check the unique constraint before an undelete. If a derived class
    /// overrides <see cref="BuildUniqueConstraintQuery"/>, e.g. to apply tenant scoping, it should override this too.
    /// </summary>
    /// <param name="handler">The undelete request handler</param>
    /// <param name="fields">The list of unique constraint fields</param>
    /// <param name="groupCriteria">The criteria for the records to check</param>
    /// <returns>The query to run.</returns>
    protected virtual SqlQuery BuildUndeleteUniqueConstraintQuery(IUndeleteRequestHandler handler,
        IEnumerable<Field> fields, BaseCriteria? groupCriteria)
    {
        return BuildQuery(handler.Connection, handler.Row, handler.Row, fields, groupCriteria);
    }

    private static SqlQuery BuildQuery(IDbConnection connection, IRow row, IRow? exclude,
        IEnumerable<Field> fields, BaseCriteria? groupCriteria)
    {
        var criteria = groupCriteria ?? Criteria.Empty;

        // Delegate equality to the database (see remarks); do not apply an in-memory comparer here.
        foreach (var field in fields)
        {
            if (field.IsNull(row))
                criteria &= field.IsNull();
            else
                criteria &= field == new ValueCriteria(field.AsSqlValue(row));
        }

        var idField = row.GetIdField();

        if (exclude is not null)
            criteria &= idField != new ValueCriteria(idField.AsSqlValue(exclude));

        return new SqlQuery()
            .Dialect(connection.GetDialect())
            .From(row.CreateNew())
            .Select("1")
            .Where(criteria);
    }

    /// <summary>
    /// Creates the validation error that is thrown when a unique constraint is violated.
    /// </summary>
    /// <param name="fields">Fields that make up the unique constraint.</param>
    /// <param name="localizer">Text localizer.</param>
    /// <param name="errorMessage">Optional custom error message.</param>
    protected static ValidationError UniqueViolation(IEnumerable<Field> fields,
        ITextLocalizer localizer, string? errorMessage)
    {
        return new ValidationError("UniqueViolation",
            string.Join(", ", fields.Select(x => x.PublicName)),
            string.Format(!string.IsNullOrEmpty(errorMessage) ?
                (localizer.TryGet(errorMessage) ?? errorMessage) :
                    localizer.Get("Validation.UniqueConstraint"),
                string.Join(", ", fields.Select(x => x.GetTitle(localizer)))));
    }
}
