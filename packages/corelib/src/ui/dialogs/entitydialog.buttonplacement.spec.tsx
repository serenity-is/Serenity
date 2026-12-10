import { afterEach, describe, expect, it, vi } from "vitest";
import { type PropertyItemsData } from "../../base";
import { CommonActionKeys } from "../widgets/toolbar";
import { unmockBSAndJQuery } from "../../test/mocks";
import { EntityDialog } from "./entitydialog";

function mockBS5Plus() {
    const modal = vi.fn(function (div: HTMLElement, opt: any) {
        return (div as any).modalInstance = { opt, dispose: vi.fn(), show: vi.fn(), hide: vi.fn() };
    }) as any;
    modal.VERSION = "5.3.2";
    modal.getInstance = (el: HTMLElement) => (el as any).modalInstance;
    (window as any)["bootstrap"] = { Modal: modal };
}

function mockPropertyItemsData(): PropertyItemsData {
    return { items: [], additionalItems: [] };
}

class PlacedDialog extends EntityDialog<any, any> {
    getPropertyItemsData() { return mockPropertyItemsData(); }
    protected override getIdProperty() { return "ID"; }
    get tb() { return this.toolbar; }
    get footer() { return this.footerTools; }
}

const actions = (el: Element, selector = ":scope > .tool-button") =>
    Array.from(el?.querySelectorAll<HTMLElement>(selector) ?? []).map(x => x.dataset.action);

afterEach(() => {
    EntityDialog.defaultOptions.saveSplitButton = null;
    EntityDialog.defaultOptions.buttonPlacement = null;
    unmockBSAndJQuery();
    vi.restoreAllMocks();
    document.body.replaceChildren();
});

describe("EntityDialog button placement", () => {
    it("has all its buttons in the toolbar above the form by default", async () => {
        const dialog = await new PlacedDialog({}).initAsync();
        expect(dialog.footer).toBeUndefined();
        expect(dialog.tb.domNode.querySelector(".cancel-button")).toBeNull();
        expect(dialog.tb.domNode.querySelector("div.tool-button.delete-button")).not.toBeNull();
        dialog.dialogOpen(true);
        expect(dialog.tb.domNode.parentElement).toBe(dialog.domNode);
        dialog.destroy();
    });

    it("puts cancel and save in the footer, the toolbar in the title bar, and delete in the actions menu of a panel", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        const dialog = await new PlacedDialog({}).initAsync();
        expect(actions(dialog.footer)).toEqual([CommonActionKeys.Cancel, CommonActionKeys.SaveAndClose, CommonActionKeys.ApplyChanges]);
        expect(dialog.footer.querySelector(".save-and-close-button").classList.contains("btn-primary")).toBe(true);
        expect(dialog.tb.domNode.querySelector("div.tool-button.delete-button")).toBeNull();
        expect(dialog.tb.domNode.querySelector(".actions-menu-button .tool-item.delete-button.text-danger")).not.toBeNull();

        dialog.dialogOpen(true);
        const panel = dialog.domNode.closest(".s-Panel");
        expect(panel.classList.contains("s-has-footer-tools")).toBe(true);
        expect(panel.classList.contains("s-has-header-toolbar")).toBe(true);
        expect(dialog.footer.parentElement.classList.contains("panel-footer")).toBe(true);
        const titlebar = panel.querySelector(".panel-titlebar");
        expect(dialog.tb.domNode.parentElement).toBe(titlebar);
        expect(dialog.tb.domNode.previousElementSibling.classList.contains("panel-titlebar-text")).toBe(true);
        dialog.destroy();
    });

    it("places them in the header and footer of a modal as well", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        EntityDialog.defaultOptions.saveSplitButton = true;
        mockBS5Plus();
        const dialog = await new PlacedDialog({}).initAsync();
        dialog.dialogOpen(false);
        const content = dialog.domNode.closest(".modal-content");
        expect(dialog.footer.parentElement).toBe(content.querySelector(".modal-footer"));
        expect(dialog.tb.domNode.parentElement).toBe(content.querySelector(".modal-header"));
        expect(actions(dialog.footer)).toEqual([CommonActionKeys.Cancel, CommonActionKeys.SaveAndClose]);
        expect(dialog.footer.querySelector(".save-and-close-button.split-tool-button.btn-primary")).not.toBeNull();
        dialog.destroy();
    });

    it("closes the dialog with cancel, and still updates the buttons in the footer", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        const dialog = await new PlacedDialog({}).initAsync();
        dialog.dialogOpen(true);
        const save = dialog.footer.querySelector<HTMLElement>(".save-and-close-button");
        dialog.tb.setActionDisabled(CommonActionKeys.SaveAndClose, true);
        expect(save.classList.contains("disabled")).toBe(true);
        const close = vi.spyOn(dialog, "dialogClose").mockImplementation(() => { });
        dialog.footer.querySelector<HTMLElement>(".cancel-button").click();
        expect(close).toHaveBeenCalledWith("cancel");
        dialog.destroy();
    });
});

describe("EntityDialog toolbar in a narrow title bar", () => {
    class StayingDialog extends PlacedDialog {
        protected override getToolbarButtons() {
            return [...super.getToolbarButtons(),
                { title: "Ship", action: "ship", inActionsMenu: false as const },
                { title: "Invoice", action: "invoice" }];
        }
    }

    function mockWidth(width: number) {
        return vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
            return this.matches(".panel-titlebar, .modal-header") ? width : 0;
        });
    }

    const inToolbar = (dialog: PlacedDialog, action: string) =>
        dialog.tb.domNode.querySelector<HTMLElement>(`div.tool-button[data-action='${action}']`);

    it("keeps the buttons in a wide title bar", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        mockWidth(900);
        const dialog = await new StayingDialog({}).initAsync();
        dialog.dialogOpen(true);
        const titlebar = dialog.domNode.closest(".s-Panel").querySelector(".panel-titlebar");
        expect(titlebar.classList.contains("s-narrow-header")).toBe(false);
        expect(inToolbar(dialog, "invoice").classList.contains("in-actions-menu")).toBe(false);
        expect(inToolbar(dialog, "ship").classList.contains("in-actions-menu")).toBe(false);
        dialog.destroy();
    });

    it("moves them into the actions menu in a narrow one, except those with inActionsMenu false", async () => {
        EntityDialog.defaultOptions.buttonPlacement = true;
        mockWidth(400);
        const dialog = await new StayingDialog({}).initAsync();
        dialog.dialogOpen(true);
        const titlebar = dialog.domNode.closest(".s-Panel").querySelector(".panel-titlebar");
        expect(titlebar.classList.contains("s-narrow-header")).toBe(true);
        expect(inToolbar(dialog, "invoice").classList.contains("in-actions-menu")).toBe(true);
        expect(inToolbar(dialog, "ship").classList.contains("in-actions-menu")).toBe(false);
        const item = dialog.tb.domNode.querySelector<HTMLElement>(".actions-menu-button .tool-item[data-action='invoice']");
        expect(item).not.toBeNull();
        expect((item.parentElement as HTMLElement).hidden).toBe(false);
        expect(dialog.tb.domNode.querySelector(".actions-menu-button .tool-item[data-action='ship']")).toBeNull();
        // the buttons of the footer stay where they are
        expect(dialog.footer.querySelector(".save-and-close-button").classList.contains("in-actions-menu")).toBe(false);
        dialog.destroy();
    });

    it("leaves the toolbar above the form as it is", async () => {
        mockWidth(400);
        const dialog = await new StayingDialog({}).initAsync();
        dialog.dialogOpen(true);
        expect(inToolbar(dialog, "invoice").classList.contains("in-actions-menu")).toBe(false);
        expect(dialog.tb.domNode.querySelector(".actions-menu-button")).toBeNull();
        dialog.destroy();
    });
});

describe("dialog title content and subtitle", () => {
    class TitledDialog extends PlacedDialog {
        sub: any = null;
        protected override getEntityTitle() {
            return <>Order <b>11063</b> <span class="badge">Shipped</span></> as unknown as DocumentFragment;
        }
        protected override getEntitySubtitle() { return this.sub; }
        update() { this.updateTitle(); }
    }

    it("shows an element title and a subtitle, also when they are set before the dialog opens", async () => {
        const dialog = await new TitledDialog({}).initAsync();
        dialog.sub = "Bottom-Dollar Markets";
        dialog.update();
        expect(dialog.dialogTitle).toBe("Order 11063 Shipped");
        dialog.dialogOpen(true);
        const titlebar = dialog.domNode.closest(".s-Panel").querySelector(".panel-titlebar");
        expect(titlebar.querySelector(".panel-titlebar-text .badge").textContent).toBe("Shipped");
        expect(titlebar.querySelector(":scope > .subtitle-text").textContent).toBe("Bottom-Dollar Markets");
        expect(titlebar.classList.contains("has-subtitle")).toBe(true);

        dialog.sub = <span class="x">Other</span>;
        dialog.update();
        expect(titlebar.querySelectorAll(".subtitle-text").length).toBe(1);
        expect(titlebar.querySelector(".subtitle-text .x")).not.toBeNull();
        expect(titlebar.querySelector(".panel-titlebar-text .badge")).not.toBeNull();

        dialog.sub = null;
        dialog.update();
        expect(titlebar.querySelector(".subtitle-text")).toBeNull();
        expect(titlebar.classList.contains("has-subtitle")).toBe(false);

        dialog.dialogTitle = "Plain";
        expect(titlebar.querySelector(".panel-titlebar-text").textContent).toBe("Plain");
        expect(dialog.dialogTitle).toBe("Plain");
        dialog.destroy();
    });
});

describe("label placement of the form", () => {
    it("is passed to the property grid by entity and property dialogs", async () => {
        const { EntityDialog } = await import("./entitydialog");
        const { PropertyDialog } = await import("./propertydialog");
        for (const base of [EntityDialog, PropertyDialog] as any[]) {
            class D extends base {
                declare propertyItemsData: any;
                opt() { this.propertyItemsData = { items: [], labelPlacement: "top" }; return (this as any).getPropertyGridOptions(); }
            }
            expect(D.prototype.opt.call(Object.create(D.prototype)).labelPlacement).toBe("top");
        }
    });
});
