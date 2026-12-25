using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Serenity.Web;

/// <summary>
/// Contains helper methods for lookup script registration.
/// </summary>
public class LookupScriptRegistration
{
    /// <summary>
    /// Creates and registers dynamic <see cref="LookupScript"/> objects for
    /// classes with <see cref="LookupScriptAttribute"/>.
    /// </summary>
    /// <param name="scriptManager">The dynamic script manager.</param>
    /// <param name="typeSource">The type source.</param>
    /// <param name="serviceProvider">The service provider.</param>
    /// <exception cref="ArgumentNullException">Script manager, type source or service provider is <c>null</c>.</exception>
    /// <exception cref="InvalidOperationException">A custom type has <see cref="LookupScriptAttribute"/>
    /// but does not derive from the <see cref="LookupScript"/> class.</exception>
    public static void RegisterLookupScripts(IDynamicScriptManager scriptManager, 
        ITypeSource typeSource, IServiceProvider serviceProvider)
    {
        ArgumentNullException.ThrowIfNull(scriptManager);

        ArgumentNullException.ThrowIfNull(typeSource);

        ArgumentNullException.ThrowIfNull(serviceProvider);

        var registeredType = new Dictionary<string, Type>(StringComparer.OrdinalIgnoreCase);

        foreach (var type in typeSource.GetTypesWithAttribute(typeof(LookupScriptAttribute)))
        {
            if (type.IsAbstract)
                continue;

            var attr = type.GetCustomAttribute<LookupScriptAttribute>();
            if (attr == null)
                continue;
            LookupScript script;

            if (typeof(IRow).IsAssignableFrom(type))
            {
                if (attr.LookupType == null)
                    script = (LookupScript)ActivatorUtilities.CreateInstance(serviceProvider,
                        typeof(RowLookupScript<>).MakeGenericType(type));
                else if (attr.LookupType.IsGenericType)
                    script = (LookupScript)ActivatorUtilities.CreateInstance(serviceProvider,
                        attr.LookupType.MakeGenericType(type));
                else if (attr.LookupType.GetCustomAttribute<LookupScriptAttribute>() == null)
                    script = (LookupScript)ActivatorUtilities.CreateInstance(serviceProvider,
                        attr.LookupType);
                else
                {
                    // lookup script type already has a LookupScript attribute, 
                    // so it's dynamic script will be generated on itself
                    continue;
                }
            }
            else if (!typeof(LookupScript).IsAssignableFrom(type))
            {
                throw new InvalidOperationException(string.Format(CultureInfo.CurrentCulture, 
                    "Type {0} can't be registered as a lookup script!", type.FullName));
            }
            else
            {
                script = (LookupScript)ActivatorUtilities.CreateInstance(serviceProvider, type);
            }

            script.LookupKey = attr.Key ??
                LookupScriptAttribute.AutoLookupKeyFor(type);

            if (registeredType.TryGetValue(script.LookupKey, out Type? otherType))
            {
                throw new InvalidOperationException(string.Format(CultureInfo.CurrentCulture,
                    "Types {0} and {1} has the same lookup key (\"{2}\"). " +
                    "\r\n\r\nPlease remove LookupScript attribute from one of them or change the lookup key!",
                    type.FullName, otherType.FullName, script.LookupKey));
            }

            registeredType[script.LookupKey] = type;

            if (attr.Permission != null)
                script.Permission = attr.Permission;

            if (attr.IncludeDeleted)
                script.IncludeDeleted = true;

            if (attr.Expiration != 0)
                script.Expiration = TimeSpan.FromSeconds(attr.Expiration);

            if ((script as ILookupLeftOutFields)?.GetLeftOutFields() is { Count: > 0 } leftOut)
                serviceProvider.GetService<ILoggerFactory>()?.CreateLogger(typeof(LookupScript).FullName!).LogWarning(
                    "The lookup {LookupKey} leaves out {Fields}, as they need another permission than the lookup. If all of its users may " +
                    "read them, set the IgnoreReadPermission of their LookupInclude attributes.",
                    script.LookupKey, string.Join(", ", leftOut.Select(x => x.PropertyName ?? x.Name)));

            scriptManager.Register(script.ScriptName, script);
        }
    }
}
