import { proxyTexts } from "@serenity-is/corelib";

export const UserPermissionDialogTexts: {
    asKey(): typeof UserPermissionDialogTexts;
    asTry(): typeof UserPermissionDialogTexts;
    readonly DialogTitle: string;
    readonly Grant: string;
    readonly Permission: string;
    readonly Revoke: string;
    readonly SaveSuccess: string;
} = /*#__PURE__*/ proxyTexts({}, 'Site.UserPermissionDialog.', {}) as any;