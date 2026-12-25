import { afterEach, describe, expect, it, vi } from "vitest";
import { Culture, resetCultureSettings, Validator } from "../../base";
import { DecimalEditor } from "./decimaleditor";
import { IntegerEditor } from "./integereditor";

afterEach(() => {
    document.body.replaceChildren();
    resetCultureSettings();
});

function create<T>(type: new (props: any) => T, options: any = {}): T & { domNode: HTMLInputElement, value: any } {
    const form = document.body.appendChild(document.createElement("form"));
    return new type({ ...options, element: (el: HTMLElement) => { form.append(el); } }) as any;
}

function keyEvent(input: HTMLInputElement, type: string, code: number, init?: KeyboardEventInit) {
    const e = new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init });
    Object.defineProperty(e, "keyCode", { value: code });
    Object.defineProperty(e, "which", { value: code });
    input.dispatchEvent(e);
    return e;
}

const focusIn = (input: HTMLInputElement) => input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
const focusOut = (input: HTMLInputElement) => input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));

function type(input: HTMLInputElement, text: string) {
    focusIn(input);
    input.setSelectionRange(input.value.length, input.value.length);
    for (const char of text) {
        const code = char === "." ? 190 : char === "-" ? 189 : char.charCodeAt(0);
        if (!keyEvent(input, "keydown", code).defaultPrevented)
            keyEvent(input, "keypress", char.charCodeAt(0));
        keyEvent(input, "keyup", code);
    }
}

function countChanges(input: HTMLInputElement) {
    const changed = vi.fn();
    input.addEventListener("change", () => changed(input.value));
    return changed;
}

const isValid = (input: HTMLInputElement) => (Validator.getInstance(input.closest("form")) ?? new Validator(input.closest("form"), {})).form();

describe("the minimum and maximum of number editors", () => {
    it.each([
        [IntegerEditor, { minValue: 2, maxValue: 24 }, "12", 12],
        [IntegerEditor, { minValue: 1900 }, "2024", 2024],
        [IntegerEditor, { minValue: -20, maxValue: -10, allowNegatives: true }, "-15", -15],
        [DecimalEditor, { minValue: "0.01", maxValue: "999.99" }, "0.05", 0.05],
        [DecimalEditor, { minValue: "10.00", maxValue: "99.99" }, "15.5", 15.5]
    ])("let a number be typed that is only in the range at the end", (editorType, options, text, expected) => {
        const editor = create(editorType as any, options);
        type(editor.domNode, text);
        focusOut(editor.domNode);
        expect(editor.value).toBe(expected);
        expect(isValid(editor.domNode)).toBe(true);
    });

    it("refuse a digit after which the number can only be too large", () => {
        const editor = create(IntegerEditor, { minValue: 2, maxValue: 24 });
        type(editor.domNode, "123");
        expect(editor.domNode.value).toBe("12");
    });

    it("show a message for a number that is too small, and keep it", () => {
        const editor = create(IntegerEditor, { minValue: 10, maxValue: 24 });
        type(editor.domNode, "5");
        focusOut(editor.domNode);
        expect(editor.value).toBe(5);
        expect(isValid(editor.domNode)).toBe(false);
    });

    it("don't keep a record from being saved whose number is not changed", () => {
        const editor = create(DecimalEditor, { minValue: "10.00", maxValue: "24.00" });
        editor.value = 5;
        focusIn(editor.domNode);
        focusOut(editor.domNode);
        expect(editor.value).toBe(5);
        expect(isValid(editor.domNode)).toBe(true);

        editor.value = null;
        type(editor.domNode, "5");
        focusOut(editor.domNode);
        expect(isValid(editor.domNode)).toBe(false);
    });

    it("don't remove the decimals of the value if they are whole numbers", () => {
        const editor = create(DecimalEditor, { minValue: "0", maxValue: "100" });
        editor.value = 12.5;
        expect(editor.value).toBe(12.5);

        const whole = create(DecimalEditor, { minValue: "0", maxValue: "100", decimals: 0 });
        whole.value = 12;
        expect(whole.domNode.value).toBe("12");

        const oneDecimal = create(DecimalEditor, { minValue: "0", maxValue: "99.9" });
        oneDecimal.value = 12;
        expect(oneDecimal.domNode.value).toBe("12.0");
    });
});

describe("the change event of number editors", () => {
    it("is raised once for what is typed, and for Enter", () => {
        const editor = create(DecimalEditor);
        const changed = countChanges(editor.domNode);
        type(editor.domNode, "77");
        keyEvent(editor.domNode, "keydown", 13, { key: "Enter" });
        expect(changed.mock.calls).toEqual([["77.00"]]);
        focusOut(editor.domNode);
        expect(changed).toHaveBeenCalledOnce();
    });

    it("has the formatted number after a paste, and is not raised again", () => {
        const editor = create(DecimalEditor);
        const changed = countChanges(editor.domNode);
        focusIn(editor.domNode);
        editor.domNode.value = "1234.5";
        editor.domNode.dispatchEvent(new Event("change", { bubbles: true }));
        focusOut(editor.domNode);
        expect(changed.mock.calls).toEqual([["1,234.50"]]);
        expect(editor.value).toBe(1234.5);
    });

    it("is not raised for a value that is set while the editor has the focus", () => {
        const editor = create(IntegerEditor);
        const changed = countChanges(editor.domNode);
        focusIn(editor.domNode);
        editor.value = 5;
        focusOut(editor.domNode);
        expect(changed).not.toHaveBeenCalled();
    });
});

describe("special numbers", () => {
    it.each([
        [1e21, "1,000,000,000,000,000,000,000.00", 1e21],
        [1.5e-7, "0.00", 0],
        [NaN, "", null]
    ])("%d is shown right", (value, text, result) => {
        const editor = create(DecimalEditor);
        editor.value = 77;
        editor.value = value;
        expect(editor.domNode.value).toBe(text);
        expect(editor.value).toBe(result);
    });

    it("keep all of their decimals", () => {
        const editor = create(DecimalEditor, { decimals: 16, allowNegatives: true, padDecimals: false });
        for (const value of [-0.123456789012345, 0.123456789012345, 1.5e-7, -1.5e-7, 1e-10, -0.5, 0]) {
            editor.value = value;
            expect(editor.value).toBe(value);
        }
    });

    it("use the decimal separator of the culture for the other one of a phone, which doesn't tell the key", () => {
        Culture.decimalSeparator = ",";
        const editor = create(DecimalEditor);
        const input = editor.domNode;
        focusIn(input);
        for (const char of "1.5") {
            keyEvent(input, "keydown", 229);
            input.value += char;
            input.setSelectionRange(input.value.length, input.value.length);
            input.dispatchEvent(new InputEvent("input", { bubbles: true, data: char, inputType: "insertText" }));
            keyEvent(input, "keyup", 229);
        }
        focusOut(input);
        expect(editor.value).toBe(1.5);
    });
});
