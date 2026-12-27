using Serenity.Extensions;

namespace Serene.Tests;

/// <summary>A permission grant validator that allows every grant and every account change, for the tests of other rules.</summary>
public class AllowAllPermissionGrants : IPermissionGrantValidator
{
    public bool IsSuperAdmin => true;

    public PermissionGrantDenial? GetDenial(string permissionKey) => null;

    public bool IsSensitive(string permissionKey) => false;

    public void ValidateGrants(IEnumerable<string> permissionKeys) { }

    public void ValidateListed(IEnumerable<string> permissionKeys) { }

    public PermissionGrantDenial? GetUserDenial(IUserDefinition user) => null;

    public void ValidateUser(IUserDefinition user) { }
}
