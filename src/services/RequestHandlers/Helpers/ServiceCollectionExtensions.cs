using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.FileProviders;
using Serenity.Localization;
using Serenity.Services.SqlErrors;
using System.IO;
using System.Text.Json;

namespace Serenity.Extensions.DependencyInjection;

/// <summary>
/// Contains dependency injection extensions for <see cref="IServiceCollection"/>
/// </summary>
public static class ServiceCollectionExtensions
{
    /// <summary>
    /// Registers default implementations of <see cref="IBehaviorFactory"/>, 
    /// <see cref="IImplicitBehaviorRegistry"/> and <see cref="IBehaviorProvider"/>
    /// </summary>
    /// <param name="collection">Service collection</param>
    public static IServiceCollection AddServiceBehaviors(this IServiceCollection collection)
    {
        collection.AddServiceResolver();
        collection.TryAddSingleton<IBehaviorFactory, DefaultBehaviorFactory>();
        collection.TryAddSingleton<IImplicitBehaviorRegistry, DefaultImplicitBehaviorRegistry>();
        collection.TryAddSingleton<IBehaviorProvider, DefaultBehaviorProvider>();
        return collection;
    }

    /// <summary>
    /// Registers default implementations of <see cref="IHandlerActivator"/>, 
    /// <see cref="IDefaultHandlerFactory"/> and <see cref="IDefaultHandlerRegistry"/>
    /// </summary>
    /// <param name="collection">Service collection</param>
    public static IServiceCollection AddServiceHandlerFactory(this IServiceCollection collection)
    {
        collection.AddServiceResolver();
        collection.TryAddSingleton<IHandlerActivator, DefaultHandlerActivator>();
        collection.TryAddSingleton<IDefaultHandlerRegistry, DefaultHandlerRegistry>();
        collection.TryAddSingleton<IDefaultHandlerFactory, DefaultHandlerFactory>();
        return collection;
    }

    /// <summary>
    /// Registers proxy activators for the DI container to resolve generic request handler instances
    /// like <see cref="ICreateHandler{TRow}" />, <see cref="IListHandler{TRow}" /> etc.
    /// </summary>
    /// <remarks>
    /// These open-generic proxies let the container resolve a handler by its generic request-handler
    /// interface (e.g. <see cref="ICreateHandler{TRow}"/>, <see cref="IListHandler{TRow}"/>) without
    /// requiring a per-entity handler interface. They were introduced while migrating from the
    /// repository to the handler pattern, to ease that transition. The code generator now emits a
    /// per-entity handler interface and class (e.g. <c>IOrderSaveHandler</c>/<c>OrderSaveHandler</c>),
    /// which is the recommended approach; these proxies remain as a compatibility/fallback path.
    /// They are registered after custom handlers, so a concrete handler (which also implements the
    /// generic interface) takes precedence.
    /// </remarks>
    /// <param name="collection">Service collection</param>
    public static IServiceCollection AddProxyRequestHandlers(this IServiceCollection collection)
    {
        collection.TryAddTransient(typeof(ICreateHandler<,,>), typeof(CreateHandlerProxy<,,>));
        collection.TryAddTransient(typeof(ICreateHandler<>), typeof(CreateHandlerProxy<>));
        collection.TryAddTransient(typeof(IUpdateHandler<,,>), typeof(UpdateHandlerProxy<,,>));
        collection.TryAddTransient(typeof(IUpdateHandler<>), typeof(UpdateHandlerProxy<>));
        collection.TryAddTransient(typeof(ICreateHandlerAsync<,,>), typeof(CreateHandlerProxyAsync<,,>));
        collection.TryAddTransient(typeof(ICreateHandlerAsync<>), typeof(CreateHandlerProxyAsync<>));
        collection.TryAddTransient(typeof(IUpdateHandlerAsync<,,>), typeof(UpdateHandlerProxyAsync<,,>));
        collection.TryAddTransient(typeof(IUpdateHandlerAsync<>), typeof(UpdateHandlerProxyAsync<>));
        collection.TryAddTransient(typeof(IDeleteHandler<,,>), typeof(DeleteHandlerProxy<,,>));
        collection.TryAddTransient(typeof(IDeleteHandler<>), typeof(DeleteHandlerProxy<>));
        collection.TryAddTransient(typeof(IDeleteHandlerAsync<,,>), typeof(DeleteHandlerProxyAsync<,,>));
        collection.TryAddTransient(typeof(IDeleteHandlerAsync<>), typeof(DeleteHandlerProxyAsync<>));
        collection.TryAddTransient(typeof(IUndeleteHandler<,,>), typeof(UndeleteHandlerProxy<,,>));
        collection.TryAddTransient(typeof(IUndeleteHandler<>), typeof(UndeleteHandlerProxy<>));
        collection.TryAddTransient(typeof(IUndeleteHandlerAsync<,,>), typeof(UndeleteHandlerProxyAsync<,,>));
        collection.TryAddTransient(typeof(IUndeleteHandlerAsync<>), typeof(UndeleteHandlerProxyAsync<>));
        collection.TryAddTransient(typeof(IListHandler<,,>), typeof(ListHandlerProxy<,,>));
        collection.TryAddTransient(typeof(IListHandler<,>), typeof(ListHandlerProxy<,>));
        collection.TryAddTransient(typeof(IListHandler<>), typeof(ListHandlerProxy<>));
        collection.TryAddTransient(typeof(IListHandlerAsync<,,>), typeof(ListHandlerProxyAsync<,,>));
        collection.TryAddTransient(typeof(IListHandlerAsync<,>), typeof(ListHandlerProxyAsync<,>));
        collection.TryAddTransient(typeof(IListHandlerAsync<>), typeof(ListHandlerProxyAsync<>));
        collection.TryAddTransient(typeof(IRetrieveHandler<,,>), typeof(RetrieveHandlerProxy<,,>));
        collection.TryAddTransient(typeof(IRetrieveHandler<>), typeof(RetrieveHandlerProxy<>));
        collection.TryAddTransient(typeof(IRetrieveHandlerAsync<,,>), typeof(RetrieveHandlerProxyAsync<,,>));
        collection.TryAddTransient(typeof(IRetrieveHandlerAsync<>), typeof(RetrieveHandlerProxyAsync<>));
        return collection;
    }

    /// <summary>
    /// Registers all the custom request handlers implementing IRequestHandler
    /// interface, from the type source in the service collection if available,
    /// or using the provided typeSource, optionally filtering handler types
    /// via a provided predicate.
    /// </summary>
    /// <param name="collection">Service collection</param>
    /// <param name="typeSource">Type source. Should be provided if it is not already
    /// registered in the service collection. Pass an empty type source
    /// if you want to disable auto registrations.</param>
    /// <param name="predicate">Predicate to filter handler types to register.
    /// The first argument is registration type (the interface or the handler type itself),
    /// and the second argument is the implementation type (e.g. the handler type). 
    /// If you don't want concrete types like MySaveHandler etc. to be registered for
    /// themselves (recommended), the predicate should be "(intf, impl) => intf != impl"</param>
    /// <exception cref="ArgumentNullException">collection is null or typeSource can't be found in the collection</exception>
    /// <exception cref="InvalidProgramException">Multiple candidates found for a service interface.</exception>
    public static IServiceCollection AddCustomRequestHandlers(this IServiceCollection collection, 
        ITypeSource? typeSource = null, Func<Type, Type, bool>? predicate = null)
    {
        ArgumentNullException.ThrowIfNull(collection);

        typeSource ??= collection.FirstOrDefault(x => x.ServiceType == typeof(ITypeSource))?.ImplementationInstance as ITypeSource;
        ArgumentNullException.ThrowIfNull(typeSource);

        var interfacesToAdd = new Dictionary<Type, List<Type>>();

        foreach (var type in typeSource.GetTypesWithInterface(typeof(IRequestHandler)))
        {
            if (type.IsAbstract || type.IsInterface || type.IsGenericType)
                continue;

            if (predicate == null || predicate(type, type))
                collection.TryAddTransient(type, type);

            foreach (var intf in type.GetInterfaces())
            {
                if (!typeof(IRequestHandler).IsAssignableFrom(intf))
                    continue;

                if (intf == typeof(IRequestHandler) ||
                    intf == typeof(ISaveRequestProcessor) ||
                    intf == typeof(ISaveRequestProcessorAsync) ||
                    intf == typeof(ISaveRequestHandler) ||
                    intf == typeof(IListRequestProcessor) ||
                    intf == typeof(IListRequestProcessorAsync) ||
                    intf == typeof(IListRequestHandler) ||
                    intf == typeof(IRetrieveRequestProcessor) ||
                    intf == typeof(IRetrieveRequestProcessorAsync) ||
                    intf == typeof(IRetrieveRequestHandler) ||
                    intf == typeof(IDeleteRequestProcessor) ||
                    intf == typeof(IDeleteRequestProcessorAsync) ||
                    intf == typeof(IDeleteRequestHandler) ||
                    intf == typeof(IUndeleteRequestProcessor) ||
                    intf == typeof(IUndeleteRequestProcessorAsync) ||
                    intf == typeof(IUndeleteRequestHandler))
                    continue;

                if (intf.IsGenericType)
                {
                    var genericBase = intf.GetGenericTypeDefinition();
                    if (genericBase == typeof(IRequestHandler<,,>) ||
                        genericBase == typeof(IRequestHandler<>) ||
                        genericBase == typeof(IRequestType<>) ||
                        genericBase == typeof(IResponseType<>))
                        continue;
                }

                if (predicate != null && !predicate(intf, type))
                    continue;

                if (interfacesToAdd.TryGetValue(intf, out var list))
                    list.Add(type);
                else
                    interfacesToAdd[intf] = [type];
            }
        }

        foreach (var pair in interfacesToAdd)
        {
            // don't override users own registration if any
            var existing = collection.FirstOrDefault(x => x.ServiceType == pair.Key);
            if (existing != null)
                continue;

            if (pair.Value.Count != 1)
            {
                var defaults = pair.Value.Where(x => x.GetCustomAttribute<DefaultHandlerAttribute>(inherit: false)?.Value == true).ToArray();
                if (defaults.Length != 1)
                {
                    if (defaults.Length == 0)
                    {
                        var withoutDefaultFalse = pair.Value.Where(x => x.GetCustomAttribute<DefaultHandlerAttribute>(inherit: false)?.Value != false).ToArray();
                        if (withoutDefaultFalse.Length == 1)
                            defaults = withoutDefaultFalse;
                    }

                    if (defaults.Length != 1)
                    {
                        if (defaults.Length == 0)
                            throw new InvalidProgramException($"There are multiple {pair.Key} request handler types ({string.Join(", ", pair.Value)}). " +
                                "Please add [DefaultHandler] to one of them!");

                        throw new InvalidProgramException($"There are multiple {pair.Key} request handler types with [DefaultHandler] attribute ({string.Join(", ", (IEnumerable<Type>)defaults)}). " +
                            "Please use [DefaultHandler] on only one of them!");
                    }
                }

                collection.AddTransient(pair.Key, defaults[0]);
                continue;
            }

            collection.AddTransient(pair.Key, pair.Value[0]);
        }

        return collection;
    }

    /// <summary>
    /// Registers all the services required for request handlers
    /// </summary>
    /// <param name="collection">Service collection</param>
    /// <param name="customHandlerTypeSource">Custom handler type source
    /// to pass to the AddCustomHandlers call. Pass an empty type source
    /// if you want to disable auto registrations</param>
    /// <param name="customHandlerPredicate">Predicate to filter handler types to register.
    /// The first argument is registration type (the interface or the handler type itself),
    /// and the second argument is the implementation type (e.g. the handler type). 
    /// If you don't want concrete types like MySaveHandler etc. to be registered for
    /// themselves (recommended), the predicate should be "(intf, impl) => intf != impl"</param>
    /// <exception cref="InvalidProgramException">Multiple candidates found for a service interface.</exception>
    public static IServiceCollection AddServiceHandlers(this IServiceCollection collection, 
        ITypeSource? customHandlerTypeSource = null, Func<Type, Type, bool>? customHandlerPredicate = null)
    {
        ArgumentNullException.ThrowIfNull(collection);

        collection.AddCaching();
        collection.AddEntities();
        collection.AddFeatureToggles();
        collection.AddTextRegistry();
        collection.AddServiceBehaviors();
        collection.AddServiceHandlerFactory();
        collection.AddServiceResolver();
        collection.AddUserProvider();
        collection.AddCustomRequestHandlers(customHandlerTypeSource, customHandlerPredicate);
        collection.AddProxyRequestHandlers();

        collection.TryAddSingleton<ISqlErrorExtractor, DefaultSqlErrorExtractor>();
        collection.TryAddSingleton<IRequestContext, DefaultRequestContext>();

        collection.AddOptions();

        return collection;
    }

    /// <summary>
    /// Adds nested texts, enum texts, permission texts, row texts and json local text assets
    /// </summary>
    /// <param name="provider">The service provider that will be used to locate text registry and other types</param>
    /// <param name="webFileProvider">If passed, json texts from static web assets will be added from 
    /// any assembly with a JsonLocalTextAssetsAttribute attribute</param>
    /// <returns>Local text registry</returns>
    /// <exception cref="ArgumentNullException">Provider is null</exception>
    public static ILocalTextRegistry AddBaseTexts(this IServiceProvider provider, IFileProvider? webFileProvider = null)
    {
        ArgumentNullException.ThrowIfNull(provider);

        var typeSource = provider.GetRequiredService<ITypeSource>();
        var textRegistry = provider.GetRequiredService<ILocalTextRegistry>();
        var rowTypeRegistry = provider.GetRequiredService<IRowTypeRegistry>();

        AddBaseTexts(textRegistry, typeSource, rowTypeRegistry);

        if (webFileProvider is not null)
        {
            foreach (var attr in typeSource.GetAssemblyAttributes<JsonLocalTextAssetsAttribute>())
                if (!string.IsNullOrEmpty(attr.Path))
                    textRegistry.AddJsonTexts(webFileProvider, attr.Path);
        }

        return textRegistry;
    }

    /// <summary>
    /// Adds nested texts, enum texts, permission texts, row texts and json local text assets
    /// </summary>
    /// <param name="textRegistry">Target text registry</param>
    /// <param name="typeSource">Type source from which to discover text sources</param>
    /// <param name="rowTypeRegistry">Row type registry</param>
    /// <param name="includeResources">True to include resource texts</param>
    /// <returns>Local text registry</returns>
    /// <exception cref="ArgumentNullException">textRegistry or typeSource is null</exception>
    public static ILocalTextRegistry AddBaseTexts(this ILocalTextRegistry textRegistry, ITypeSource typeSource,
        IRowTypeRegistry? rowTypeRegistry = null, bool includeResources = true)
    {
        ArgumentNullException.ThrowIfNull(textRegistry);

        textRegistry.AddImplicitTexts(typeSource);
        textRegistry.AddPropertyItemsTexts(typeSource);
        textRegistry.AddNavigationTexts(typeSource);
        textRegistry.AddEnumTexts(typeSource);
        textRegistry.AddNestedTexts(typeSource);
        textRegistry.AddNestedPermissions(typeSource);

        rowTypeRegistry ??= new DefaultRowTypeRegistry(typeSource);
        var rowInstances = rowTypeRegistry.AllRowTypes.Select(x => (IRow)Activator.CreateInstance(x)!);
        textRegistry.AddRowTexts(rowInstances);

        if (includeResources)
            textRegistry.AddJsonResourceTexts(typeSource);

        return textRegistry;
    }

    /// <summary>
    /// Adds type texts and JSON texts from passed folders.
    /// </summary>
    /// <param name="provider">The service provider.</param>
    /// <param name="jsonTextPaths">The JSON text paths to add.</param>
    [Obsolete("Use AddBaseTexts().AddJsonTexts().AddJsonTexts()...")]
    public static void AddAllTexts(this IServiceProvider provider, params string[] jsonTextPaths)
    {
        var textRegistry = AddBaseTexts(provider, webFileProvider: null);
        foreach (var path in jsonTextPaths)
            textRegistry.AddJsonTexts(path);
    }

    /// <summary>
    /// Adds json texts from file provider and sub path
    /// </summary>
    /// <param name="registry">The text registry</param>
    /// <param name="provider">File provider</param>
    /// <param name="subpath">Sub path</param>
    /// <param name="recursive">True to recursively scan (default true)</param>
    /// <returns>The text registry</returns>
    /// <exception cref="ArgumentNullException">registry, provider or sub path is null</exception>
    public static ILocalTextRegistry AddJsonTexts(this ILocalTextRegistry registry, IFileProvider provider, string subpath, bool recursive = true)
    {
        ArgumentNullException.ThrowIfNull(registry);

        ArgumentNullException.ThrowIfNull(provider);

        ArgumentNullException.ThrowIfNull(subpath);

        var contents = provider.GetDirectoryContents(subpath);
        if (contents is null || !contents.Exists)
            return registry;

        foreach (var entry in contents.OrderBy(x => x.Name, StringComparer.InvariantCultureIgnoreCase))
        {
            if (entry.IsDirectory)
            {
                if (recursive)
                    AddJsonTexts(registry, provider, Path.Combine(subpath, entry.Name), recursive);
                continue;
            }

            if (!entry.Name.EndsWith(".json", StringComparison.OrdinalIgnoreCase))
                continue;

            var langID = JsonLocalTextRegistration.ParseLanguageIdFromPath(entry.Name);
            if (langID is null)
                continue;

            string? json = ReadText(entry).TrimToNull();
            if (json is null)
                continue;
            Dictionary<string, object>? texts;
            try
            {
                texts = JSON.Parse<Dictionary<string, object>>(json);
            }
            catch (JsonException ex)
            {
                throw new InvalidOperationException($"Failed to parse JSON text file: {Path.Combine(subpath, entry.Name)}", ex);
            }

            if (texts is null)
                continue;

            JsonLocalTextRegistration.AddFromNestedDictionary(texts, "", langID, registry);
        }

        return registry;
    }

    private static string ReadText(IFileInfo file)
    {
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                using var stream = file.CreateReadStream();
                using var reader = new StreamReader(stream);
                return reader.ReadToEnd();
            }
            // Windows doesn't open a file at the moment it is replaced, e.g. when somebody saves a translation
            catch (IOException ex) when (attempt < 20 && ex is not (FileNotFoundException or DirectoryNotFoundException))
            {
                Thread.Sleep(Math.Min(5 * attempt, 50));
            }
        }
    }
}