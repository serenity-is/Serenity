import { proxyTexts } from "@serenity-is/corelib";

export const AccountSetupTexts: {
    asKey(): typeof AccountSetupTexts;
    asTry(): typeof AccountSetupTexts;
    readonly PasswordChangeRequired: string;
    readonly PasswordChangeRequiredHint: string;
    readonly PasswordChangeRequiredTitle: string;
} = /*#__PURE__*/ proxyTexts({}, 'Forms.Membership.AccountSetup.', {}) as any;