import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Culture, resetCultureSettings, Validator } from "../../base";
import { parseTypedDate } from "../helpers/dateediting";
import { DateEditor } from "./dateeditor";
import { DateTimeEditor } from "./datetimeeditor";

/** Does what flatpickr does with the text of its input: it calls its own functions when the input is left, and for Enter. */
class FakeFlatpickr {
    selectedDates: Date[] = [];
    isOpen = false;
    calendarContainer = document.createElement("div");

    constructor(private input: HTMLInputElement) {
        (input as any)._flatpickr = this;
        input.addEventListener("blur", () => this.setDate(input.value, true));
        input.addEventListener("keydown", e => {
            if (e.key === "Enter") {
                this.setDate(input.value, true);
                input.blur();
            }
        });
    }

    setDate(date: any, _triggerChange?: boolean) {
        if (typeof date === "string")
            throw new Error("It must not read the text itself.");
        this.selectedDates = [date];
        this.input.value = "other format";
    }

    clear() {
        this.selectedDates = [];
        this.input.value = "";
    }

    open() {
        this.isOpen = true;
    }

    destroy() {
        delete (this.input as any)._flatpickr;
    }
}

beforeEach(() => {
    Culture.dateOrder = "dmy";
    Culture.dateFormat = "dd/MM/yyyy";
    Culture.dateTimeFormat = "dd/MM/yyyy HH:mm:ss";
    vi.stubGlobal("flatpickr", (input: HTMLInputElement) => new FakeFlatpickr(input));
});

afterEach(() => {
    vi.unstubAllGlobals();
    document.body.replaceChildren();
    resetCultureSettings();
});

function create(type: typeof DateEditor | typeof DateTimeEditor, options: any = {}) {
    const form = document.body.appendChild(document.createElement("form"));
    const editor: DateEditor = new (type as any)({ ...options, element: (el: HTMLElement) => { form.append(el); } });
    const changes: string[] = [];
    editor.domNode.addEventListener("change", () => changes.push(editor.value));
    return { editor, input: editor.domNode, changes, picker: (editor.domNode as any)._flatpickr as FakeFlatpickr };
}

const isValid = (input: HTMLInputElement) => new Validator(input.closest("form"), {}).form();

function typeAndLeave(input: HTMLInputElement, text: string, how: "Enter" | "Tab") {
    input.focus();
    input.value = text;
    if (how === "Enter")
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    else {
        input.dispatchEvent(new Event("change", { bubbles: true }));
        input.blur();
    }
}

describe.each(["Enter", "Tab"] as const)("a date that is typed, and then %s", how => {
    it.each([
        ["05/06/24", "05/06/2024", "2024-06-05"],
        ["050624", "05/06/2024", "2024-06-05"],
        ["5/6/2024", "05/06/2024", "2024-06-05"]
    ])("%s is %s, with one change event", (text, shown, value) => {
        const { editor, input, changes } = create(DateEditor);
        typeAndLeave(input, text, how);
        expect(input.value).toBe(shown);
        expect(editor.value).toBe(value);
        expect(changes).toEqual([value]);
        expect(isValid(input)).toBe(true);
    });

    it("keeps its time", () => {
        const { input, changes } = create(DateTimeEditor);
        typeAndLeave(input, "05/06/24 9:30", how);
        expect(input.value).toBe("05/06/2024 09:30");
        expect(changes).toEqual(["2024-06-05T09:30:00.000"]);
    });

    it.each([DateEditor, DateTimeEditor])("stays, with a message, if it doesn't exist", type => {
        const { input, changes } = create(type);
        typeAndLeave(input, "31/02/2024", how);
        expect(input.value).toBe("31/02/2024");
        expect(changes.length).toBe(1);
        expect(isValid(input)).toBe(false);
    });
});

describe("the date of a record", () => {
    it.each([
        [DateEditor, {}, "2024-05-25"],
        [DateTimeEditor, {}, "2024-05-25T10:20:30.123"],
        [DateTimeEditor, { useUtc: true }, "2024-11-03T06:30:15Z"]
    ])("is not changed by leaving the input", (type, options, value) => {
        const { editor, input, changes } = create(type as any, options);
        editor.value = value;
        input.focus();
        input.blur();
        expect(editor.value).toBe(value);
        editor.set_readOnly(true);
        input.focus();
        input.blur();
        expect(editor.value).toBe(value);
        expect(changes).toEqual([]);
    });

    it("is selected in the calendar when it opens", () => {
        const { editor, input, picker } = create(DateTimeEditor);
        editor.value = "2024-05-25T10:20:30";
        picker.open();
        expect(picker.selectedDates).toEqual([new Date(2024, 4, 25, 10, 20)]);
        expect(input.value).toBe("25/05/2024 10:20");
        editor.value = "2023-01-02T03:04:00";
        expect(picker.selectedDates).toEqual([new Date(2023, 0, 2, 3, 4)]);
        editor.value = null;
        expect(picker.selectedDates).toEqual([]);
        expect(input.value).toBe("");
    });

    it("can be today", () => {
        const { editor, input } = create(DateTimeEditor);
        editor.value = "today";
        expect(input.value).toMatch(/^\d\d\/\d\d\/\d{4} 00:00$/);
        expect(editor.value).toMatch(/^\d{4}-\d\d-\d\dT00:00:00/);
    });
});

describe("the limits of a date and time", () => {
    it.each([
        ["31/12/2023 23:59", false],
        ["01/01/2024 00:00", true],
        ["31/01/2024 23:59", true],
        ["01/02/2024 00:00", false]
    ])("%s: %s", (text, valid) => {
        const { input } = create(DateTimeEditor, { minValue: "2024-01-01", maxValue: "2024-01-31" });
        input.value = text;
        expect(isValid(input)).toBe(valid);
    });

    it("don't keep a record from being saved whose value is not changed", () => {
        const { editor, input } = create(DateTimeEditor, { minValue: "2024-01-01" });
        editor.value = "2020-05-06T07:08:09";
        expect(isValid(input)).toBe(true);
    });
});

describe("parseTypedDate", () => {
    it("reads what users type", () => {
        const year = new Date().getFullYear();
        expect(parseTypedDate("  ")).toBeNull();
        expect(parseTypedDate("5/6")).toEqual(new Date(year, 5, 5));
        expect(parseTypedDate("05062024 7:08:09")).toEqual(new Date(2024, 5, 5, 7, 8, 9));
        expect(parseTypedDate("2024-06-05T10:20")).toEqual(new Date(2024, 5, 5, 10, 20));
        for (const text of ["abc", "5", "5/6/2024 25:00", "5/6/2024 abc", "32/01/2024"])
            expect(parseTypedDate(text).valueOf(), text).toBeNaN();
        Culture.dateOrder = "ymd";
        expect(parseTypedDate("6/5")).toEqual(new Date(year, 5, 5));
    });

    it("reads a year with four digits as it is", () => {
        const date = parseTypedDate("01/02/0050");
        expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([50, 1, 1]);
    });
});
