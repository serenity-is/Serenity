namespace Serenity.Reporting;

/// <summary>
/// Marks a class as a report.
/// </summary>
/// <remarks>
/// Initializes a new instance of the attribute.
/// </remarks>
/// <param name="reportKey">The report key. If not passed
/// it is calculated from the class name.</param>
[AttributeUsage(AttributeTargets.Class, AllowMultiple = false)]
public class ReportAttribute(string? reportKey = null) : Attribute
{
    /// <summary>
    /// Gets the report key.
    /// </summary>
    public string? ReportKey { get; private set; } = reportKey;

    /// <summary>
    /// Gets or sets the order of the report in its category, for a page that lists reports in groups.
    /// </summary>
    public int Order { get; set; }

    /// <summary>
    /// Gets or sets whether the report is left out of the lists of reports, e.g. of a reports page, as it is run from
    /// somewhere else, such as the minutes of a meeting from the page of the meeting. It still runs by its key.
    /// </summary>
    public bool Unlisted { get; set; }

    /// <summary>
    /// Gets or sets the permission a user needs to schedule the report, e.g. to be sent by email, where the application has
    /// such a feature, like the scheduled reports of StartSharp. It is besides the permission to run the report, and the
    /// general one to schedule reports. Null, the default, means that no other permission is needed.
    /// </summary>
    public string? SchedulePermission { get; set; }
}