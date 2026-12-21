import { proxyTexts } from "@serenity-is/corelib";

export const PasswordStrengthIndicatorTexts: {
    asKey(): typeof PasswordStrengthIndicatorTexts;
    asTry(): typeof PasswordStrengthIndicatorTexts;
    readonly Confirmed: string;
    readonly Digit: string;
    readonly Fair: string;
    readonly Good: string;
    readonly Lowercase: string;
    readonly MinLength: string;
    readonly RuleMet: string;
    readonly RuleNotMet: string;
    readonly Rules: string;
    readonly Strength: string;
    readonly Strong: string;
    readonly Symbol: string;
    readonly Uppercase: string;
    readonly Weak: string;
} = /*#__PURE__*/ proxyTexts({}, 'Controls.PasswordStrength.', {}) as any;