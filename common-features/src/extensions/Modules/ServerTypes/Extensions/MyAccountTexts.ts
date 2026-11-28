import { proxyTexts } from "@serenity-is/corelib";

export const MyAccountTexts: {
    asKey(): typeof MyAccountTexts;
    asTry(): typeof MyAccountTexts;
    readonly ChangePasswordDescription: string;
    readonly ChangePasswordRequired: string;
    readonly PasswordTitle: string;
    readonly SetPasswordDescription: string;
} = /*#__PURE__*/ proxyTexts({}, 'Forms.Membership.MyAccount.', {}) as any;