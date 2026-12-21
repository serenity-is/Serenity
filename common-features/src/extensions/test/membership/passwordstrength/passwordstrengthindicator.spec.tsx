import * as corelib from "@serenity-is/corelib";
import { PasswordEditor, stringFormat } from "@serenity-is/corelib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { estimatePasswordStrength, PasswordStrengthLevel } from "../../../Modules/Membership/PasswordStrength/PasswordStrengthEstimate";
import { addPasswordStrengthIndicator, type PasswordStrengthIndicatorOptions } from "../../../Modules/Membership/PasswordStrength/PasswordStrengthIndicator";
import { getPasswordRequirements } from "../../../Modules/Membership/PasswordStrength/PasswordStrengthValidation";
import { PasswordStrengthIndicatorTexts as texts } from "../../../Modules/ServerTypes/Extensions/PasswordStrengthIndicatorTexts";

const allRules = { MinPasswordLength: 8, RequireDigit: true, RequireLowercase: true, RequireUppercase: true, RequireNonAlphanumeric: true };

describe("getPasswordRequirements", () => {
    it("has only the rules that are on", () => {
        expect(getPasswordRequirements(allRules).length).toBe(5);
        expect(getPasswordRequirements({ MinPasswordLength: 6 }).map(x => x.text)).toEqual([stringFormat(texts.MinLength, 6)]);
        expect(getPasswordRequirements(null)).toEqual([]);
    });

    it("checks a password as the server does", () => {
        const [length, upper, lower, digit, symbol] = getPasswordRequirements(allRules).map(x => x.isMet);
        expect([length("1234567"), length("12345678")]).toEqual([false, true]);
        expect([upper("aé"), upper("aÉ")]).toEqual([false, true]);
        expect([lower("AÉ"), lower("Aé")]).toEqual([false, true]);
        expect([digit("ab"), digit("a1")]).toEqual([false, true]);
        // neither a digit nor a space is a symbol
        expect([symbol("ab1 "), symbol("ab!"), symbol("ab_")]).toEqual([false, true, true]);
    });
});

describe("estimatePasswordStrength", () => {
    it.each([
        ["", PasswordStrengthLevel.None],
        ["password", PasswordStrengthLevel.Weak],
        ["P4ssw0rd!", PasswordStrengthLevel.Weak],
        ["Summer2026!", PasswordStrengthLevel.Weak],
        ["qwerty12345", PasswordStrengthLevel.Weak],
        ["aaaaaaaaaaaa", PasswordStrengthLevel.Weak],
        ["Elephant12", PasswordStrengthLevel.Weak],
        ["kTz9$wQx", PasswordStrengthLevel.Good],
        ["kTz9$wQx!mR4", PasswordStrengthLevel.Strong],
        ["correct horse battery staple", PasswordStrengthLevel.Strong]
    ])("tells how strong %j is", (password, level) => {
        expect(estimatePasswordStrength(password)).toBe(level);
    });

    it("doesn't count what is easy to know about the user", () => {
        const own = ["nancy.davolio@example.com", "Nancy Davolio", null];
        expect(estimatePasswordStrength("NancyDavolio#7")).toBeGreaterThan(PasswordStrengthLevel.Weak);
        expect(estimatePasswordStrength("NancyDavolio#7", own)).toBe(PasswordStrengthLevel.Weak);
    });
});

describe("addPasswordStrengthIndicator", () => {
    let password: PasswordEditor, confirm: PasswordEditor;

    beforeEach(() => {
        vi.spyOn(corelib, "getRemoteDataAsync").mockResolvedValue(allRules as any);
        const field = <div class="field"><label class="caption" /></div> as HTMLElement;
        const other = <div class="field" /> as HTMLElement;
        document.body.append(field, other);
        password = new PasswordEditor({ element: el => { el.classList.add("editor", "required"); field.append(el); } });
        field.append(<div class="vx" /> as HTMLElement);
        confirm = new PasswordEditor({ element: el => other.append(el) });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        document.body.replaceChildren();
    });

    async function create(options?: PasswordStrengthIndicatorOptions) {
        const el = addPasswordStrengthIndicator(password, { confirm, ...options });
        await vi.waitFor(() => expect(el.querySelectorAll("li").length).toBeGreaterThan(0));
        return el;
    }
    const type = (editor: PasswordEditor, value: string) => {
        editor.domNode.value = value;
        editor.domNode.dispatchEvent(new Event("input", { bubbles: true }));
    };
    const met = (el: HTMLElement) => [...el.querySelectorAll("li")].map(x => x.classList.contains("is-met"));

    it("shows what is required before anything is typed, with the editor and its error icon", async () => {
        const el = await create();
        expect(el.hidden).toBe(false);
        expect([...el.parentElement.children].map(x => x.className.split(" ")[0])).toEqual([password.domNode.className.split(" ")[0], "vx", "s-password-indicator"]);
        expect(el.closest(".field").firstElementChild.className).toBe("caption");
        expect(el.querySelectorAll("li").length).toBe(6);
        expect(met(el)).toEqual([false, false, false, false, false, false]);
        expect(el.querySelector("[role=status]").textContent).toBe("");
        expect(password.domNode.getAttribute("aria-describedby")).toBe(el.querySelector("ul").id);
        expect(el.querySelector("li").textContent).toContain(texts.RuleNotMet);
    });

    it("checks the rules off while the password is typed, and the confirmation", async () => {
        const el = await create();
        type(password, "abc1");
        expect(met(el)).toEqual([false, false, true, true, false, false]);
        type(password, "kTz9$wQx!mR4");
        expect(met(el)).toEqual([true, true, true, true, true, false]);
        expect(el.dataset.level).toBe("4");
        expect(el.querySelector("[role=status]").textContent).toBe(stringFormat(texts.Strength, texts.Strong));
        type(confirm, "kTz9$wQx!mR4");
        expect(met(el)[5]).toBe(true);
        expect(el.querySelectorAll("li")[5].textContent).toContain(texts.RuleMet);
    });

    it("points out what is missing only after the field is left", async () => {
        const el = await create();
        type(password, "abc");
        expect(el.querySelector(".is-missing")).toBeNull();
        password.domNode.dispatchEvent(new Event("blur"));
        // not the confirmation, which was not typed yet
        expect(el.querySelectorAll(".is-missing").length).toBe(4);
        type(confirm, "x");
        confirm.domNode.dispatchEvent(new Event("blur"));
        expect(el.querySelectorAll(".is-missing").length).toBe(5);
    });

    it("doesn't call a password strong that the application refuses", async () => {
        const el = await create();
        type(password, "correct horse battery staple");
        expect(el.dataset.level).toBe("2");
    });

    it("is hidden while a password that can be left empty is empty", async () => {
        password.domNode.classList.remove("required");
        const el = await create({ confirm: undefined });
        expect(el.hidden).toBe(true);
        expect(el.querySelectorAll("li").length).toBe(5);
        type(password, "a");
        expect(el.hidden).toBe(false);
        password.value = "";
        el.update();
        expect(el.hidden).toBe(true);
        password.domNode.classList.add("required");
        el.update();
        expect(el.hidden).toBe(false);
    });
});
