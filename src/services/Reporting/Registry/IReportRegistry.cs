namespace Serenity.Reporting;

/// <summary>
/// Abstraction for the registry which holds and allows querying
/// list of available reports by their keys and categories.
/// </summary>
public interface IReportRegistry
{
    /// <summary>
    /// Gets all available reports in category, for example "Northwind".
    /// This only returns reports that current user has access to, by
    /// checking their permissions if any, and not the unlisted ones, see <see cref="ReportAttribute.Unlisted"/>.
    /// </summary>
    /// <param name="categoryKey">The category key.</param>
    /// <returns>The available reports in that category.</returns>
    IEnumerable<ReportRegistry.Report> GetAvailableReportsInCategory(string categoryKey);

    /// <summary>
    /// Gets a report by its key.
    /// </summary>
    /// <param name="reportKey">Report key</param>
    /// <param name="validatePermission">Should validate the permission for report before returning.</param>
    /// <returns>The report with the given key, or <c>null</c> if it is not found.</returns>
    ReportRegistry.Report? GetReport(string reportKey, bool validatePermission = true);

    /// <summary>
    /// Returns true if there are reports in the category passed.
    /// </summary>
    /// <param name="categoryKey">The category key.</param>
    bool HasAvailableReportsInCategory(string categoryKey);

    /// <summary>
    /// Gets a category with its title, and its description, icon and order from its <see cref="ReportCategoryAttribute"/>, if any.
    /// </summary>
    /// <param name="categoryKey">The category key, e.g. "Northwind/Sales".</param>
    ReportRegistry.Category GetCategory(string categoryKey) =>
        new(categoryKey, ReportRegistry.GetReportCategoryTitle(categoryKey, NullTextLocalizer.Instance));
}