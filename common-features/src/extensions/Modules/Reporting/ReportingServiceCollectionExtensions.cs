using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Serenity.Reporting;

namespace Serenity.Extensions.DependencyInjection;

/// <summary>
/// Contains extensions to register reporting services in Extensions
/// </summary>
public static class ReportingServiceCollectionExtensions
{
    /// <summary>
    /// Adds excel exporter
    /// </summary>
    /// <param name="services">The service collection.</param>
    public static void AddExcelExporter(this IServiceCollection services)
    {
        ArgumentNullException.ThrowIfNull(services);

        services.AddOptions<ExcelExportOptions>();
        services.TryAddSingleton<IDataReportExcelRenderer, DataReportExcelRenderer>();
        services.TryAddSingleton<IExcelExporter, ExcelExporter>();
    }

    /// <summary>
    /// Adds the CSV exporter.
    /// </summary>
    /// <param name="services">The service collection.</param>
    public static void AddCsvExporter(this IServiceCollection services)
    {
        ArgumentNullException.ThrowIfNull(services);

        services.TryAddSingleton<ICsvExporter, CsvExporter>();
    }

    /// <summary>
    /// Adds <see cref="ListExportFilter"/> to all the actions, which turns a List call into an Excel or CSV file
    /// when its request asks for it, see the filter. Also adds the Excel and CSV exporters.
    /// </summary>
    /// <param name="services">The service collection.</param>
    public static void AddListExport(this IServiceCollection services)
    {
        ArgumentNullException.ThrowIfNull(services);

        services.AddExcelExporter();
        services.AddCsvExporter();
        services.AddOptions<ListExportOptions>();
        services.TryAddSingleton<ListExportColumnsTypes>();
        services.TryAddScoped<ListExportFilter>();
        services.Configure<MvcOptions>(options =>
        {
            if (!options.Filters.OfType<ServiceFilterAttribute>().Any(x => x.ServiceType == typeof(ListExportFilter)))
                options.Filters.AddService<ListExportFilter>(ListExportFilter.FilterOrder);
        });
    }

    /// <summary>
    /// Adds HTML to PDF rendering services.
    /// </summary>
    /// <param name="services">The service collection.</param>
    public static void AddHtmlToPdf(this IServiceCollection services)
    {
        ArgumentNullException.ThrowIfNull(services);

        services.TryAddSingleton<ISiteAbsoluteUrl, SiteAbsoluteUrl>();
        services.TryAddEnumerable(ServiceDescriptor.Singleton<Microsoft.Extensions.Hosting.IHostedService, SiteUrlStartupCheck>());
        services.TryAddSingleton<IHtmlReportCallbackUrlBuilder, HtmlReportCallbackUrlBuilder>();
        services.TryAddSingleton<IHtmlReportRenderUrlBuilder, HtmlReportCallbackUrlBuilder>();
        services.TryAddSingleton<IReportCallbackInterceptor, HtmlReportCallbackUrlInterceptor>();
        services.TryAddSingleton<IWKHtmlToPdfConverter, WKHtmlToPdfConverter>();
        services.TryAddSingleton<IHtmlToPdfConverter, WKHtmlToPdfConverter>();
        services.TryAddSingleton<IHtmlReportPdfRenderer, HtmlReportPdfRenderer>();
    }

    /// <summary>
    /// Adds reporting services, including the report registry, factory, renderer, and tree.
    /// </summary>
    /// <param name="services">The service collection.</param>
    public static void AddReporting(this IServiceCollection services)
    {
        services.TryAddSingleton<IReportRegistry, ReportRegistry>();
        services.TryAddSingleton<IReportRetrieveHandler, DefaultReportRetrieveHandler>();
        services.TryAddSingleton<IReportTreeFactory, DefaultReportTreeFactory>();
        services.TryAddSingleton<IReportFactory, DefaultReportFactory>();
        services.TryAddSingleton<IReportRenderer, DefaultReportRenderer>();
        services.AddExcelExporter();    
        services.AddHtmlToPdf();
    }
}