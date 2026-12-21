import { PasswordEditor, getRemoteDataAsync, stringFormat } from "@serenity-is/corelib";
import { PasswordStrengthRules } from "../../ServerTypes/Extensions/PasswordStrengthRules";
import { PasswordStrengthIndicatorTexts } from "../../ServerTypes/Extensions/PasswordStrengthIndicatorTexts";
import { PasswordStrengthValidationTexts } from "../../ServerTypes/Extensions/PasswordStrengthValidationTexts";

export async function getPasswordStrengthRules(): Promise<PasswordStrengthRules> {
    return await getRemoteDataAsync<PasswordStrengthRules>("PasswordStrengthRules");
}

/** A rule that the application has for passwords, see getPasswordRequirements. */
export interface PasswordRequirement {
    /** The rule in a few words, for a list, e.g. "At least 8 characters". */
    text: string;
    /** What a password that doesn't meet it is told, e.g. "The password must contain at least 8 characters.". */
    message: string;
    /** Whether a password meets it. */
    isMet: (password: string) => boolean;
}

/**
 * The rules that are on, in the order of a list. They are the ones that PasswordStrengthValidator checks at the server.
 * @param rules - The rules of the application, see getPasswordStrengthRules.
 */
export function getPasswordRequirements(rules: PasswordStrengthRules): PasswordRequirement[] {
    const texts = PasswordStrengthIndicatorTexts, messages = PasswordStrengthValidationTexts;
    const requirements: (PasswordRequirement | false)[] = [
        rules?.MinPasswordLength > 0 && {
            text: stringFormat(texts.MinLength, rules.MinPasswordLength),
            message: stringFormat(messages.MinRequiredPasswordLength, rules.MinPasswordLength),
            isMet: x => x.length >= rules.MinPasswordLength
        },
        rules?.RequireUppercase && {
            text: texts.Uppercase, message: messages.PasswordStrengthRequireUppercase, isMet: x => /\p{Lu}/u.test(x)
        },
        rules?.RequireLowercase && {
            text: texts.Lowercase, message: messages.PasswordStrengthRequireLowercase, isMet: x => /\p{Ll}/u.test(x)
        },
        rules?.RequireDigit && {
            text: texts.Digit, message: messages.PasswordStrengthRequireDigit, isMet: x => /[0-9]/.test(x)
        },
        rules?.RequireNonAlphanumeric && {
            text: texts.Symbol, message: messages.PasswordStrengthRequireNonAlphanumeric, isMet: x => /[^\s\p{L}\p{Nd}]/u.test(x)
        }
    ];
    return requirements.filter(Boolean) as PasswordRequirement[];
}

export function addPasswordStrengthValidation(passwordEditor: PasswordEditor, uniqueName?: string) {
    getPasswordStrengthRules().then(rules => {
        for (const requirement of getPasswordRequirements(rules)) {
            passwordEditor.addValidationRule(() => {
                if (!requirement.isMet(passwordEditor.value))
                    return requirement.message;
            }, uniqueName);
        }
    });
}
