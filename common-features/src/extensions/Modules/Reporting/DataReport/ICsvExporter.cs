using System.Collections;

namespace Serenity.Reporting;

/// <summary>
/// Exports data to CSV, with the values in a form that does not depend on a culture: dates as yyyy-MM-dd, date
/// and times as ISO 8601, and numbers with a dot.
/// </summary>
public interface ICsvExporter
{
    /// <summary>
    /// Exports data with the given columns to CSV.
    /// </summary>
    /// <param name="data">The data, rows, dictionaries or other objects.</param>
    /// <param name="columns">The columns, whose decorators are applied to their values.</param>
    /// <param name="options">The options, or null for the defaults.</param>
    /// <returns>The CSV file, in UTF-8.</returns>
    byte[] Export(IEnumerable data, IEnumerable<ReportColumn> columns, CsvExportOptions? options = null);
}
