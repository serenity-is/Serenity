using Microsoft.Extensions.DependencyInjection;
using Serenity.Extensions.DependencyInjection;

namespace Serenity.Extensions;

public class AccountServiceCollectionExtensionsTests
{
    [Theory]
    [InlineData(typeof(IElevationHandler))]
    [InlineData(typeof(IPasswordHashService))]
    [InlineData(typeof(IPasswordStrengthValidator))]
    [InlineData(typeof(IPermissionGrantValidator))]
    [InlineData(typeof(IAccountEventPublisher))]
    [InlineData(typeof(IAccountSetupRequirement))]
    public void AddAccountServices_Adds_The_Service_Once(Type serviceType)
    {
        var services = new ServiceCollection();

        services.AddAccountServices().AddAccountServices();

        Assert.Single(services, x => x.ServiceType == serviceType);
    }

    [Fact]
    public void AddAccountServices_Keeps_A_Service_That_Is_Registered_Before()
    {
        var services = new ServiceCollection();
        var descriptor = ServiceDescriptor.Singleton<IPasswordStrengthValidator>(_ => null!);
        ((ICollection<ServiceDescriptor>)services).Add(descriptor);

        services.AddAccountServices();

        Assert.Same(descriptor, Assert.Single(services, x => x.ServiceType == typeof(IPasswordStrengthValidator)));
    }
}
