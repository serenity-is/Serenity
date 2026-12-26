import { proxyTexts } from "@serenity-is/corelib";

export const PasswordStrengthValidationTexts: {
    asKey(): typeof PasswordStrengthValidationTexts;
    asTry(): typeof PasswordStrengthValidationTexts;
    readonly InvalidResetToken: string;
    ListExport: {
        asKey(): typeof PasswordStrengthValidationTexts.ListExport;
        asTry(): typeof PasswordStrengthValidationTexts.ListExport;
        readonly ColumnsOfAnotherList: string;
        readonly NoColumns: string;
        readonly NotAList: string;
        readonly NotAllowed: string;
        readonly TooManyExports: string;
        readonly TooManyRows: string;
        readonly UnknownColumn: string;
        readonly UnknownColumns: string;
        readonly UnknownFormat: string;
    };
    readonly MinRequiredPasswordLength: string;
    readonly NewPasswordSameAsOld: string;
    readonly PasswordConfirmMismatch: string;
    readonly PasswordManagedByDirectory: string;
    readonly PasswordStrengthRequireDigit: string;
    readonly PasswordStrengthRequireLowercase: string;
    readonly PasswordStrengthRequireNonAlphanumeric: string;
    readonly PasswordStrengthRequireUppercase: string;
    PermissionGrant: {
        asKey(): typeof PasswordStrengthValidationTexts.PermissionGrant;
        asTry(): typeof PasswordStrengthValidationTexts.PermissionGrant;
        readonly NotHeld: string;
        readonly NotListed: string;
        readonly SuperAdminOnly: string;
        readonly SuperAdminUsername: string;
        readonly UserNotHeld: string;
        readonly UserSuperAdmin: string;
    };
    readonly TooManyRequests: string;
    readonly UserPasswordNotChangeable: string;
    UserPreference: {
        asKey(): typeof PasswordStrengthValidationTexts.UserPreference;
        asTry(): typeof PasswordStrengthValidationTexts.UserPreference;
        readonly TooMany: string;
        readonly ValueTooLong: string;
    };
} = /*#__PURE__*/ proxyTexts({}, 'Validation.', {
    ListExport: {},
    PermissionGrant: {},
    UserPreference: {}
}) as any;