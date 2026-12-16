namespace Serenity.Web;

[NestedLocalTexts(Prefix = "Validation.")]
public static class FormValidationTexts
{
    public static readonly LocalText CaptchaMismatch = "The code you entered is incorrect. If you can't read the characters clearly, click the image to generate a new code.";
    public static readonly LocalText DayHourAndMin = "Please enter a valid duration (e.g. 2.15:30).";
    public static readonly LocalText Compare = "Please enter the same value again.";
    public static readonly LocalText DateInvalid = "Please enter a valid date.";
    public static readonly LocalText Decimal = "Please enter a valid decimal value.";
    public static readonly LocalText Digits = "Please only use digits 0-9.";
    public static readonly LocalText Email = "Please enter a valid email address.";
    public static readonly LocalText EmailMultiple = "Please enter a valid email address (if more than one, use ';' as separator)";
    public static readonly LocalText EmailExists = "This email address is already registered. If you've forgotten your password, use the Forgot Password form.";
    public static readonly LocalText HourAndMin = "Please enter a valid time (e.g. 15:30).";
    public static readonly LocalText IncorrectPassword = "Incorrect password. Please try again.";
    public static readonly LocalText Integer = "Please enter a valid integer value.";
    public static readonly LocalText Invalid = "Please enter a valid value.";
    public static readonly LocalText Int64 = "Please enter a valid 64-bit integer value.";
    public static readonly LocalText MaxLength = "Please enter no more than {0} characters.";
    public static readonly LocalText MinLength = "Please enter no less than {0} characters.";
    public static readonly LocalText PasswordConfirm = "Passwords entered don't match.";
    public static readonly LocalText Pattern = "Please enter a value in the expected format.";
    public static readonly LocalText Required = "This field is required.";
    public static readonly LocalText Range = "Please enter a value between {0} and {1}.";
    public static readonly LocalText RangeLength = "Please enter a value between {0} and {1} characters long.";
    public static readonly LocalText Url = "Please enter a valid URL (e.g. https://www.example.com).";
    public static readonly LocalText Username = "Please enter a valid username.";
    public static readonly LocalText UsernameExists = "This username is already taken. Please choose another.";
    public static readonly LocalText Xss = "Invalid value! (don't use '<' and '&')";
    public static readonly LocalText InvalidFormMessage = "Please correct the missing or invalid entries highlighted in red before submitting the form.";
    public static readonly LocalText UniqueConstraint = "Another record with the same '{0}' value(s) exists!";
    public static readonly LocalText MinDate = "Please enter a date on or after '{0}'.";
    public static readonly LocalText MaxDate = "Please enter a date on or before '{0}'.";
}