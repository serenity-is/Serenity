import { afterEach, describe, expect, it, vi } from "vitest";
import { type PropertyItem, type PropertyItemsData } from "../../base";
import { unmockBSAndJQuery } from "../../test/mocks";
import { Attributes } from "../../types/attributes";
import { StringEditor } from "../editors/stringeditor";
import { EntityDialog } from "./entitydialog";

// the editor of the fields
StringEditor;

function mockBS5Plus() {
    const modal = vi.fn(function (div: HTMLElement, opt: any) {
        return (div as any).modalInstance = { opt, dispose: vi.fn(), show: vi.fn(), hide: vi.fn() };
    }) as any;
    modal.VERSION = "5.3.2";
    modal.getInstance = (el: HTMLElement) => (el as any).modalInstance;
    (window as any)["bootstrap"] = { Modal: modal };
}

const fields = (count: number): PropertyItem[] => Array.from({ length: count }, (_, i) => ({ name: "F" + i, editorType: "String" }));

class SmallDialog extends EntityDialog<any, any> {
    static fieldCount = 3;
    getPropertyItemsData(): PropertyItemsData { return { items: fields(SmallDialog.fieldCount), additionalItems: [] }; }
    protected override getIdProperty() { return "ID"; }
}

class PanelOfItsOwn extends SmallDialog {
    static override[Symbol.typeInfo] = this.registerClass("Test.PanelOfItsOwn", [Attributes.panel(true)]);
}

const isPanel = (dialog: EntityDialog<any, any>) => !!dialog.domNode.closest(".s-Panel");

afterEach(() => {
    EntityDialog.defaultOptions.smallFormFields = null;
    SmallDialog.fieldCount = 3;
    unmockBSAndJQuery();
    vi.restoreAllMocks();
    document.body.replaceChildren();
});

describe("EntityDialog small forms", () => {
    it("opens a small form as a modal dialog, though the entity dialogs open as panels", async () => {
        mockBS5Plus();
        const dialog = await new SmallDialog({}).initAsync();
        dialog.dialogOpen();
        expect(isPanel(dialog)).toBe(false);
        expect(dialog.domNode.closest(".modal")).not.toBeNull();
    });

    it("opens a larger form as a panel", async () => {
        mockBS5Plus();
        SmallDialog.fieldCount = 7;
        const dialog = await new SmallDialog({}).initAsync();
        dialog.dialogOpen();
        expect(isPanel(dialog)).toBe(true);
    });

    it("keeps a panel that the class asks for, or the opener asks for", async () => {
        mockBS5Plus();
        const own = await new PanelOfItsOwn({}).initAsync();
        own.dialogOpen();
        expect(isPanel(own)).toBe(true);

        const asked = await new SmallDialog({}).initAsync();
        asked.dialogOpen(true);
        expect(isPanel(asked)).toBe(true);
    });

    it("follows the limit of the default options, and 0 turns it off", async () => {
        mockBS5Plus();
        EntityDialog.defaultOptions.smallFormFields = 2;
        const over = await new SmallDialog({}).initAsync();
        over.dialogOpen();
        expect(isPanel(over)).toBe(true);

        EntityDialog.defaultOptions.smallFormFields = 0;
        const off = await new SmallDialog({}).initAsync();
        off.dialogOpen();
        expect(isPanel(off)).toBe(true);
    });
});
