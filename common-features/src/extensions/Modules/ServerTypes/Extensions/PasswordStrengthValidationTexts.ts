import { proxyTexts } from "@serenity-is/corelib";

export const PasswordStrengthValidationTexts: {
    asKey(): typeof PasswordStrengthValidationTexts;
    asTry(): typeof PasswordStrengthValidationTexts;
    readonly InvalidResetToken: string;
    readonly MinRequiredPasswordLength: string;
    readonly PasswordConfirmMismatch: string;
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
        readonly UserNotHeld: string;
        readonly UserSuperAdmin: string;
    };
    readonly TooManyRequests: string;
} = /*#__PURE__*/ proxyTexts({}, 'Validation.', {
    PermissionGrant: {}
}) as any;