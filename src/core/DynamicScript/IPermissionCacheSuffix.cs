namespace Serenity.Web;

/// <summary>
/// Optionally implemented by the scripts whose <see cref="ICacheSuffix.CacheSuffix"/> depends on many permissions, so that
/// they can be checked with a service that remembers the answers while the suffixes of several scripts are read.
/// </summary>
public interface IPermissionCacheSuffix : ICacheSuffix
{
    /// <summary>
    /// Gets the same value as <see cref="ICacheSuffix.CacheSuffix"/> by checking the permissions with a given service.
    /// </summary>
    /// <param name="permissions">The permission service, which gives the same answers as the one of the script.</param>
    string GetCacheSuffix(IPermissionService permissions);
}
