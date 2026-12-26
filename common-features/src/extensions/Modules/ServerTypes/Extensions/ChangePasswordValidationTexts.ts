import { proxyTexts } from "@serenity-is/corelib";

export const ChangePasswordValidationTexts: {
    asKey(): typeof ChangePasswordValidationTexts;
    asTry(): typeof ChangePasswordValidationTexts;
    readonly InvalidResetToken: string;
    ListExport: {
        asKey(): typeof ChangePasswordValidationTexts.ListExport;
        asTry(): typeof ChangePasswordValidationTexts.ListExport;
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
        asKey(): typeof ChangePasswordValidationTexts.PermissionGrant;
        asTry(): typeof ChangePasswordValidationTexts.PermissionGrant;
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
        asKey(): typeof ChangePasswordValidationTexts.UserPreference;
        asTry(): typeof ChangePasswordValidationTexts.UserPreference;
        readonly TooMany: string;
        readonly ValueTooLong: string;
    };
} = /*#__PURE__*/ proxyTexts({}, 'Validation.', {
    ListExport: {},
    PermissionGrant: {},
    UserPreference: {}
}) as any;