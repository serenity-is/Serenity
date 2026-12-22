import { proxyTexts } from "@serenity-is/corelib";

export const SiteFormTexts: {
    asKey(): typeof SiteFormTexts;
    asTry(): typeof SiteFormTexts;
    Membership: {
        asKey(): typeof SiteFormTexts.Membership;
        asTry(): typeof SiteFormTexts.Membership;
        Login: {
            asKey(): typeof SiteFormTexts.Membership.Login;
            asTry(): typeof SiteFormTexts.Membership.Login;
            readonly ForgotPassword: string;
            readonly LoginToYourAccount: string;
            readonly RememberMe: string;
            readonly SignInButton: string;
            readonly SignUpButton: string;
        };
        SignUp: {
            asKey(): typeof SiteFormTexts.Membership.SignUp;
            asTry(): typeof SiteFormTexts.Membership.SignUp;
            readonly ActivateEmailButton: string;
            readonly ActivateEmailExpires: string;
            readonly ActivateEmailGreeting: string;
            readonly ActivateEmailIgnore: string;
            readonly ActivateEmailIntro: string;
            readonly ActivateEmailSubject: string;
            readonly ActivateWithPassword: string;
            readonly ActivationCompleteMessage: string;
            readonly ConfirmEmail: string;
            readonly ConfirmPassword: string;
            readonly DisplayName: string;
            readonly Email: string;
            readonly FormInfo: string;
            readonly FormTitle: string;
            readonly Password: string;
            readonly SubmitButton: string;
            readonly Success: string;
        };
    };
    readonly SiteTitle: string;
} = /*#__PURE__*/ proxyTexts({}, 'Forms.', {
    Membership: {
        Login: {},
        SignUp: {}
    }
}) as any;