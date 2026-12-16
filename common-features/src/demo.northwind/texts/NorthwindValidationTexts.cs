namespace Serenity.Demo.Northwind;

[NestedLocalTexts(Prefix = "Validation.")]
public static class NorthwindValidationTexts
{
    public static readonly LocalText NorthwindPhone = "Enter a phone number in the format '(503) 555-9831'.";
    public static readonly LocalText NorthwindPhoneMultiple = "Enter phone numbers in the format '(503) 555-9831'. " +
        "Separate multiple numbers with commas or semicolons.";
}