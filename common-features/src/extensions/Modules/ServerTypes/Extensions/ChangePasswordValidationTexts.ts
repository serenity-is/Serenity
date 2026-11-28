import { proxyTexts } from "@serenity-is/corelib";

export const ChangePasswordValidationTexts: {
    asKey(): typeof ChangePasswordValidationTexts;
    asTry(): typeof ChangePasswordValidationTexts;
    readonly InvalidResetToken: string;
    readonly MinRequiredPasswordLength: string;
    readonly PasswordConfirmMismatch: string;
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
        readonly UserNotHeld: string;
        readonly UserSuperAdmin: string;
    };
    readonly TooManyRequests: string;
} = /*#__PURE__*/ proxyTexts({}, 'Validation.', {
    PermissionGrant: {}
}) as any;