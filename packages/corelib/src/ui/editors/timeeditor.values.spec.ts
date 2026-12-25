import { afterEach, describe, expect, it } from "vitest";
import { TimeEditor, TimeSpanEditor } from "./timeeditor";

afterEach(() => document.body.replaceChildren());

function create<T>(type: new (props: any) => T, options: any = {}): T & { value: any, domNode: HTMLSelectElement } {
    return new type({ ...options, element: (el: HTMLElement) => { document.body.append(el); } }) as any;
}

const minutes = () => document.querySelector<HTMLSelectElement>("select.minute");

describe("a time that is not in the lists", () => {
    it.each([
        [{}, 16 * 60 + 33],
        [{}, 23 * 60 + 59],
        [{ startHour: 8, endHour: 18 }, 5 * 60],
        [{ multiplier: 60 }, 59430]
    ])("is kept by a TimeEditor with %j", (options, value) => {
        const editor = create(TimeEditor, options);
        editor.value = value;
        expect(editor.value).toBe(value);
        expect(editor.domNode.value).not.toBe("");
        expect(minutes().value).not.toBe("");
    });

    it("is in its order, and only for the record that has it", () => {
        const editor = create(TimeEditor, { intervalMinutes: 15 });
        const options = () => Array.from(minutes().options).map(x => x.value);
        editor.value = 33;
        expect(options()).toEqual(["0", "15", "30", "33", "45"]);
        editor.value = 15;
        expect(options()).toEqual(["0", "15", "30", "45"]);
    });

    it("is kept by a TimeSpanEditor with its seconds, until another one is selected", () => {
        const editor = create(TimeSpanEditor);
        editor.value = "16:33:21";
        expect(editor.value).toBe("16:33:21");
        minutes().value = "30";
        expect(editor.value).toBe("16:30");
        editor.value = "16:30:00";
        expect(editor.value).toBe("16:30");
    });
});

describe("the options of a TimeEditor", () => {
    it("select the first hour when there is no empty one", () => {
        const editor = create(TimeEditor, { noEmptyOption: true });
        editor.value = null;
        expect(editor.value).toBe(0);
    });

    it("can be read-only and have an initial value", () => {
        const editor = create(TimeEditor, { readOnly: true, initialValue: 90 });
        expect(editor.get_readOnly()).toBe(true);
        expect(editor.value).toBe(90);
    });
});
