import { proxyTexts } from "@serenity-is/corelib";

export const MembershipValidationTexts: {
    asKey(): typeof MembershipValidationTexts;
    asTry(): typeof MembershipValidationTexts;
    readonly AuthenticationError: string;
    readonly CurrentPasswordMismatch: string;
    readonly EmailConfirm: string;
    readonly EmailInUse: string;
    readonly InvalidActivateToken: string;
    readonly InvalidResetToken: string;
    readonly MinRequiredPasswordLength: string;
    readonly PasswordConfirmMismatch: string;
} = /*#__PURE__*/ proxyTexts({}, 'Validation.', {}) as any;