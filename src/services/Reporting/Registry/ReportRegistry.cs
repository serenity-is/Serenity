namespace Serenity.Reporting;

/// <summary>
/// Default report registry implementation
/// </summary>
/// <remarks>
/// Initializes a new instance of the class.
/// </remarks>
/// <param name="typeSource">The type source to search report types in</param>
/// <param name="permissions">Permission service</param>
/// <param name="localizer">Text localizer</param>
/// <exception cref="ArgumentNullException"><paramref name="typeSource"/>, <paramref name="permissions"/> or <paramref name="localizer"/> is <c>null</c>.</exception>
public class ReportRegistry(ITypeSource typeSource, IPermissionService permissions, ITextLocalizer localizer) : IReportRegistry
{
    private Dictionary<string, Report>? reportByKey;
    private volatile Dictionary<string, List<Report>>? reportsByCategory;
    private readonly IEnumerable<Type> types = (typeSource ?? throw new ArgumentNullException(nameof(typeSource)))
            .GetTypesWithAttribute(typeof(ReportAttribute));
    private readonly IPermissionService permissions = permissions ?? throw new ArgumentNullException(nameof(permissions));
    private readonly ITextLocalizer localizer = localizer ?? throw new ArgumentNullException(nameof(localizer));
    private readonly ITypeSource typeSource = typeSource;
    private Dictionary<string, ReportCategoryAttribute>? categoryAttributes;

    /// <summary>
    /// Gets report key for the report type by looking at its ReportAttribute,
    /// returning type full name if it does not have a report key or the attribute.
    /// </summary>
    /// <param name="type">The report type</param>
    public static string GetReportKey(Type type)
    {
        var attr = type.GetCustomAttribute<ReportAttribute>(inherit: false);
        if (attr == null || string.IsNullOrEmpty(attr.ReportKey))
            return type.FullName!;

        return attr.ReportKey;
    }

    /// <summary>
    /// Gets a function that localizes the text of an attribute each time, as the registry is shared by all users, who can
    /// have different languages, and the texts can be changed while the application is running.
    /// </summary>
    private static Func<string?> GetTextGetter(Attribute attribute, string? value, ITextLocalizer localizer)
    {
        var resolved = LocalText.ResolveFromAttribute(attribute, value, defaultKey: null);
        return resolved.Key is string key ?
            () => localizer.TryGet(key) ?? resolved.Text ?? key :
            () => resolved.Text;
    }

    private static Category GetReportCategory(Type type, ITextLocalizer localizer)
    {
        var attrs = type.GetCustomAttributes(typeof(CategoryAttribute), false);
        if (attrs.Length == 1)
        {
            var attr = (CategoryAttribute)attrs[0];
            var key = attr.Category ?? string.Empty;

            if (attr is IHasTextKey)
            {
                var getTitle = GetTextGetter(attr, attr.Category, localizer);
                return new Category(key, () => getTitle() ?? string.Empty);
            }

            return new Category(key, () => GetReportCategoryTitle(key, localizer));
        }

        return new Category(string.Empty, string.Empty);
    }

    /// <summary>
    /// Gets category title for a category key
    /// </summary>
    /// <param name="key">The category key.</param>
    /// <param name="localizer">Text localizer</param>
    public static string GetReportCategoryTitle(string key, ITextLocalizer localizer)
    {
        var title = localizer?.TryGet("Report.Category." + key.Replace("/", "."));
        if (title == null)
        {
            key ??= "";
            var idx = key.LastIndexOf('/');
            if (idx >= 0 && idx < key.Length - 1)
                key = key[(idx + 1)..];
            return key;
        }

        return title;
    }

    private void EnsureTypes()
    {
        if (reportsByCategory != null)
            return;

        var reportByKeyNew = new Dictionary<string, Report>();
        var reportsByCategoryNew = new Dictionary<string, List<Report>>();

        foreach (var type in types)
        {
            var attr = type.GetCustomAttribute<ReportAttribute>(inherit: false);
            // reports without a ReportAttribute should not be executed for security reasons
            if (attr == null)
                continue;

            var report = new Report(type, localizer);
            var key = report.Key.TrimToNull() ?? type.FullName;

            reportByKeyNew[key!] = report;

            var category = report.Category!.Key;

            if (!reportsByCategoryNew.TryGetValue(category, out List<Report>? reports))
            {
                reports = [];
                reportsByCategoryNew[category] = reports;
            }

            reports.Add(report);
        }

        // last, as another request takes it as the sign that both are ready
        reportByKey = reportByKeyNew;
        reportsByCategory = reportsByCategoryNew;
    }

    /// <summary>
    /// Gets the permission required to use the report. The ones without a <see cref="RequiredPermissionAttribute"/> are
    /// for all signed-in users. A report for everybody should have <c>[RequiredPermission("*")]</c>.
    /// </summary>
    private static string GetRequiredPermission(Report report)
    {
        return report.Permission ?? SpecialPermissionKeys.LoggedIn;
    }

    /// <inheritdoc/>
    public bool HasAvailableReportsInCategory(string categoryKey)
    {
        EnsureTypes();

        return GetReportsInCategory(categoryKey).Any();
    }

    /// <inheritdoc/>
    public IEnumerable<Report> GetAvailableReportsInCategory(string categoryKey)
    {
        EnsureTypes();

        return [.. GetReportsInCategory(categoryKey).OrderBy(x => x.Title ?? "")];
    }

    /// <summary>
    /// Gets the listed reports of a category and its subcategories that the current user can use, or the ones of all
    /// categories if the key is empty. "Northwind" doesn't include "NorthwindPro".
    /// </summary>
    private IEnumerable<Report> GetReportsInCategory(string? categoryKey)
    {
        var prefix = string.IsNullOrEmpty(categoryKey) ? "" : categoryKey.TrimEnd('/') + "/";

        return reportsByCategory!
            .Where(x => (x.Key + "/").StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
            .SelectMany(x => x.Value)
            .Where(x => !x.Unlisted && permissions.HasPermission(GetRequiredPermission(x)));
    }

    /// <summary>
    /// Returns report with the report key,
    /// optionally validating its permissions.
    /// </summary>
    /// <param name="reportKey">Report key</param>
    /// <param name="validatePermission">Validate permission. Default true.</param>
    /// <exception cref="ArgumentNullException"><paramref name="reportKey"/> is <c>null</c> or empty.</exception>
    public Report? GetReport(string reportKey, bool validatePermission = true)
    {
        if (string.IsNullOrEmpty(reportKey))
            throw new ArgumentNullException(nameof(reportKey));

        EnsureTypes();

        if (reportByKey!.TryGetValue(reportKey, out Report? report))
        {
            if (validatePermission)
                permissions.ValidatePermission(GetRequiredPermission(report), localizer);

            return report;
        }

        return null;
    }

    /// <inheritdoc/>
    public Category GetCategory(string categoryKey)
    {
        ArgumentNullException.ThrowIfNull(categoryKey);

        categoryAttributes ??= typeSource.GetAssemblyAttributes<ReportCategoryAttribute>()
            .GroupBy(x => x.Key, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(x => x.Key, x => x.First(), StringComparer.OrdinalIgnoreCase);

        categoryAttributes.TryGetValue(categoryKey, out var attr);

        var textKey = "Report.Category." + categoryKey.Replace("/", ".");
        var title = localizer.TryGet(textKey) ?? attr?.Title ?? GetReportCategoryTitle(categoryKey, localizer);
        var description = localizer.TryGet(textKey + ".Description") ?? attr?.Description;

        return new Category(categoryKey, title)
        {
            Description = description,
            IconClass = attr?.IconClass,
            Order = attr?.Order ?? 0
        };
    }

    /// <summary>
    /// Metadata for a registered report.
    /// </summary>
    public class Report
    {
        private readonly Func<string?>? getTitle;
        private readonly Func<string?>? getDescription;

        /// <summary>
        /// Gets the type of the report.
        /// </summary>
        public Type Type { get; }

        /// <summary>
        /// Gets the report key.
        /// </summary>
        public string Key { get; private set; }

        /// <summary>
        /// Gets the report permission, from the <see cref="RequiredPermissionAttribute"/> of the report or its base
        /// class. When it is null, all signed-in users can use the report.
        /// </summary>
        public string? Permission { get; private set; }

        /// <summary>
        /// Gets the report title in the current language.
        /// </summary>
        public string? Title => getTitle?.Invoke();

        /// <summary>
        /// Gets the category.
        /// </summary>
        public Category? Category { get; private set; }

        /// <summary>
        /// Gets the description of the report in the current language, from its <see cref="DescriptionAttribute"/>.
        /// </summary>
        public string? Description => getDescription?.Invoke();

        /// <summary>
        /// Gets the icon class of the report, from its <see cref="IconClassAttribute"/>.
        /// </summary>
        public string? IconClass { get; private set; }

        /// <summary>
        /// Gets the order of the report in its category, from its <see cref="ReportAttribute"/>.
        /// </summary>
        public int Order { get; private set; }

        /// <summary>
        /// Gets whether the report is left out of the lists of reports, from its <see cref="ReportAttribute"/>. It is
        /// still found by its key.
        /// </summary>
        public bool Unlisted { get; private set; }

        /// <summary>
        /// Gets the permission a user needs to schedule the report, from its <see cref="ReportAttribute"/>, or null if
        /// it has none of its own.
        /// </summary>
        public string? SchedulePermission { get; private set; }

        /// <summary>
        /// Initializes a new instance of the class.
        /// </summary>
        /// <param name="type">Report type</param>
        /// <param name="localizer">Text localizer</param>
        /// <exception cref="ArgumentNullException"><paramref name="type"/> is <c>null</c>.</exception>
        public Report(Type type, ITextLocalizer localizer)
        {
            Type = type ?? throw new ArgumentNullException(nameof(type));

            Key = GetReportKey(type);

            var attr = type.GetCustomAttributes(typeof(DisplayNameAttribute), false);
            if (attr.Length == 1)
            {
                var displayName = (DisplayNameAttribute)attr[0];
                getTitle = GetTextGetter(displayName, displayName.DisplayName, localizer);
            }

            Category = GetReportCategory(type, localizer);

            var descriptionAttr = type.GetCustomAttribute<DescriptionAttribute>(inherit: false);
            if (descriptionAttr != null)
                getDescription = GetTextGetter(descriptionAttr, descriptionAttr.Description, localizer);

            IconClass = type.GetCustomAttribute<IconClassAttribute>(inherit: false)?.Value;
            var reportAttr = type.GetCustomAttribute<ReportAttribute>(inherit: false);
            Order = reportAttr?.Order ?? 0;
            Unlisted = reportAttr?.Unlisted ?? false;
            SchedulePermission = reportAttr?.SchedulePermission;

            Permission = type.GetCustomAttribute<RequiredPermissionAttribute>(inherit: true)?.Permission;
        }
    }

    /// <summary>
    /// Model for a report category.
    /// </summary>
    /// <remarks>
    /// Initializes a new instance of the class.
    /// </remarks>
    /// <param name="key">Category key</param>
    /// <param name="title">Category title</param>
    public class Category(string key, string title)
    {
        private readonly Func<string>? getTitle;

        /// <summary>
        /// Initializes a new instance of the class with a title that is localized each time it is read.
        /// </summary>
        internal Category(string key, Func<string> getTitle) : this(key, title: "")
        {
            this.getTitle = getTitle;
        }

        /// <summary>
        /// Gets the key for the category.
        /// </summary>
        public string Key { get; private set; } = key;

        /// <summary>
        /// Gets the category title.
        /// </summary>
        public string Title => getTitle?.Invoke() ?? title;

        /// <summary>
        /// Gets the description of the category, from its <see cref="ReportCategoryAttribute"/>.
        /// </summary>
        public string? Description { get; init; }

        /// <summary>
        /// Gets the icon class of the category, from its <see cref="ReportCategoryAttribute"/>.
        /// </summary>
        public string? IconClass { get; init; }

        /// <summary>
        /// Gets the order of the category among its siblings, from its <see cref="ReportCategoryAttribute"/>.
        /// </summary>
        public int Order { get; init; }
    }
}