import { describe, expect, it, vi } from "vitest";
import { commonIcons } from "../../base";
import { CommonActionKeys, Toolbar, type ToolbarOptions, type ToolButton } from "./toolbar";

class WidthToolbar extends Toolbar {
    width = 0;
    protected override getAvailableWidth() { return this.width; }
}

function create(buttons: ToolButton[], opt?: Partial<ToolbarOptions>) {
    return new WidthToolbar({ buttons, ...opt }).init();
}

const texts = (root: ParentNode, selector: string) => Array.from(root.querySelectorAll<HTMLElement>(selector)).map(x => x.textContent.trim());
const shownItems = (button: HTMLElement) => Array.from(button.querySelectorAll<HTMLElement>(".dropdown-menu > li"))
    .filter(li => !li.hidden && !(li.firstElementChild as HTMLElement).hidden)
    .map(li => li.classList.contains("tool-item-divider") ? "-" : li.textContent.trim());

describe("menu and split tool buttons", () => {
    it("a button with items is a menu that opens them", () => {
        const onA = vi.fn();
        const toolbar = create([{ title: "Export", cssClass: "export", items: [{ title: "A", action: "a", onClick: onA }, { title: "B", icon: "fa fa-b" }] }]);
        const button = toolbar.domNode.querySelector<HTMLElement>(".tool-button");
        expect(button.classList.contains("dropdown")).toBe(true);
        expect(button.classList.contains("menu-tool-button")).toBe(true);
        const toggle = button.querySelector(".button-inner");
        expect(toggle.getAttribute("data-bs-toggle")).toBe("dropdown");
        expect(toggle.classList.contains("dropdown-toggle")).toBe(true);
        expect(texts(button, ".dropdown-menu .tool-item")).toEqual(["A", "B"]);
        expect(button.querySelector(".tool-item i").className).toBe("fa fa-b");

        button.querySelector<HTMLElement>(".tool-item[data-action=a]").click();
        expect(onA).toHaveBeenCalledTimes(1);
    });

    it("a split button calls its onClick for its main part only", () => {
        const onMain = vi.fn(), onItem = vi.fn();
        const toolbar = create([{ title: "Save", type: "split", kind: "primary", onClick: onMain, items: [{ title: "Save & new", onClick: onItem }] }]);
        const button = toolbar.domNode.querySelector<HTMLElement>(".tool-button");
        expect(button.className).toContain("split-tool-button");
        expect(button.className).toContain("btn btn-primary");
        const caret = button.querySelector<HTMLElement>(".tool-button-caret");
        expect(caret.getAttribute("data-bs-toggle")).toBe("dropdown");
        expect(button.querySelector(".button-inner").hasAttribute("data-bs-toggle")).toBe(false);

        button.querySelector<HTMLElement>(".button-inner").click();
        expect(onMain).toHaveBeenCalledTimes(1);
        caret.click();
        button.querySelector<HTMLElement>(".tool-item").click();
        expect(onMain).toHaveBeenCalledTimes(1);
        expect(onItem).toHaveBeenCalledTimes(1);
    });

    it("does not call onClick of a disabled item, and stops the click that opens a disabled menu", () => {
        const onItem = vi.fn();
        const toolbar = create([{ title: "M", action: "m", items: [{ title: "A", disabled: true, onClick: onItem }] }]);
        const button = toolbar.domNode.querySelector<HTMLElement>(".tool-button");
        button.querySelector<HTMLElement>(".tool-item").click();
        expect(onItem).not.toHaveBeenCalled();

        toolbar.setActionDisabled("m", true);
        const reached = vi.fn();
        document.body.append(toolbar.domNode);
        document.addEventListener("click", reached);
        button.querySelector<HTMLElement>(".button-inner").click();
        document.removeEventListener("click", reached);
        toolbar.domNode.remove();
        expect(reached).not.toHaveBeenCalled();
    });

    it("puts danger items and items with a separator after a divider", () => {
        const toolbar = create([{ title: "M", items: [{ title: "A" }, { title: "B", separator: true }, { title: "D1", kind: "danger" }, { title: "D2", kind: "danger" }] }]);
        const button = toolbar.domNode.querySelector<HTMLElement>(".tool-button");
        expect(shownItems(button)).toEqual(["A", "-", "B", "-", "D1", "D2"]);
        expect(button.querySelectorAll(".tool-item.text-danger").length).toBe(2);
    });

    it("applies visible, disabled and the action states to the items, and hides stray dividers and an empty menu", () => {
        let showB = true;
        const toolbar = create([{ title: "M", items: [
            { title: "A", action: "a" }, { title: "B", action: "b", visible: () => showB }, { title: "D", action: "d", kind: "danger" }] }]);
        const button = toolbar.domNode.querySelector<HTMLElement>(".tool-button");
        expect(shownItems(button)).toEqual(["A", "B", "-", "D"]);

        toolbar.setActionHidden("d", true, "x");
        expect(shownItems(button)).toEqual(["A", "B"]);
        toolbar.setActionHidden("d", false, "x");
        toolbar.setActionHidden("a", true);
        showB = false;
        toolbar.updateInterface();
        expect(shownItems(button)).toEqual(["D"]);
        expect(button.classList.contains("no-items")).toBe(false);

        toolbar.setActionDisabled("d", true);
        expect(button.querySelector(".tool-item[data-action=d]").classList.contains("disabled")).toBe(true);
        toolbar.setActionHidden("d", true);
        expect(button.classList.contains("no-items")).toBe(true);
        toolbar.setActionHidden("a", null);
        expect(button.classList.contains("no-items")).toBe(false);
    });
});

describe("actions menu of a toolbar", () => {
    it("has no actions menu without a button that goes into it", () => {
        const toolbar = create([{ title: "A" }]);
        expect(toolbar.domNode.querySelector(".actions-menu-button")).toBeNull();
    });

    it("a button that is inActionsMenu is only an item of the menu, which is the last button", () => {
        const onDelete = vi.fn();
        const toolbar = create([
            { title: "Delete", cssClass: "delete-button", action: "delete", kind: "danger", inActionsMenu: true, onClick: onDelete },
            { title: "Save", cssClass: "save-button" },
            { title: "Clone", cssClass: "clone-button", inActionsMenu: true, separator: true }]);
        // an item of the danger kind stays the last of the menu, after a divider, also when others are added after it
        expect(texts(toolbar.domNode, ".tool-button")).toEqual(["Save", "CloneDelete"]);
        expect(shownItems(toolbar.domNode.querySelector(".actions-menu-button"))).toEqual(["Clone", "-", "Delete"]);
        toolbar.createButton(toolbar.domNode, { title: "History", inActionsMenu: true });
        expect(shownItems(toolbar.domNode.querySelector(".actions-menu-button"))).toEqual(["Clone", "History", "-", "Delete"]);
        const menu = toolbar.domNode.querySelector<HTMLElement>(".tool-button:last-child");
        expect(menu.dataset.action).toBe(CommonActionKeys.ActionsMenu);
        expect(menu.classList.contains("actions-menu-button")).toBe(true);
        expect(menu.querySelector(".button-inner").getAttribute("aria-label")).toBeTruthy();
        expect(menu.querySelector(".button-inner i").className).toBe(commonIcons.moreActions);

        const item = toolbar.findButton("delete-button").getNode();
        expect(item.classList.contains("tool-item")).toBe(true);
        item.click();
        expect(onDelete).toHaveBeenCalledTimes(1);

        toolbar.setActionHidden("delete", true);
        expect(shownItems(menu)).toEqual(["Clone", "History"]);
    });

    it("hides the actions menu while none of its items is shown", () => {
        const toolbar = create([{ title: "Clone", action: "clone", visible: false, inActionsMenu: true }]);
        const menu = toolbar.domNode.querySelector<HTMLElement>(".actions-menu-button");
        expect(menu.classList.contains("no-items")).toBe(true);
        toolbar.setActionHidden("clone", false);
        expect(menu.classList.contains("no-items")).toBe(false);
    });

    it("moves a button into the menu while the toolbar is narrower than its width", () => {
        const onClick = vi.fn();
        const toolbar = create([{ title: "Save" }, { title: "Print", action: "print", inActionsMenu: "md", onClick }, { title: "Mail", inActionsMenu: 500 }]);
        const print = toolbar.domNode.querySelector<HTMLElement>(".tool-button[data-action=print]");
        const menu = toolbar.domNode.querySelector<HTMLElement>(".actions-menu-button");
        // a toolbar with no width yet keeps its buttons
        expect(print.classList.contains("in-actions-menu")).toBe(false);
        expect(menu.classList.contains("no-items")).toBe(true);

        toolbar.width = 700;
        toolbar.updateActionsMenu();
        expect(print.classList.contains("in-actions-menu")).toBe(true);
        expect(shownItems(menu)).toEqual(["Print"]);
        expect(menu.classList.contains("no-items")).toBe(false);
        menu.querySelector<HTMLElement>(".tool-item[data-action=print]").click();
        expect(onClick).toHaveBeenCalledTimes(1);

        toolbar.width = 400;
        toolbar.updateActionsMenu();
        expect(shownItems(menu)).toEqual(["Print", "Mail"]);

        toolbar.width = 800;
        toolbar.updateActionsMenu();
        expect(print.classList.contains("in-actions-menu")).toBe(false);
        expect(menu.classList.contains("no-items")).toBe(true);

        // both the button and its item follow the action
        toolbar.setActionDisabled("print", true);
        expect(print.classList.contains("disabled")).toBe(true);
        expect(menu.querySelector(".tool-item[data-action=print]").classList.contains("disabled")).toBe(true);
    });

    it("the option of the toolbar tells it instead of the buttons, unless it returns undefined", () => {
        const toolbar = create([{ title: "A", action: "a", inActionsMenu: true }, { title: "B", action: "b" }, { title: "C", action: "c", inActionsMenu: true }],
            { inActionsMenu: tb => tb.action === "a" ? false : tb.action === "b" ? true : undefined, actionsMenuButton: { icon: "my-dots", title: "More" } });
        expect(texts(toolbar.domNode, ".tool-group > .tool-button > .button-inner")).toEqual(["A", "More"]);
        const menu = toolbar.domNode.querySelector<HTMLElement>(".actions-menu-button");
        expect(shownItems(menu)).toEqual(["B", "C"]);
        expect(menu.querySelector(".button-inner i").className).toBe("my-dots");
    });

    it("passes the actions menu button to buttonElement, and leaves menu and split buttons out of the menu", () => {
        const host = document.createElement("div");
        const toolbar = create([{ title: "A", inActionsMenu: true }, { title: "M", inActionsMenu: true, items: [{ title: "X" }] }],
            { buttonElement: (el, tb) => { if (tb.action === CommonActionKeys.ActionsMenu) host.append(el); } });
        expect(host.querySelector(".actions-menu-button")).not.toBeNull();
        expect(texts(toolbar.domNode, ".tool-group > .tool-button > .button-inner")).toEqual(["M"]);
        toolbar.destroy();
        expect(host.children.length).toBe(0);
    });
});
