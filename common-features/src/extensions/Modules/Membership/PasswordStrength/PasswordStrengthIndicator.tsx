import { stringFormat, type PasswordEditor } from "@serenity-is/corelib";
import { PasswordStrengthIndicatorTexts } from "../../ServerTypes/Extensions/PasswordStrengthIndicatorTexts";
import { estimatePasswordStrength, PasswordStrengthLevel } from "./PasswordStrengthEstimate";
import { getPasswordRequirements, getPasswordStrengthRules } from "./PasswordStrengthValidation";

const texts = PasswordStrengthIndicatorTexts;

/** The options of the indicator of a password field, see addPasswordStrengthIndicator. */
export interface PasswordStrengthIndicatorOptions {
    /** The field where the password is typed again, which adds a line that tells whether they are the same. */
    confirm?: PasswordEditor;
    /** What is easy to find out about the user, e.g. the username and the email, which make a password weak. */
    userInputs?: () => (string | null | undefined)[];
}

/** The element of the indicator of a password field. */
export interface PasswordStrengthIndicatorElement extends HTMLElement {
    /** Shows the current password again, after something other than typing changes it, or whether it is required. */
    update(): void;
}

let lastId = 0;

/**
 * Shows what a new password needs under its field, before the form is submitted, and how strong it is: the rules that the
 * application has, each with a check mark once the password meets it, and a bar for its strength. The rules are only shown;
 * addPasswordStrengthValidation is what enforces them. A password that can be left empty, e.g. of an existing user, has no
 * indicator until something is typed.
 * @param password - The field of the new password.
 * @param options - The options.
 * @returns The indicator.
 */
export function addPasswordStrengthIndicator(password: PasswordEditor, options?: PasswordStrengthIndicatorOptions): PasswordStrengthIndicatorElement {
    const input = password.domNode, confirm = options?.confirm?.domNode as HTMLInputElement;
    const id = "s-password-rules-" + (++lastId);
    const list = <ul class="s-password-rules" id={id} aria-label={texts.Rules} /> as HTMLElement;
    const level = <span class="s-password-level" role="status" /> as HTMLElement;
    const indicator = <div class="s-password-indicator" data-level="0">
        <div class="s-password-strength">
            <span class="s-password-bars" aria-hidden="true"><i /><i /><i /><i /></span>
            {level}
        </div>
        {list}
    </div> as PasswordStrengthIndicatorElement;

    let rules: { isMet: () => boolean, item: HTMLElement, state: HTMLElement, field: HTMLInputElement, met?: boolean }[] = [];

    const addRule = (text: string, field: HTMLInputElement, isMet: () => boolean) => {
        const state = <span class="visually-hidden" /> as HTMLElement;
        const item = <li><span class="s-password-mark" aria-hidden="true" /><span>{text}</span>{state}</li> as HTMLElement;
        list.append(item);
        rules.push({ isMet, item, state, field });
    };

    // the fields that the user has left, whose missing rules stand out from then on
    const left = new Set<HTMLInputElement>();

    indicator.update = () => {
        const value = input.value;
        indicator.hidden = !value && !input.classList.contains("required") && !input.required;

        let allMet = true;
        for (const rule of rules) {
            const met = rule.isMet();
            allMet &&= met;
            rule.item.classList.toggle("is-missing", !met && left.has(rule.field) && !!rule.field.value);
            if (met !== rule.met) {
                rule.met = met;
                rule.item.classList.toggle("is-met", met);
                rule.state.textContent = ", " + (met ? texts.RuleMet : texts.RuleNotMet);
            }
        }

        // one that the application refuses is not a good one, however long it is
        const ownMet = rules.every(x => x.field !== input || x.met);
        const strength = Math.min(estimatePasswordStrength(value, options?.userInputs?.()), ownMet ? PasswordStrengthLevel.Strong : PasswordStrengthLevel.Fair);
        indicator.dataset.level = String(strength);
        const text = !strength ? "" : stringFormat(texts.Strength, [texts.Weak, texts.Fair, texts.Good, texts.Strong][strength - 1]);
        // it is a status, which a screen reader says when it changes, and not at each key
        if (level.textContent !== text)
            level.textContent = text;
    };

    // with its editor, so it is as wide as it is and starts where it does, wherever the label of the field is
    const focused = document.activeElement === input;
    const error = input.nextElementSibling?.classList.contains("vx") ? input.nextElementSibling : null;
    const host = <div class="s-password-field" /> as HTMLElement;
    input.replaceWith(host);
    host.append(input, error ?? "", indicator);
    focused && input.focus();

    input.setAttribute("aria-describedby", [input.getAttribute("aria-describedby"), id].filter(Boolean).join(" "));
    for (const field of [input, confirm].filter(Boolean)) {
        for (const event of ["input", "change", "focus"])
            field.addEventListener(event, () => indicator.update());
        field.addEventListener("blur", () => {
            left.add(field);
            indicator.update();
        });
    }

    indicator.update();
    getPasswordStrengthRules().then(settings => {
        for (const requirement of getPasswordRequirements(settings))
            addRule(requirement.text, input, () => requirement.isMet(input.value));
        if (confirm)
            addRule(texts.Confirmed, confirm, () => !!input.value && confirm.value === input.value);
        indicator.update();
    }, () => {
        // without the rules it only has the strength; addPasswordStrengthValidation, or the server, tells what is wrong
    });
    return indicator;
}
