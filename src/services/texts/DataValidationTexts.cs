namespace Serenity.Services;

[NestedLocalTexts(Prefix = "Validation.")]
public static partial class DataValidationTexts
{
    public static readonly LocalText ArgumentIsNull = "Argument {0} is null!";
    public static readonly LocalText ArgumentOutOfRange = "Argument {0} is out of range!";
    public static readonly LocalText Recaptcha = "Please confirm that you are not a robot!";
    public static readonly LocalText EntityForeignKeyViolation = "You must first delete related {0} records before deleting this one!";
    public static readonly LocalText EntityHasDeletedParent = "Restore the parent record before performing this operation!";
    public static readonly LocalText EntityIsNotActive = "Can't operate on a deleted {0} record!";
    public static readonly LocalText EntityNotFound = "Record not found. It may have been deleted, or you may lack the required permissions!";
    public static readonly LocalText ConcurrencyConflict = "This record was modified by another user since you loaded it. Please reload and try again!";
    public static readonly LocalText EntityReadAccessViolation = "You don't have permission to view the {0} record with key {1}!";
    public static readonly LocalText EntityWriteAccessViolation = "You don't have permission to update the {0} record with key {1}!";
    public static readonly LocalText FieldIsReadOnly = "{0} field is read only!";
    public static readonly LocalText FieldIsRequired = "{0} field is required!";
    public static readonly LocalText FieldInvalidValue = "Invalid value {0} for field {1}!";
    public static readonly LocalText FieldInvalidDateRange = "{0} field value can't be after date {1}!";
    public static readonly LocalText RequestIsNull = "Request is null!";
    public static readonly LocalText UnexpectedError = "An unexpected error has occurred!";
}