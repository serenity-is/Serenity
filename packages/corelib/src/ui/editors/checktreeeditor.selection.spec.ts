import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Lookup, setScriptData } from "../../base";
import { CheckLookupEditor } from "./checktreeeditor";
import { EditorUtils } from "./editorutils";
import { LookupEditor } from "./lookupeditor";

const items = [{ Id: 1, Name: "One", Parent: 1 }, { Id: 2, Name: "Two", Parent: 1 }, { Id: 3, Name: "Three", Parent: 2 }];
const setItems = (value: any[]) => setScriptData("Lookup.CheckItems", new Lookup({ idField: "Id", textField: "Name" }, value));

beforeEach(() => setItems(items));
afterEach(() => document.body.replaceChildren());

async function create(options: any = {}, type: any = CheckLookupEditor) {
    const editor = new type({ lookupKey: "CheckItems", ...options, element: (el: HTMLElement) => { document.body.append(el); } });
    await editor.initAsync();
    const changed = vi.fn();
    editor.domNode.addEventListener("change", changed);
    return { editor, changed, selectAll: () => editor.domNode.querySelector(".select-all-button").click() };
}

describe("the selection of a CheckLookupEditor", () => {
    it("stays when its items are loaded again", async () => {
        const { editor, changed } = await create();
        editor.value = ["1", "3"];
        setItems([...items, { Id: 4, Name: "Four", Parent: 1 }]);
        expect(editor.value).toEqual(["1", "3"]);
        expect(changed).not.toHaveBeenCalled();
    });

    it("is not lost while its items are not loaded", async () => {
        setItems([]);
        const { editor } = await create();
        editor.value = "1,2";
        expect(editor.value).toEqual(["1", "2"]);
        setItems(items);
        expect(editor.value).toEqual(["1", "2"]);
        editor.value = null;
        setItems(items.slice());
        expect(editor.value).toEqual([]);
    });

    it("is cleared by another cascade or filter value", async () => {
        const { editor } = await create({ cascadeField: "Parent" });
        editor.cascadeValue = 1;
        editor.value = ["1", "2"];
        editor.cascadeValue = 2;
        editor.cascadeValue = 1;
        expect(editor.value).toEqual([]);

        const filtered = (await create({ filterField: "Parent" })).editor;
        filtered.value = ["1"];
        filtered.filterValue = 1;
        expect(filtered.value).toEqual([]);
    });

    it("can be given as the initial value", async () => {
        const { editor } = await create({ initialValue: ["2"] });
        expect(editor.value).toEqual(["2"]);
    });
});

describe("Select All of a CheckLookupEditor", () => {
    it("raises a change event", async () => {
        const { editor, changed, selectAll } = await create({ showSelectAll: true });
        selectAll();
        expect(editor.value).toEqual(["1", "2", "3"]);
        expect(changed).toHaveBeenCalledOnce();
        selectAll();
        expect(editor.value).toEqual([]);
        expect(changed).toHaveBeenCalledTimes(2);
    });

    it("does nothing while it is read-only", async () => {
        const { editor, changed, selectAll } = await create({ showSelectAll: true });
        editor.set_readOnly(true);
        selectAll();
        expect(editor.value).toEqual([]);
        expect(changed).not.toHaveBeenCalled();
    });

    it("selects only the items that are found", async () => {
        const { editor, selectAll } = await create({ showSelectAll: true });
        editor.value = ["1"];
        editor["searchText"] = "TWO";
        selectAll();
        expect(editor.value).toEqual(["1", "2"]);
        selectAll();
        expect(editor.value).toEqual(["1"]);
    });
});

describe("the options of a CheckLookupEditor", () => {
    it("can hide the search box and show Select All", async () => {
        const { editor } = await create({ showSelectAll: true, hideSearch: true });
        expect(editor.domNode.querySelector(".select-all-button")).toBeTruthy();
        expect(editor.domNode.querySelector("input")).toBeNull();
        expect((await create({ showSelectAll: true })).editor.domNode.querySelector("input")).toBeTruthy();
    });

    it("use the lookup key of a subclass", async () => {
        class Editor extends CheckLookupEditor {
            protected override getLookupKey() { return "CheckItems"; }
        }
        const { editor } = await create({ lookupKey: undefined }, Editor);
        expect(editor["view"].getItems().length).toBe(3);
    });

    it("follow only the last parent", async () => {
        const lookup = { lookupKey: "CheckItems" };
        const first = (await create({ ...lookup, id: "First" }, LookupEditor)).editor;
        const second = (await create({ ...lookup, id: "Second" }, LookupEditor)).editor;
        const { editor } = await create({ cascadeFrom: "First", cascadeField: "Parent" });
        editor.cascadeFrom = "Second";
        EditorUtils.setValue(second, 2);
        EditorUtils.setValue(first, 1);
        expect(editor.cascadeValue).toBe("2");
    });
});
