namespace Serenity.Extensions;

/// <summary>
/// The exception thrown for a template of an email that has errors, or that fails when it is rendered.
/// </summary>
public class EmailTemplateException : Exception
{
    /// <summary>Creates an instance.</summary>
    public EmailTemplateException()
    {
    }

    /// <summary>Creates an instance with a message.</summary>
    /// <param name="message">The message.</param>
    public EmailTemplateException(string message) : base(message)
    {
    }

    /// <summary>Creates an instance with a message and the exception that caused it.</summary>
    /// <param name="message">The message.</param>
    /// <param name="innerException">The exception that caused it.</param>
    public EmailTemplateException(string message, Exception innerException) : base(message, innerException)
    {
    }
}
