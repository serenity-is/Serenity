import { proxyTexts } from "@serenity-is/corelib";

export const UserPreferenceTexts: {
    asKey(): typeof UserPreferenceTexts;
    asTry(): typeof UserPreferenceTexts;
    readonly TooMany: string;
    readonly ValueTooLong: string;
} = /*#__PURE__*/ proxyTexts({}, 'Validation.UserPreference.', {}) as any;