import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorHandling, setScriptData, type PropertyItem } from "../../base";
import { EditorTypeRegistry } from "../../types/editortyperegistry";
import { LookupEditor } from "../editors/lookupeditor";
import { StringEditor } from "../editors/stringeditor";
import { DialogAddons } from "../dialogs/dialogaddons";
import { checkValidationRules } from "../helpers/validationrules";
import { PropertyGrid } from "./propertygrid";
import { PropertyPanel } from "./propertypanel";
import { Widget } from "./widget";

// used by their names
void [LookupEditor, StringEditor];

const create = (items: PropertyItem[]) =>
    new PropertyGrid({ items, element: document.body.appendChild(document.createElement("div")) }).init();

afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
});

describe("PropertyGrid", () => {
    it("loads a field that depends on another one that is after it", () => {
        const lookup = (key: string, items: any[]) => setScriptData("Lookup." + key, { items, idField: "id", textField: "text" });
        lookup("PGCountry", [{ id: 1, text: "TR" }, { id: 2, text: "DE" }]);
        lookup("PGCity", [{ id: 10, country: 1, text: "Ankara" }, { id: 20, country: 2, text: "Berlin" }]);
        lookup("PGStreet", [{ id: 100, city: 10, text: "A" }, { id: 200, city: 20, text: "B" }]);
        const item = (name: string, lookupKey: string, cascadeFrom?: string, cascadeField?: string): PropertyItem =>
            ({ name, editorType: "Lookup", editorParams: { lookupKey, cascadeFrom, cascadeField } });
        const grid = create([item("Street", "PGStreet", "City", "city"), item("City", "PGCity", "Country", "country"), item("Country", "PGCountry")]);
        for (const [Country, City, Street] of [["2", "20", "200"], ["1", "10", "100"]]) {
            grid.load({ Country, City, Street });
            expect(grid.save()).toEqual({ Country, City, Street });
        }
        expect(grid.get_items().map(x => x.name)).toEqual(["Street", "City", "Country"]);

        // two fields that depend on each other don't keep it busy forever
        const loop = create([item("A", "PGCity", "B", "country"), item("B", "PGCity", "A", "country")]);
        expect(() => loop.load({ A: "10" })).not.toThrow();
        grid.destroy();
        loop.destroy();
    });

    it("opens and closes a category with the keyboard", () => {
        const grid = create([{ name: "A", editorType: "String", category: "Other", collapsible: true, collapsed: true }]);
        const title = grid.domNode.querySelector<HTMLElement>(".category-title");
        const press = (key: string) => title.dispatchEvent(new KeyboardEvent("keydown", { key, cancelable: true }));
        const state = () => [title.getAttribute("aria-expanded"), title.parentElement.classList.contains("collapsed")];
        expect([title.getAttribute("role"), title.tabIndex]).toEqual(["button", 0]);
        expect(state()).toEqual(["false", true]);
        press("Enter");
        expect(state()).toEqual(["true", false]);
        press(" ");
        expect(state()).toEqual(["false", true]);
        press("a");
        expect(state()).toEqual(["false", true]);
    });

    it("doesn't create an editor whose type is loaded after it is destroyed", async () => {
        const created = vi.fn();
        class LateEditor extends StringEditor { constructor(props: any) { super(props); created(); } }
        const type = Promise.resolve(LateEditor as any);
        create([{ name: "A", editorType: type }]).destroy();
        const grid = create([{ name: "A", editorType: type }]);
        await type;
        await Promise.resolve();
        expect(created).toHaveBeenCalledTimes(1);
        grid.destroy();
    });

    it("tells when the script of an editor can't be loaded", async () => {
        vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 120000 });
        try {
            vi.spyOn(console, "error").mockImplementation(() => { });
            const show = vi.spyOn(ErrorHandling, "showServiceError").mockImplementation(() => { });
            vi.spyOn(EditorTypeRegistry as any, "tryGetOrLoad").mockImplementation(() => Promise.reject(new TypeError("Failed to fetch")));
            await expect(EditorTypeRegistry.getOrLoad("Late")).rejects.toThrow("Failed to fetch");
            await expect(EditorTypeRegistry.getOrLoad("Later")).rejects.toThrow("Failed to fetch");
            expect(show).toHaveBeenCalledTimes(1);
        }
        finally {
            vi.useRealTimers();
        }
    });
});

describe("PropertyPanel", () => {
    class FormPanel extends PropertyPanel<any, any> {
        protected override getFormKey() { return "PropertyPanelLoading"; }
        protected override renderContents() {
            const id = this.useIdPrefix();
            return <form id={id.Form}><div id={id.PropertyGrid} /></form>;
        }
        get grid() { return this.propertyGrid; }
    }

    it("has the labels where the form class puts them", async () => {
        setScriptData("Form.PropertyPanelLoading", { items: [{ name: "A", editorType: "String" }], additionalItems: [], labelPlacement: "top" });
        const panel = await new FormPanel({}).initAsync();
        expect(panel.grid.domNode.classList.contains("s-labels-top")).toBe(true);
        panel.destroy();
    });

    it("is initialized once its editors are, when it defers its initialization", async () => {
        const previous = Widget.defaultDeferInit;
        Widget.defaultDeferInit = true;
        try {
            const type = new Promise<any>(resolve => setTimeout(() => resolve(StringEditor), 5));
            setScriptData("Form.PropertyPanelLoading", { items: [{ name: "A", editorType: type }], additionalItems: [] });
            const panel = await new FormPanel({}).initAsync();
            expect(panel.grid.get_editors()[0]).toBeInstanceOf(StringEditor);
            panel.destroy();
        }
        finally {
            Widget.defaultDeferInit = previous;
        }
    });
});

describe("pattern rule", () => {
    it("is left to the server when the browser can't read the pattern", () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => { });
        const check = (params: string, value: string) => checkValidationRules([{ rule: "Pattern", params }], value);
        expect(check("(?i)abc", "x")).toBeNull();
        expect(check("(?i)abc", "y")).toBeNull();
        expect(warn).toHaveBeenCalledTimes(1);
        expect(check("[a-c]+", "abc")).toBeNull();
        expect(check("[a-c]+", "abd")).toBeTruthy();
    });
});

describe("DialogAddons", () => {
    it("asks a source again after it failed", async () => {
        let calls = 0;
        DialogAddons.addSource(async type => {
            if (type !== "Test.FailingAddons")
                return [];
            if (++calls === 1)
                throw new Error("offline");
            return [{ Key: "History" }];
        });
        expect(await DialogAddons.getAddons("Test.FailingAddons")).toEqual([]);
        expect(await DialogAddons.getAddons("Test.FailingAddons")).toEqual([{ Key: "History" }]);
        await DialogAddons.getAddons("Test.FailingAddons");
        expect(calls).toBe(2);
    });
});
