using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Serenity.Extensions.DependencyInjection;

namespace Serene;

public partial class Startup
{
    public Startup(IConfiguration configuration, IWebHostEnvironment hostEnvironment)
    {
        Configuration = configuration;
        HostEnvironment = hostEnvironment;
        RegisterDataProviders();
    }

    public IConfiguration Configuration { get; }
    public IWebHostEnvironment HostEnvironment { get; }

    public void ConfigureServices(IServiceCollection services)
    {
        services.AddApplicationPartsFeatureToggles(Configuration, disableUnknown: true);
        services.AddApplicationPartsTypeSource();
        services.ConfigureSections(Configuration);

        // the ForwardedHeaders section, e.g. the known proxies (like a CDN) to accept the forwarded headers from
        services.AddForwardedHeadersSettings();

        services.Configure<RequestLocalizationOptions>(options =>
        {
            options.SupportedUICultures = AppServices.UserCultureProvider.SupportedCultures;
            options.SupportedCultures = AppServices.UserCultureProvider.SupportedCultures;
            options.RequestCultureProviders.Insert(Math.Max(options.RequestCultureProviders.Count - 1, 0),
                new AppServices.UserCultureProvider()); // insert it before AcceptLanguage header provider
        });

        var dpBuilder = services.AddDataProtection();
        if (Configuration["DataProtection:FolderPath"] is string { Length: > 0 } dpFolder)
        {
            var dpDirInfo = new System.IO.DirectoryInfo(System.IO.Path.Combine(HostEnvironment.ContentRootPath, dpFolder));
            if (!dpDirInfo.Exists)
                dpDirInfo.Create();
            dpBuilder.PersistKeysToFileSystem(dpDirInfo);
        }

        services.AddAntiforgery(options =>
        {
            options.HeaderName = "X-CSRF-TOKEN";
            options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
        });
        services.AddAccountRateLimiter();
        services.Configure<JsonOptions>(options => JSON.Defaults.Populate(options.JsonSerializerOptions));
        services.Configure<UserEntityOptions>(options => options.RowType = typeof(Administration.UserRow));

        services.AddControllersWithViews(options =>
        {
            options.Filters.Add<AutoValidateAntiforgeryIgnoreBearerAttribute>();
            options.Filters.Add<AntiforgeryCookieResultFilterAttribute>();
        });
        services.AddServiceEndpointConventions();

        services.AddAuthentication(o =>
        {
            o.DefaultScheme = CookieAuthenticationDefaults.AuthenticationScheme;
            o.DefaultAuthenticateScheme = CookieAuthenticationDefaults.AuthenticationScheme;
            o.DefaultChallengeScheme = CookieAuthenticationDefaults.AuthenticationScheme;
        }).AddCookie(o =>
        {
            o.Cookie.Name = ".AspNetAuth";
            o.LoginPath = new PathString("/Account/Login/");
            o.AccessDeniedPath = new PathString("/Account/AccessDenied");
            o.ExpireTimeSpan = TimeSpan.FromMinutes(30);
            o.SlidingExpiration = true;
        });
        // signs out a user who is deactivated, deleted or renamed, as the cookie would work until it expires otherwise
        services.AddSignInCookieValidation();

        services.AddLogging(loggingBuilder =>
        {
            loggingBuilder.AddConfiguration(Configuration.GetSection("Logging"));
            loggingBuilder.AddConsole();
            loggingBuilder.AddDebug();
        });

        services.AddSingleton<IDataMigrations, AppServices.DataMigrations>();
        services.AddSingleton<INavigationModelFactory, AppServices.NavigationModelFactory>();
        services.AddSingleton<IPermissionService, AppServices.PermissionService>();
        services.AddSingleton<IPermissionKeyLister, AppServices.PermissionKeyLister>();
        services.AddRoleListService<AppServices.RoleListService>();
        services.AddSingleton<IRolePermissionService, AppServices.RolePermissionService>();
        services.AddSingleton<IUserPasswordValidator, AppServices.UserPasswordValidator>();
        services.AddSingleton<IPasswordChangePolicy, AppServices.DirectoryPasswordChangePolicy>();
        services.AddUserListService<AppServices.UserListService>();
        services.AddUserProvider<AppServices.UserAccessor, AppServices.UserRetrieveService>();

        services.AddClamAVUploadScanner()
            .AddSingleton<IImageProcessor, SkiaSharpImageProcessor>()
            .AddUploadStorage();
        services.AddDynamicScripts()
            .AddCssAndScriptBundling();
        services.AddEmailSender();
        services.AddElevationHandler();
        // keeps a user who must change the password, e.g. an admin with the default one, to the page that does it
        services.AddAccountSetup();
        services.AddHttpContextItemsAccessor();
        services.AddLocalTextInitializer();
        // saves the passwords with slow hashes, which UserPasswordValidator checks, see "Membership:PasswordHashIterations"
        services.AddPasswordHashing();
        services.AddPasswordStrengthValidator();
        services.AddReporting();
        services.AddListExport();
        services.AddServiceHandlers();
    }

    // This method gets called by the runtime. Use this method to configure the HTTP request pipeline.
    public void Configure(IApplicationBuilder app, IWebHostEnvironment env)
    {
        RowFieldsProvider.SetDefaultFrom(app.ApplicationServices);
        app.InitializeLocalTexts();
        app.UseNodeScriptRunner();
        app.UseRequestLocalization();

        if (Configuration.GetValue<bool>("UseForwardedHeaders"))
            app.UseForwardedHeaders();

        if (env.IsDevelopment())
        {
            app.UseDeveloperExceptionPage();
        }
        else
        {
            app.UseExceptionHandler("/Home/Error");
            app.UseHsts();
        }

        app.Use(async (context, next) =>
        {
            context.Response.Headers.XFrameOptions = "SAMEORIGIN";
            context.Response.Headers.XContentTypeOptions = "nosniff";
            await next();
        });

        app.UseHttpsRedirection();
        app.UseEsmAccessControl();
        app.UseStaticFiles(new StaticFileOptions
        {
            FileProvider = new PreCompressedFileProvider(env.WebRootFileProvider,
                app.ApplicationServices.GetRequiredService<IHttpContextAccessor>())
        });

        app.UseRouting();
        app.UseRateLimiter();
        app.UseAuthentication();
        app.UseAuthorization();

        app.UseDynamicScripts();

        app.UseEndpoints(endpoints => {
            endpoints.MapControllers();
        });

        app.ApplicationServices.GetRequiredService<IDataMigrations>().Initialize();
        AppServices.DefaultPassword.WarnIfInUse(app.ApplicationServices);
    }

    public static void RegisterDataProviders()
    {
        DbProviderFactories.RegisterFactory("System.Data.SqlClient", SqlClientFactory.Instance);
        DbProviderFactories.RegisterFactory("Microsoft.Data.SqlClient", SqlClientFactory.Instance);
        DbProviderFactories.RegisterFactory("Microsoft.Data.Sqlite", Microsoft.Data.Sqlite.SqliteFactory.Instance);

        // to enable FIREBIRD: add FirebirdSql.Data.FirebirdClient reference, set connections, and uncomment line below
        // DbProviderFactories.RegisterFactory("FirebirdSql.Data.FirebirdClient", FirebirdSql.Data.FirebirdClient.FirebirdClientFactory.Instance);

        // to enable MYSQL: add MySqlConnector reference, set connections, and uncomment line below
        // DbProviderFactories.RegisterFactory("MySqlConnector", MySqlConnector.MySqlConnectorFactory.Instance);

        // to enable POSTGRES: add Npgsql reference, set connections, and uncomment line below
        // DbProviderFactories.RegisterFactory("Npgsql", Npgsql.NpgsqlFactory.Instance);
    }
}
