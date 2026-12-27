using Serenity.Extensions.Entities;
using MyRow = Serene.Administration.UserRow;

namespace Serene.Administration;

public interface IUserDeleteHandler : IDeleteHandlerAsync<MyRow> { }

public class UserDeleteHandler(IRequestContext context, IPermissionGrantValidator grants,
    IOptions<EnvironmentSettings> environmentOptions, IOptions<PermissionServiceOptions>? permissionOptions = null)
    : DeleteRequestHandlerAsync<MyRow>(context), IUserDeleteHandler
{
    private readonly IPermissionGrantValidator grants = grants ?? throw new ArgumentNullException(nameof(grants));
    private readonly IOptions<EnvironmentSettings> environmentOptions = environmentOptions ??
        throw new ArgumentNullException(nameof(environmentOptions));

    protected override async Task ValidateRequestAsync(CancellationToken cancellationToken = default)
    {
        await base.ValidateRequestAsync(cancellationToken).ConfigureAwait(false);

        environmentOptions.CheckPublicDemo(Row.UserId);

        // only a super admin deletes the account of a super admin
        var options = permissionOptions?.Value ?? new();
        if (options.IsSuperAdmin(Row.Username) && !options.IsSuperAdmin(User?.Identity?.Name))
            throw new ValidationError("PermissionGrantDenied", nameof(MyRow.Username), string.Format(CultureInfo.CurrentCulture,
                PermissionGrantTexts.UserSuperAdmin.ToString(Localizer), Row.Username));

        // only someone who could grant all the permissions of the user
        grants.ValidateUser(new UserDefinition
        {
            UserId = Row.UserId!.Value,
            Username = Row.Username!,
            DisplayName = Row.DisplayName!,
            IsActive = Row.IsActive ?? 1
        });
    }

    protected override async Task OnBeforeDeleteAsync(CancellationToken cancellationToken = default)
    {
        await base.OnBeforeDeleteAsync(cancellationToken).ConfigureAwait(false);

        // clears the cached permissions too, which are deleted below without a handler. The user may have an open session
        Cache.InvalidateOnCommit(UnitOfWork, UserRoleRow.Fields);

        await new SqlDelete(UserPreferenceRow.Fields.TableName)
            .Where(UserPreferenceRow.Fields.UserId == Row.UserId!.Value)
            .ExecuteAsync(Connection, ExpectedRows.Ignore, cancellationToken: cancellationToken).ConfigureAwait(false);

        await new SqlDelete(UserRoleRow.Fields.TableName)
            .Where(UserRoleRow.Fields.UserId == Row.UserId!.Value)
            .ExecuteAsync(Connection, ExpectedRows.Ignore, cancellationToken: cancellationToken).ConfigureAwait(false);

        await new SqlDelete(UserPermissionRow.Fields.TableName)
            .Where(UserPermissionRow.Fields.UserId == Row.UserId!.Value)
            .ExecuteAsync(Connection, ExpectedRows.Ignore, cancellationToken: cancellationToken).ConfigureAwait(false);
    }
}
