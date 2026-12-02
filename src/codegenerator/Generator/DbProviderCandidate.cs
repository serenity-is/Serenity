namespace Serenity.CodeGenerator;

/// <summary>
/// An assembly that may have the factory of a database provider.
/// </summary>
/// <param name="Package">The NuGet package of the provider.</param>
/// <param name="Assembly">The name of its assembly.</param>
/// <param name="FactoryType">The full name of the type of the factory.</param>
public record DbProviderCandidate(string Package, string Assembly, string FactoryType);
