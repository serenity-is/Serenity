import { proxyTexts } from "@serenity-is/corelib";

export const PermissionGrantTexts: {
    asKey(): typeof PermissionGrantTexts;
    asTry(): typeof PermissionGrantTexts;
    readonly NotHeld: string;
    readonly NotListed: string;
    readonly SuperAdminOnly: string;
    readonly SuperAdminUsername: string;
    readonly UserNotHeld: string;
    readonly UserSuperAdmin: string;
} = /*#__PURE__*/ proxyTexts({}, 'Validation.PermissionGrant.', {}) as any;