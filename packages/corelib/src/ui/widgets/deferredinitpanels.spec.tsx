import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { scriptDataHooks, setScriptData, type PropertyItem } from "../../base";
import "../editors/booleaneditor";
import { CheckLookupEditor } from "../editors/checktreeeditor";
import { FilterDialog } from "../filtering/filterdialog";
import { FilterPanel } from "../filtering/filterpanel";
import { PropertyGrid } from "./propertygrid";
import { PropertyPanel } from "./propertypanel";
import { Widget } from "./widget";
import { addCustomAttribute } from "../../base";
import { Attributes } from "../../types/attributes";

// the tests start with Widget.defaultDeferInit off, and turn it on, or ask for deferring, where they say so
let defaultDeferInit: boolean;

beforeEach(() => {
    defaultDeferInit = Widget.defaultDeferInit;
    Widget.defaultDeferInit = false;
});

afterEach(() => {
    Widget.defaultDeferInit = defaultDeferInit;
    document.body.innerHTML = "";
});

describe("PropertyPanel deferring its initialization", () => {
    class TestPanel extends PropertyPanel<any, any> {
        protected override getPropertyItems(): PropertyItem[] {
            return [{ name: "Name", title: "Name" }];
        }
        protected override renderContents(): any {
            return <div id={this.idPrefix + "PropertyGrid"} />;
        }
    }

    it("has its form when init returns, not before", () => {
        class DeferredPanel extends TestPanel { static { addCustomAttribute(this, Attributes.deferInit()); } }
        const panel = new DeferredPanel({});
        expect(panel["propertyGrid"]).toBeUndefined();
        panel.init();
        expect(panel["propertyGrid"]).toBeDefined();
        expect(panel.domNode.querySelector("[name=Name]")).toBeTruthy();
        panel.destroy();
    });

    it("has its form when it is made in a subclass that sets nothing, which optional is not passed on to", () => {
        const panel = new TestPanel({ deferInit: true });
        expect(panel["propertyGrid"]).toBeDefined();
        panel.destroy();
    });
});

describe("PropertyPanel deferring its initialization, with a form to load", () => {
    class FormPanel extends PropertyPanel<any, any> {
        static { addCustomAttribute(this, Attributes.deferInit()); }
        protected override getFormKey() { return "DeferredInitPanelsTest.Form"; }
        protected override renderContents(): any {
            return <div id={this.idPrefix + "PropertyGrid"} />;
        }
    }

    afterEach(() => {
        scriptDataHooks.fetchScriptData = undefined;
        setScriptData("Form.DeferredInitPanelsTest.Form", undefined);
    });

    it("loads its form asynchronously, not with a blocking request", async () => {
        const requests: boolean[] = [];
        let resolve: () => void;
        scriptDataHooks.fetchScriptData = ((name: string, sync?: boolean) => {
            requests.push(!!sync);
            return sync ? { items: [{ name: "Name", title: "Name" }], additionalItems: [] } :
                new Promise(r => resolve = () => r({ items: [{ name: "Name", title: "Name" }], additionalItems: [] }));
        }) as any;

        const panel = new FormPanel({});
        const ready = panel.initAsync();
        expect(panel["propertyGrid"]).toBeUndefined();
        resolve();
        await ready;
        expect(panel.domNode.querySelector("[name=Name]")).toBeTruthy();
        expect(requests).toEqual([false]);
        panel.destroy();
    });

    it("has its form when init returns, if the form is loaded already", () => {
        setScriptData("Form.DeferredInitPanelsTest.Form", { items: [{ name: "Name", title: "Name" }], additionalItems: [] });
        const panel = new FormPanel({}).init();
        expect(panel.domNode.querySelector("[name=Name]")).toBeTruthy();
        panel.destroy();
    });
});

describe("FilterPanel and FilterDialog deferring their initialization", () => {
    it("the panel has its rows and buttons when init returns", () => {
        const panel = new FilterPanel({ deferInit: true });
        expect(panel["rowsDiv"]).toBeUndefined();
        panel.init();
        expect(panel["rowsDiv"]).toBeTruthy();
        panel.destroy();
    });

    it("the dialog has its panel when init returns", () => {
        const dialog = new FilterDialog({ deferInit: true });
        expect(dialog.get_filterPanel()).toBeUndefined();
        dialog.init();
        const panel = dialog.get_filterPanel();
        expect(panel).toBeDefined();
        expect(panel.showInitialLine).toBe(true);
        expect(panel["rowsDiv"]).toBeTruthy();
        dialog.destroy();
    });
});

describe("CheckLookupEditor deferring its initialization", () => {
    it("loads its items once it is initialized", async () => {
        setScriptData("Lookup.DeferredCheckTest", {
            items: [{ Id: 1, Name: "One" }, { Id: 2, Name: "Two" }],
            idField: "Id", textField: "Name", parentIdField: null
        });
        const editor = new CheckLookupEditor({ element: el => document.body.appendChild(el), lookupKey: "DeferredCheckTest", deferInit: true } as any);
        expect(editor.view).toBeUndefined();
        await editor.initAsync();
        expect(editor.view.getItems().map((x: any) => x.text)).toEqual(["One", "Two"]);
        editor.destroy();
    });
});

describe("Utility widgets that always initialize in their constructors", () => {
    it("a PropertyGrid has its editors when it is made, with the default on", () => {
        Widget.defaultDeferInit = true;
        const grid = new PropertyGrid({ idPrefix: "DeferredPanelsTest_", items: [{ name: "Name", title: "Name" }] });
        expect(grid.domNode.querySelector("[name=Name]")).toBeTruthy();
        grid.destroy();
    });

    it("keeps the values that are set before its editors are loaded", async () => {
        for (const how of ["load", "editor", "none"]) {
            let loaded: () => void;
            const loading = vi.spyOn(PropertyGrid.prototype, "getEditorsLoading").mockReturnValue(new Promise<void>(r => loaded = r));
            class SlowPanel extends PropertyPanel<any, any> {
                static { addCustomAttribute(this, Attributes.deferInit()); }
                protected override getPropertyItems(): PropertyItem[] {
                    return [{ name: "Name", title: "Name" }, { name: "Kind", title: "Kind", defaultValue: "x" }];
                }
                protected override renderContents(): any { return <div id={this.idPrefix + "PropertyGrid"} />; }
            }
            const panel = new SlowPanel({}).init();
            const input = panel.domNode.querySelector<HTMLInputElement>("[name=Name]");
            if (how === "load")
                panel["propertyGrid"].load({ Name: "set" });
            else if (how === "editor")
                input.value = "set";
            loaded();
            await panel.initAsync();
            loading.mockRestore();
            expect(input.value).toBe(how === "none" ? "" : "set");
            how !== "load" && expect(panel.domNode.querySelector<HTMLInputElement>("[name=Kind]").value).toBe("x");
            expect(Object.hasOwn(panel["propertyGrid"], "load")).toBe(false);
            panel.destroy();
        }
    });

    it("keeps a value that is set to false or cleared, and the default values of the others", async () => {
        let loaded: () => void;
        const loading = vi.spyOn(PropertyGrid.prototype, "getEditorsLoading").mockReturnValue(new Promise<void>(r => loaded = r));
        class SlowPanel extends PropertyPanel<any, any> {
            static { addCustomAttribute(this, Attributes.deferInit()); }
            protected override getPropertyItems(): PropertyItem[] {
                return [{ name: "On", editorType: "Boolean", defaultValue: true }, { name: "Other", editorType: "Boolean", defaultValue: true },
                    { name: "Kind", defaultValue: "x" }];
            }
            protected override renderContents(): any { return <div id={this.idPrefix + "PropertyGrid"} />; }
        }
        const panel = new SlowPanel({}).init();
        const input = (name: string) => panel.domNode.querySelector<HTMLInputElement>(`[name=${name}]`);
        input("On").checked = false;
        input("Kind").value = "";
        loaded();
        await panel.initAsync();
        loading.mockRestore();
        expect([input("On").checked, input("Other").checked, input("Kind").value]).toEqual([false, true, ""]);
        panel.destroy();
    });
});
