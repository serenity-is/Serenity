import { proxyTexts } from "@serenity-is/corelib";

export const LoginFormTexts: {
    asKey(): typeof LoginFormTexts;
    asTry(): typeof LoginFormTexts;
    readonly ForgotPassword: string;
    readonly LoginToYourAccount: string;
    readonly RememberMe: string;
    readonly SignInButton: string;
    readonly SignUpButton: string;
} = /*#__PURE__*/ proxyTexts({}, 'Forms.Membership.Login.', {}) as any;