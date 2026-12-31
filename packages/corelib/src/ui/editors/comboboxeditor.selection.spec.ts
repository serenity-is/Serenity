import { afterEach, describe, expect, it, vi } from "vitest";
import { Fluent, Lookup, setScriptData } from "../../base";
import { EnumTypeRegistry } from "../../types/enumtyperegistry";
import { Combobox, ComboboxSearchQuery, ComboboxSearchResult } from "./combobox";
import { ComboboxEditor } from "./comboboxeditor";
import { DateYearEditor } from "./dateyeareditor";
import { EditorUtils } from "./editorutils";
import { EnumEditor } from "./enumeditor";
import { LookupEditor } from "./lookupeditor";
import { Select2 } from "./select2";
import { SelectEditor } from "./selecteditor";
import { ServiceLookupEditor } from "./servicelookupeditor";

afterEach(() => document.body.replaceChildren());

const append = (el: HTMLElement) => { document.body.append(el); };
const wait = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));
const select = (options: any): SelectEditor & Record<string, any> => new SelectEditor({ element: append, ...options }) as any;
const results = () => Array.from(document.querySelectorAll("#select2-drop .select2-results > li:not(.select2-selected)")).map(x => x.textContent);

type Result = ComboboxSearchResult<any>;

function service(options: any, search: (query: ComboboxSearchQuery) => Promise<Result>): ServiceLookupEditor<any> & Record<string, any> {
    class Editor extends ServiceLookupEditor<any> {
        protected override asyncSearch(query: ComboboxSearchQuery) { return search(query); }
    }
    return new Editor({ element: append, service: "Test/List", idField: "id", textField: "text", ...options } as any) as any;
}

function search(text: string) {
    const input = document.querySelector<HTMLInputElement>("#select2-drop input.select2-input") ??
        document.querySelector<HTMLInputElement>("input.select2-input");
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelectorAll("input").forEach(x => Fluent.trigger(x, "execute-search"));
}

function countChanges(editor: { domNode: HTMLElement }) {
    const changed = vi.fn();
    editor.domNode.addEventListener("change", changed);
    return changed;
}

const three = [{ id: 1, text: "One" }, { id: 2, text: "Two" }, { id: 3, text: "Three" }];

describe("a value that is not in the list", () => {
    const unlisted = () => Array.from(document.querySelectorAll(".s-unlisted-value")).map(x => x.textContent);
    const find = (query: ComboboxSearchQuery) => Promise.resolve({ items: three.filter(x => query.idList?.includes(String(x.id))), more: false });

    it("is cleared by default", async () => {
        const editor = service({}, find);
        editor.value = "9";
        await wait();
        expect(editor.value).toBe("");
        expect(unlisted()).toEqual([]);
    });

    it.each([true, false])("is kept and shown with the option, and can be cleared or replaced (async source: %s)", async isAsync => {
        const editor = isAsync ? service({ keepUnlistedValues: true }, find) : select({ keepUnlistedValues: true, items: [["1", "One"], ["2", "Two"]] });
        editor.value = "9";
        await wait();
        expect(editor.value).toBe("9");
        expect(editor.selectedItem ?? null).toBeNull();
        expect(unlisted()).toEqual(["9"]);
        const shown = document.querySelector<HTMLElement>(".s-unlisted-value");
        expect(shown.title).toContain("9");
        expect(shown.lastElementChild.matches("i.fa-exclamation-circle[aria-label]")).toBe(true);

        editor.value = "2";
        await wait();
        expect(editor.value).toBe("2");
        expect(editor.text).toBe("Two");
        expect(unlisted()).toEqual([]);

        editor.value = "9";
        await wait();
        document.querySelector<HTMLElement>(".select2-choice .select2-search-choice-close").click();
        expect(editor.value).toBe("");
        expect(unlisted()).toEqual([]);
    });

    it("is not given to the selection format of the editor", async () => {
        const format = vi.fn((item: any) => item?.source.text + "!");
        class Editor extends ServiceLookupEditor<any> {
            protected override asyncSearch(query: ComboboxSearchQuery) { return find(query); }
            protected override getComboboxOptions() { return { ...super.getComboboxOptions(), formatSelection: format }; }
        }
        const editor = new Editor({ element: append, service: "Test/List", idField: "id", textField: "text", keepUnlistedValues: true } as any);
        editor.value = "9";
        await wait();
        expect(unlisted()).toEqual(["9"]);
        expect(format).not.toHaveBeenCalled();
        editor.value = "1";
        await wait();
        expect(document.querySelector(".select2-chosen").textContent).toBe("One!");
    });

    it("is kept in its place among the others of a multiple editor", async () => {
        const editor = service({ keepUnlistedValues: true, multiple: true }, find);
        editor.values = ["1", "9", "3"];
        await wait();
        expect(editor.values).toEqual(["1", "9", "3"]);
        expect(unlisted()).toEqual(["9"]);
    });

    it("is cleared when the filter value changes", async () => {
        const editor = service({ keepUnlistedValues: true, filterField: "x" }, find);
        editor.value = "9";
        await wait();
        editor.filterValue = "y";
        await wait();
        expect(editor.value).toBe("");
    });

    it("is looked up again when its item is added later", async () => {
        const editor = select({ keepUnlistedValues: true, items: [["1", "One"]] });
        editor.value = "2";
        expect(unlisted()).toEqual(["2"]);
        editor.addOption("2", "Two");
        expect(unlisted()).toEqual([]);
        expect(editor.text).toBe("Two");
    });

    it("doesn't tell a change when the same value is set again", () => {
        const editor = select({ keepUnlistedValues: true, items: [["1", "One"]] });
        editor.value = "9";
        const changed = vi.fn(() => { editor.value = "9"; });
        editor.domNode.addEventListener("change", changed);
        editor.value = "9";
        expect(changed).not.toHaveBeenCalled();
        // a handler that sets it back ends
        editor.value = "1";
        expect(changed).toHaveBeenCalledTimes(2);
        expect(editor.value).toBe("9");
    });

    it("is kept by setItems", () => {
        const editor = select({ keepUnlistedValues: true, items: [["1", "One"], ["2", "Two"]] });
        editor.value = "2";
        editor.setItems([["1", "One"]]);
        expect(editor.value).toBe("2");
        expect(unlisted()).toEqual(["2"]);
        const other = select({ items: [["1", "One"], ["2", "Two"]] });
        other.value = "2";
        other.setItems([["1", "One"]]);
        expect(other.value).toBeFalsy();
    });

    it("has no selected item, also when one was loaded before", async () => {
        let items = three;
        const editor = service({ keepUnlistedValues: true }, query => Promise.resolve({ items: items.filter(x => query.idList?.includes(String(x.id))), more: false }));
        editor.value = "1";
        await wait();
        expect(editor.selectedItem.text).toBe("One");
        editor.value = "";
        items = [];
        editor.value = "1";
        await wait();
        expect(unlisted()).toEqual(["1"]);
        expect(editor.selectedItem).toBeNull();
    });

    it("is kept when it differs only by case from another one", () => {
        const editor = select({ keepUnlistedValues: true, multiple: true, items: ["A"] });
        editor.values = ["A", "a"];
        expect(editor.values).toEqual(["A", "a"]);
        expect(unlisted()).toEqual(["a"]);
    });

    it("has its icon in the summary of a checklist", () => {
        const editor = select({ keepUnlistedValues: true, multiple: true, checkList: true, items: ["1", "2"] });
        const icons = () => document.querySelectorAll(".fa-exclamation-circle").length;
        editor.values = ["1"];
        expect(icons()).toBe(0);
        editor.values = ["1", "9"];
        expect(icons()).toBe(1);
        editor.destroy();
        document.body.replaceChildren();
        for (const maxSummaryItems of [0, 1]) {
            const counted = select({ keepUnlistedValues: true, multiple: true, checkList: true, maxSummaryItems, items: ["1", "2"] });
            counted.values = ["1", "9"];
            expect(icons()).toBe(1);
            counted.destroy();
            document.body.replaceChildren();
        }
    });

    describe("of an enum", () => {
        enum Kind { One = 1, Two = 2, Four = 4 }
        const enumEditor = (options: any) => new EnumEditor({ element: append, keepUnlistedValues: true, ...options } as any) as EnumEditor & Record<string, any>;

        async function lazy(options: any = {}) {
            let load: () => void;
            vi.spyOn(EnumTypeRegistry, "getOrLoad").mockReturnValue(new Promise(r => load = () => r(Kind)) as any);
            const editor = enumEditor({ enumKey: "Test.Kind", ...options });
            return { editor, load: async () => { load(); await wait(); vi.restoreAllMocks(); } };
        }

        it("is looked up again when a lazy loaded enum arrives", async () => {
            const { editor, load } = await lazy();
            editor.value = "2";
            expect(unlisted()).toEqual(["2"]);
            await load();
            expect(unlisted()).toEqual([]);
            expect(editor.value).toBe("2");
        });

        it("doesn't come back when the user clears it until then", async () => {
            const { editor, load } = await lazy({ allowClear: true });
            editor.value = "2";
            document.querySelector<HTMLElement>(".select2-choice .select2-search-choice-close").click();
            expect(editor.value).toBeFalsy();
            await load();
            expect(editor.value).toBeFalsy();
        });

        it("keeps the bits of removed members of a set of flags", () => {
            const editor = enumEditor({ enumType: Kind, multiple: true, flags: true });
            editor.flagsValue = 9 | 32;
            expect(editor.flagsValue).toBe(41);
            expect(unlisted()).toEqual(["8", "32"]);
            const other = enumEditor({ enumType: Kind, multiple: true, flags: true, keepUnlistedValues: false });
            other.flagsValue = 9;
            expect(other.flagsValue).toBe(1);
        });
    });

    it("follows the default of the editors, which an editor can override", async () => {
        ComboboxEditor.defaults.keepUnlistedValues = true;
        try {
            const editor = service({}, find), other = service({ keepUnlistedValues: false }, find);
            editor.value = "9";
            other.value = "9";
            await wait();
            expect(editor.value).toBe("9");
            expect(other.value).toBe("");
        }
        finally {
            delete ComboboxEditor.defaults.keepUnlistedValues;
        }
    });
});

describe("the values of a multiple editor whose names are not loaded", () => {
    it.each([[true, false], [true, true], [false, false]])("are kept when another item is selected and removed (check list: %s, load fails: %s)", async (checkList, fails) => {
        let load: () => void;
        const editor = service({ multiple: true, checkList }, query => query.idList ?
            new Promise((resolve, reject) => load = () => fails ? reject(new Error("failed")) : resolve({ items: three.slice(0, 2), more: false })) :
            Promise.resolve({ items: three, more: false }));
        editor.values = ["1", "2"];
        if (fails) {
            load();
            await wait();
        }
        const select2 = (editor.domNode as any).select2;
        select2.onSelect({ id: "3", text: "Three" }, { noFocus: true });
        expect(editor.values).toEqual(["1", "2", "3"]);
        if (!fails) {
            load();
            await wait();
            expect(editor.values).toEqual(["1", "2", "3"]);
            expect(editor.text).toBe("One, Two, Three");
        }
        if (checkList)
            select2.unselectById("3");
        else
            select2.unselect(document.querySelectorAll(".select2-search-choice")[2]);
        expect(editor.values).toEqual(["1", "2"]);
        editor.destroy();
    });
});

describe("the items of a service", () => {
    it("are not selected if they are not the ones of the value", async () => {
        const editor = service({}, async () => ({ items: three, more: false }));
        editor.value = "3";
        await wait();
        expect([editor.value, editor.text]).toEqual(["3", "Three"]);

        const multiple = service({ multiple: true }, async () => ({ items: three, more: false }));
        multiple.values = ["3", "2"];
        await wait();
        expect(multiple.values).toEqual(["3", "2"]);
    });

    it("are found if the case of their ID is another one", async () => {
        const editor = service({}, async () => ({ items: [{ id: "ABC", text: "Letters" }], more: false }));
        editor.value = "abc";
        await wait();
        expect([editor.value, editor.text]).toEqual(["ABC", "Letters"]);
    });

    it("can be searched again after an error", async () => {
        let fail = true;
        const editor = service({}, async () => {
            if (fail)
                throw new Error("failed");
            return { items: three, more: false };
        });
        editor.openDropdown();
        await wait(5);
        expect(document.querySelector(".select2-ajax-error")).toBeTruthy();
        expect(document.querySelector(".select2-searching")).toBeNull();
        search("o");
        await wait(5);
        fail = false;
        search("o");
        await wait(5);
        expect(results()).toEqual(["One", "Two", "Three"]);
        editor.destroy();
    });

    it("don't include a page of an old search, and are asked once for a page", async () => {
        const calls: { query: ComboboxSearchQuery, resolve: (x: Result) => void }[] = [];
        const editor = service({ pageSize: 2 }, query => new Promise(resolve => calls.push({ query, resolve })));
        editor.openDropdown();
        await wait(5);
        calls[0].resolve({ items: three.slice(0, 2), more: true });
        await wait(20);
        const select2 = (editor.domNode as any).select2;
        select2.loadMoreIfNeeded();
        await wait(5);
        expect(calls.length).toBe(2);
        search("x");
        await wait(5);
        calls[2].resolve({ items: [{ id: 9, text: "x9" }], more: false });
        await wait(5);
        calls[1].resolve({ items: three.slice(2), more: false });
        await wait(5);
        expect(results()).toEqual(["x9"]);
        editor.destroy();
    });

    it.each([{ autoComplete: true }, { inplaceAdd: true }])("are not offered again as a new one with %j", async options => {
        const editor = service(options, async () => ({ items: three, more: false }));
        editor.openDropdown();
        await wait(5);
        search("one");
        await wait(5);
        expect(results().filter(x => !three.some(y => y.text === x))).toEqual([]);
        search("other");
        await wait(5);
        expect(results().length).toBe(4);
        editor.destroy();
    });

    it("wait for the typeDelay option", () => {
        expect(service({ typeDelay: 2000 }, null)["getComboboxOptions"]().typeDelay).toBe(2000);
        expect(service({}, null)["getComboboxOptions"]().typeDelay).toBe(Combobox.defaults.typeDelay);
    });

    it("can come after the editor is destroyed", async () => {
        let resolve: (x: Result) => void;
        const editor = service({}, () => new Promise(r => resolve = r));
        editor.openDropdown();
        await wait(5);
        editor.destroy();
        resolve({ items: three, more: false });
        await wait();
        expect(() => editor.value = "1").not.toThrow();
    });
});

describe("the change event of a dropdown", () => {
    it("is raised once when its value is cleared, and not when it is empty", () => {
        const editor = select({ items: ["1", "2"] });
        const changed = countChanges(editor);
        editor.value = null;
        editor.value = "";
        expect(changed).not.toHaveBeenCalled();
        editor.value = "1";
        expect(changed).toHaveBeenCalledTimes(1);
        editor.value = null;
        expect(changed).toHaveBeenCalledTimes(2);
        editor.value = "2";
        Combobox.getInstance(editor.domNode).setValue(null);
        expect(changed).toHaveBeenCalledTimes(3);
        expect(editor.value).toBeFalsy();
    });

    it("comes when the user clears it", () => {
        const editor = select({ items: ["1", "2"], allowClear: true });
        editor.value = "1";
        const changed = countChanges(editor);
        (editor.domNode as any).select2.clear();
        expect(changed).toHaveBeenCalledOnce();
        expect(editor.value).toBe("");
    });
});

describe("Combobox.getInstance", () => {
    it("stops a value that is still loading when it is cleared", async () => {
        let resolve: (x: Result) => void;
        const editor = service({}, () => new Promise(r => resolve = r));
        editor.value = "1";
        Combobox.getInstance(editor.domNode).setValue(null);
        resolve?.({ items: three, more: false });
        await wait();
        expect(editor.value).toBe("");
    });
});

describe("the items of a SelectEditor", () => {
    it("can be numbers", () => {
        const editor = select({ items: [1, 2, [3, "Three"]] });
        expect(editor.items.map((x: any) => [x.id, x.text])).toEqual([["1", "1"], ["2", "2"], ["3", "Three"]]);
        editor.value = "2";
        expect(editor.text).toBe("2");
    });

    it("keep the values they still have when they are changed", () => {
        const editor = select({ multiple: true, items: [["1", "One"], ["2", "Two"], ["3", "Three"]] });
        editor.values = ["2", "1"];
        const changed = countChanges(editor);
        editor.setItems([["1", "First"], ["2", "Second"]]);
        expect(editor.values).toEqual(["2", "1"]);
        expect(editor.text).toBe("Second, First");
        expect(changed).not.toHaveBeenCalled();
        editor.setItems([["1", "First"]]);
        expect(editor.values).toEqual(["1"]);

        const single = select({ items: [["1", "One"]] });
        single.value = "1";
        single.setItems([["1", "First"]]);
        expect(single.text).toBe("First");
        single.setItems([]);
        expect(single.value).toBeFalsy();
    });

    it("are not removed from the array of the caller", () => {
        const items = [{ id: "1", text: "One" }];
        const editor = select({});
        editor.items = items;
        editor.clearItems();
        expect(items.length).toBe(1);
        expect(editor.items).toEqual([]);
    });

    it("keep the order of a value that also has own ones", () => {
        const editor = select({ multiple: true, autoComplete: true, items: ["1", "2"] });
        editor.values = ["zzz", "1", "foo", "2"];
        expect(editor.values).toEqual(["zzz", "1", "foo", "2"]);
    });

    it("are set quickly for many values", () => {
        const items = Array.from({ length: 1000 }, (_, i) => String(i));
        const editor = select({ multiple: true, items });
        const setVal = vi.spyOn((editor.domNode as any).select2, "setVal");
        editor.values = items;
        expect(editor.values.length).toBe(1000);
        expect(setVal.mock.calls.length).toBeLessThan(10);
    });
});

describe("DateYearEditor", () => {
    it("keeps a year that is not in its list, only for the record that has it", () => {
        const editor = new DateYearEditor({ element: append, minYear: "2020", maxYear: "2022", descending: true });
        editor.value = "2005";
        expect(editor.value).toBe("2005");
        expect(editor.items.map(x => x.id)).toEqual(["2022", "2021", "2020", "2005"]);
        editor.value = "2021";
        expect(editor.items.map(x => x.id)).toEqual(["2022", "2021", "2020"]);
        editor.value = "abc";
        expect(editor.value).toBeFalsy();
    });
});

describe("LookupEditor", () => {
    const setItems = () => setScriptData("Lookup.ComboItems", new Lookup({ idField: "Id", textField: "Name" },
        [{ Id: 1, Name: "One", Parent: 1, Css: "text-danger" }, { Id: 2, Name: "Two", Parent: 2 }]));
    const lookup = async (options: any) => {
        const editor = new LookupEditor({ lookupKey: "ComboItems", element: append, ...options });
        await editor.initAsync();
        return editor;
    };

    it("uses the field of the CSS class", async () => {
        setItems();
        const editor = await lookup({ cssClassField: "Css" });
        expect(editor.items.map(x => x.cssClass)).toEqual(["text-danger", undefined]);
    });

    it("follows only the last parent", async () => {
        setItems();
        const first = await lookup({ id: "First" });
        const second = await lookup({ id: "Second" });
        const editor = await lookup({ cascadeFrom: "First", cascadeField: "Parent" });
        editor.cascadeFrom = "Second";
        EditorUtils.setValue(second, 2);
        EditorUtils.setValue(first, 1);
        expect(editor.cascadeValue).toBe("2");
    });
});

describe("Select2", () => {
    it("says that there is nothing left when all items are selected", async () => {
        const editor = select({ multiple: true, items: ["1", "2"] });
        editor.values = ["1", "2"];
        editor.openDropdown();
        await wait(5);
        expect(document.querySelectorAll("#select2-drop .select2-no-results").length).toBe(1);
        (editor.domNode as any).select2.close();
        editor.values = ["1"];
        editor.openDropdown();
        await wait(5);
        expect(document.querySelectorAll("#select2-drop .select2-no-results").length).toBe(0);
        editor.destroy();
    });

    it("doesn't take Enter of an input method", async () => {
        const editor = select({ multiple: true, items: ["1", "2"] });
        editor.openDropdown();
        await wait(5);
        const input = document.querySelector<HTMLInputElement>("input.select2-input");
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, isComposing: true }));
        expect(editor.values).toEqual([]);
        input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        expect(editor.values).toEqual(["1"]);
        editor.destroy();
    });

    it("has an event name without the characters of its ID", () => {
        const editor = select({ id: "a-b.c:d", items: ["1"] });
        expect((editor.domNode as any).select2.containerEventName).toBe("s2id_a_b_c_d");
    });

    it.each([
        ["Stra\u00dfe Nord", "nord", "Nord"],
        ["Stra\u00dfe", "ss", "\u00df"],
        ["\u00c6r\u00f8 by", "by", "by"],
        ["\uc11c\uc6b8 \uac15\ub0a8", "\uac15\ub0a8", "\uac15\ub0a8"],
        ["\u0130stanbul \u015ei\u015fli", "sisli", "\u015ei\u015fli"],
        ["Cafe\u0301 x", "cafe", "Cafe\u0301"],
        ["Plain text", "text", "text"]
    ])("marks the found part of %s for %s", (text, term, expected) => {
        const div = document.createElement("div");
        div.append(Select2.highlightMatch(text, term) as Node);
        expect(div.querySelector(".select2-match").textContent).toBe(expected);
        expect(div.textContent).toBe(text);
    });
});
