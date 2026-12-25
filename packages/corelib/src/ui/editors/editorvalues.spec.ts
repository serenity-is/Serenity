// the values and options of small editors
import { afterEach, describe, expect, it, vi } from "vitest";
import { Enum, Lookup, registerEnum, setScriptData, Validator } from "../../base";
import { EnumTypeRegistry } from "../../types/enumtyperegistry";
import { EditorUtils } from "./editorutils";
import { EmailEditor } from "./emaileditor";
import { EnumEditor } from "./enumeditor";
import { MaskedEditor } from "./maskededitor";
import { RadioButtonEditor } from "./radiobuttoneditor";
import { URLEditor } from "./urleditor";

enum Color { Red = 1, Green = 2, Blue = 4 }
registerEnum(Color, "Test.EditorValuesColor");

afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
});

function create<T>(type: new (props: any) => T, options: any = {}): T & Record<string, any> {
    const form = document.body.appendChild(document.createElement("form"));
    return new type({ ...options, element: (el: HTMLElement) => { form.append(el); } }) as any;
}

const isValid = (editor: Record<string, any>) => new Validator(editor.domNode.closest("form"), {}).form();
const radios = () => Array.from(document.querySelectorAll<HTMLInputElement>("input[type=radio]"));

function lazyEnum() {
    let load: () => Promise<void>;
    const promise = new Promise(resolve => load = async () => { resolve(Color); await promise; await Promise.resolve(); });
    vi.spyOn(EnumTypeRegistry, "getOrLoad").mockReturnValue(promise as any);
    return () => load();
}

describe("RadioButtonEditor", () => {
    it("is read-only and required for the radios that are loaded later", async () => {
        const load = lazyEnum();
        const editor = create(RadioButtonEditor, { enumKey: "Test.EditorValuesColor" });
        editor.set_readOnly(true);
        editor.set_required(true);
        await load();
        expect(radios().map(x => x.disabled)).toEqual([true, true, true]);
        expect(radios().every(x => x.classList.contains("required"))).toBe(true);
    });

    it("can't be left empty when it is required", () => {
        const editor = create(RadioButtonEditor, { enumType: Color });
        EditorUtils.setRequired(editor as any, true);
        expect(isValid(editor)).toBe(false);
        editor.value = "2";
        expect(Validator.getInstance(editor.domNode.closest("form")).form()).toBe(true);
    });

    it("is null after it is cleared, and keeps a value it has no radio for", () => {
        const editor = create(RadioButtonEditor, { enumType: Color });
        expect(editor.value).toBeNull();
        editor.value = "2";
        editor.value = null;
        expect(editor.value).toBeNull();
        editor.value = "2";
        editor.value = "99";
        expect(editor.value).toBe("99");
        expect(radios().some(x => x.checked)).toBe(false);
        radios()[0].checked = true;
        expect(editor.value).toBe(String(Enum.getValues(Color)[0]));
    });

    it("can have an initial value of a lookup", () => {
        setScriptData("Lookup.RadioItems", new Lookup({ idField: "Id", textField: "Name" }, [{ Id: 1, Name: "One" }, { Id: 2, Name: "Two" }]));
        const editor = create(RadioButtonEditor, { lookupKey: "RadioItems", initialValue: "2", readOnly: true });
        expect(editor.value).toBe("2");
        expect(radios().every(x => x.disabled)).toBe(true);
    });
});

describe("EnumEditor with flags that are loaded later", () => {
    it.each([5, null])("keeps %s", async value => {
        const load = lazyEnum();
        const editor = create(EnumEditor, { enumKey: "Test.EditorValuesColor", multiple: true, flags: true });
        const target: any = {};
        editor.setEditValue({ Colors: value }, { name: "Colors" });
        editor.getEditValue({ name: "Colors" }, target);
        expect(target.Colors).toBe(value);
        expect(editor.flagsValue).toBe(value);
        await load();
        editor.getEditValue({ name: "Colors" }, target);
        expect(target.Colors).toBe(value);
        expect(editor["get_values"]()).toEqual(value ? ["1", "4"] : []);
    });
});

describe("EmailEditor with a fixed domain", () => {
    it("keeps an address with another domain", () => {
        const editor = create(EmailEditor, { domain: "x.com", readOnlyDomain: true });
        editor.value = "a@y.com";
        expect(editor.value).toBe("a@y.com");
        expect(isValid(editor)).toBe(true);
        editor.domNode.value = "b";
        expect(editor.value).toBe("b@x.com");
        editor.value = "c@X.com";
        expect(editor.domNode.value).toBe("c");
        editor.value = "a@y.com@x.com";
        expect(Validator.getInstance(editor.domNode.closest("form")).form()).toBe(false);
    });

    it("can be read-only and have an initial value", () => {
        const editor = create(EmailEditor, { readOnly: true, initialValue: "a@b.com" });
        expect(editor.value).toBe("a@b.com");
        expect(editor.get_readOnly()).toBe(true);
    });
});

describe("URLEditor", () => {
    it("adds http before the change event is handled", () => {
        const editor = create(URLEditor);
        new Validator(editor.domNode.closest("form"), {});
        const values: string[] = [];
        editor.domNode.addEventListener("change", () => values.push(editor.value));
        for (const value of ["www.site.com", "https://site.com", "not an address"]) {
            editor.domNode.value = value;
            editor.domNode.dispatchEvent(new Event("change", { bubbles: true }));
        }
        expect(values).toEqual(["http://www.site.com", "https://site.com", "not an address"]);
    });
});

describe("MaskedEditor", () => {
    it("is empty for a new record", () => {
        const editor = create(MaskedEditor);
        editor.value = undefined;
        expect(editor.domNode.value).toBe("");
    });
});
