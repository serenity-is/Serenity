import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { addValidationRule, Validator } from "./validator";

describe("Validator with other inputs", () => {
    let form: HTMLFormElement;
    let validator: any;

    beforeEach(() => {
        form = document.body.appendChild(document.createElement("form"));
    });

    afterEach(() => {
        validator?.destroy();
        validator = null;
        form.remove();
    });

    const input = (props: Record<string, string>) => {
        const element = form.appendChild(document.createElement("input"));
        for (const key in props)
            element.setAttribute(key, props[key]);
        return element;
    };
    const create = (options?: any) => validator = new Validator(form, { ...options });
    const invalid = () => { validator.form(); return validator.errorList.map((x: any) => x.element); };

    it("validates each one without a name, with its own message", () => {
        const first = input({ required: "required" });
        const second = input({ required: "required", id: "second" });
        const third = input({ required: "required" });
        create();
        expect(invalid()).toEqual([first, second, third]);
        expect(form.querySelectorAll("label.error").length).toBe(3);
        second.value = "x";
        expect(invalid()).toEqual([first, third]);
        first.value = third.value = "x";
        expect(validator.form()).toBe(true);
    });

    it("validates a check box without a name", () => {
        const box = input({ type: "checkbox", required: "required" });
        create();
        expect(invalid()).toEqual([box]);
        box.checked = true;
        expect(validator.form()).toBe(true);
    });

    it("validates only one of a radio group, and can be reset", () => {
        const first = input({ type: "radio", name: "g", required: "required", value: "1" });
        input({ type: "radio", name: "g", value: "2" });
        create();
        expect(invalid()).toEqual([first]);
        validator.resetForm();
        expect(first.classList.contains("error")).toBe(false);
    });

    it("validates one named like a member of all objects", () => {
        const element = input({ required: "required", name: "toString" });
        create();
        expect(invalid()).toEqual([element]);
    });

    it("takes an empty number input as empty", () => {
        const required = input({ type: "number", name: "a", required: "required" });
        const optional = input({ type: "number", name: "b", min: "5" });
        create();
        expect(invalid()).toEqual([required]);
        required.value = "0";
        optional.value = "4";
        expect(invalid()).toEqual([optional]);
        optional.value = "5";
        expect(validator.form()).toBe(true);
    });

    it.each([
        ["date", "2024-01-10", "2024-02-05", "2024-01-31", "2024-01-09", "2024-02-06"],
        ["time", "09:00", "17:30", "10:15", "08:59", "17:31"],
        ["datetime-local", "2024-01-10T09:00", "2024-02-05T17:00", "2024-01-10T09:00", "2024-01-10T08:59", "2024-02-05T17:01"],
        ["month", "2024-02", "2024-11", "2024-10", "2024-01", "2024-12"]
    ])("compares the values of a %s input with min and max", (type, min, max, good, low, high) => {
        const element = input({ type, name: "a", min, max });
        create();
        expect([good, low, high, ""].map(x => { element.value = x; return invalid().length; })).toEqual([0, 1, 1, 0]);
    });

    it("allows CSS classes that were rules in old versions", () => {
        input({ name: "a", class: "number date digits creditcard dateISO" }).value = "x";
        const required = input({ name: "b", class: "required" });
        create();
        expect(invalid()).toEqual([required]);
    });

    it("adds rules only to its own form", () => {
        const element = input({ name: "shared" });
        const options = { rules: { shared: { maxlength: 5 } }, messages: { shared: { maxlength: "long" } } };
        create(options);
        Validator.rules(element, "add", { required: true, messages: { required: "needed" } });
        validator.form();
        expect(validator.errorList.map((x: any) => x.message)).toEqual(["needed"]);
        expect(options).toEqual({ rules: { shared: { maxlength: 5 } }, messages: { shared: { maxlength: "long" } } });
        expect(Validator.defaults.rules).toEqual({});
        expect(Validator.defaults.messages).toEqual({});
        Validator.rules(element, "remove", "required");
        expect(validator.form()).toBe(true);
    });

    it("takes an empty message of a rule as valid", () => {
        const element = input({ name: "a" });
        element.value = "x";
        create();
        addValidationRule(element, () => "");
        expect(validator.form()).toBe(true);
    });

    it("gives an error for a rule that returns a promise", () => {
        const element = input({ name: "a" });
        element.value = "x";
        create();
        addValidationRule(element, (() => Promise.resolve("taken")) as any);
        expect(() => validator.form()).toThrow("promise");
    });
});

describe("the bounds of a time input", () => {
    for (const [type, value, min, valid] of [
        ["time", "09:00", "09:00:00", true], ["time", "08:59", "09:00:00", false], ["time", "09:00", "09:00:30", false],
        ["datetime-local", "2026-01-01T09:00", "2026-01-01T09:00:00.000", true], ["datetime-local", "2026-01-01T09:00", "2026-01-01 09:00", true],
        ["date", "2026-01-01", "2026-01-01T00:00:00", true], ["date", "2025-12-31", "2026-01-01T00:00:00", false]] as const) {
        it(`${value} is ${valid ? "" : "not "}from ${min}`, () => {
            const input = document.createElement("input");
            input.type = type;
            input.value = value;
            expect(!!Validator.methods.min.call({ optional: () => false } as any, value, input, min as any)).toBe(valid);
        });
    }
});
