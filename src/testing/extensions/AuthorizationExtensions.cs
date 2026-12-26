using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Serenity.Testing;

public static partial class TestServiceCollectionExtensions
{
    /// <summary>
    /// Adds a user accessor for the user with the username.
    /// </summary>
    /// <param name="collection">The service collection.</param>
    /// <param name="getUsername">Gets the username, or null for no user.</param>
    /// <param name="getIdentifier">Gets the user ID, or null for a user without one. When it is not passed,
    /// the ID is the one of <see cref="MockUserAccessor.MockUserId"/>.</param>
    /// <param name="hasPermission">Whether the user has a permission. When it is not passed, no permission
    /// service is added.</param>
    public static IServiceCollection AddMockUser(
        this IServiceCollection collection, Func<string> getUsername,
        Func<string> getIdentifier = null,
        Func<string, bool> hasPermission = null)
    {
        // the username is only read once for each user, so that the ID is the one of the same user
        var userAccessor = getIdentifier is null ?
            new MockUserAccessor(getUsername, null, identity => identity.AddClaim(
                new Claim(ClaimTypes.NameIdentifier, MockUserAccessor.MockUserId(identity.Name)))) :
            new MockUserAccessor(getUsername, getIdentifier);
        collection.TryAddSingleton<IUserAccessor>(userAccessor);
        if (hasPermission != null)
            collection.AddMockPermissions(hasPermission);
        return collection;
    }

    public static IServiceCollection UseSysAdmin(
        this IServiceCollection collection)
    {
        return AddMockUser(collection, () => TestUser.SysAdmin, hasPermission: perm => true);
    }

    public static IServiceCollection UseGuest(
        this IServiceCollection collection, Func<string, bool> hasPermission = null)
    {
        return AddMockUser(collection, () => TestUser.Guest, hasPermission: hasPermission ?? (perm => false));
    }

    public static IServiceCollection AddMockImpersonatingUserAccessor(
        this IServiceCollection collection, Func<string> getUsername)
    {
        var mockContextItems = new MockHttpContextItemsAccessor();
        var mockUserAccessor = new MockUserAccessor(getUsername);

        collection.AddSingleton<IHttpContextItemsAccessor>(mockContextItems);
        collection.AddSingleton<IUserAccessor>(new ImpersonatingUserAccessor(mockUserAccessor, mockContextItems));

        return collection;
    }

    public static IServiceCollection AddMockUserRetrieveService(
        this IServiceCollection collection, Func<string, IUserDefinition> getUserDefinition)
    {
        ArgumentNullException.ThrowIfNull(getUserDefinition);

        collection.AddSingleton<IUserRetrieveService>(new FuncMockUserRetrieveService(getUserDefinition));
        return collection;
    }
}