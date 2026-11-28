import { proxyTexts } from "@serenity-is/corelib";

export const AccessDeniedViewTexts: {
    asKey(): typeof AccessDeniedViewTexts;
    asTry(): typeof AccessDeniedViewTexts;
    readonly ClickToChangeUser: string;
    readonly ClickToLogin: string;
    readonly LackPermissions: string;
    readonly NotLoggedIn: string;
    readonly PageTitle: string;
} = /*#__PURE__*/ proxyTexts({}, 'Site.AccessDenied.', {}) as any;