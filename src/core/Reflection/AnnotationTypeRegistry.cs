using Microsoft.Extensions.Primitives;

namespace Serenity.Reflection;

/// <summary>
/// The default annotation type registry.
/// </summary>
/// <seealso cref="IAnnotationTypeRegistry" />
/// <remarks>
/// Scans the <see cref="ITypeSource"/> on first use and keeps the annotation types, as scanning all types again
/// for each row type takes a noticeable part of the application start. When the type source also implements
/// <see cref="IChangeTokenProvider"/>, they are scanned again after its change token fires.
/// </remarks>
public class AnnotationTypeRegistry : IAnnotationTypeRegistry, IDisposable
{
    private readonly ITypeSource typeSource;
    private readonly object annotationTypesLock = new();
    private volatile (Type Type, AnnotationTypeAttribute[] Attributes)[]? annotationTypes;
    private IDisposable? changeSubscription;

    /// <summary>
    /// Creates a new instance.
    /// </summary>
    /// <param name="typeSource">The type source.</param>
    /// <exception cref="ArgumentNullException"><paramref name="typeSource"/> is <c>null</c>.</exception>
    public AnnotationTypeRegistry(ITypeSource typeSource)
    {
        this.typeSource = typeSource ?? throw new ArgumentNullException(nameof(typeSource));

        if (typeSource is IChangeTokenProvider changeTokenProvider)
            changeSubscription = ChangeToken.OnChange(changeTokenProvider.GetChangeToken, ResetAnnotationTypes);
    }

    private (Type Type, AnnotationTypeAttribute[] Attributes)[] GetAnnotationTypes()
    {
        if (annotationTypes is { } types)
            return types;

        lock (annotationTypesLock)
        {
            return annotationTypes ??= [.. typeSource.GetTypesWithAttribute(typeof(AnnotationTypeAttribute))
                .Select(type => (type, type.GetCustomAttributes<AnnotationTypeAttribute>().ToArray()))];
        }
    }

    private void ResetAnnotationTypes()
    {
        lock (annotationTypesLock)
        {
            annotationTypes = null;
        }
    }

    /// <inheritdoc/>
    public void Dispose()
    {
        GC.SuppressFinalize(this);
        changeSubscription?.Dispose();
        changeSubscription = null;
    }

    /// <summary>
    /// Gets the annotation types for the given type.
    /// </summary>
    /// <param name="type">The type.</param>
    /// <returns>The list of annotation types that apply to the given type.</returns>
    public IEnumerable<Type> GetAnnotationTypesFor(Type type)
    {
        var list = new List<Type>();

        foreach (var (annotationType, attributes) in GetAnnotationTypes())
        {
            var annotationMatch = false;

            foreach (var attr in attributes)
            {
                if (attr.AnnotatedType.IsSubclassOf(typeof(Attribute)))
                {
                    if (type.GetCustomAttribute(attr.AnnotatedType) == null)
                        continue;
                }
                else if (attr.Inherited || attr.AnnotatedType.IsInterface)
                {
                    if (!attr.AnnotatedType.IsAssignableFrom(type))
                        continue;
                }
                else if (type != attr.AnnotatedType)
                    continue;

                if (attr.Namespaces != null && attr.Namespaces.Length > 0)
                {
                    bool namespaceMatch = false;
                    foreach (var ns in attr.Namespaces)
                    {
                        if (type.Namespace == ns)
                        {
                            namespaceMatch = true;
                            break;
                        }

                        if (ns.Length > 2 &&
                            ns.EndsWith(".*", StringComparison.OrdinalIgnoreCase) &&
                            type.Namespace != null)
                        {
                            if (type.Namespace == ns[0..^2] ||
                                type.Namespace.StartsWith(ns[0..^1], StringComparison.OrdinalIgnoreCase))
                            {
                                namespaceMatch = true;
                                break;
                            }
                        }
                    }

                    if (!namespaceMatch)
                        continue;
                }

                if (attr.Properties != null &&
                    attr.Properties.Length > 0 &&
                    attr.Properties.Any(name => type.GetProperty(name, BindingFlags.Instance | BindingFlags.Public) == null))
                    continue;

                annotationMatch = true;
                break;
            }

            if (annotationMatch)
                list.Add(annotationType);
        }

        return list;
    }
}