import { describe, expect, it, vi } from "vitest";
import { Fluent } from "../../base";
import { Toolbar, ToolButton } from "./toolbar";

describe("Toolbar action states", () => {
    function button(toolbar: Toolbar, cls: string): HTMLElement {
        return toolbar.findButton(cls).getNode();
    }

    function isHidden(toolbar: Toolbar, cls: string): boolean {
        return !!button(toolbar, cls).hidden;
    }

    function isDisabled(toolbar: Toolbar, cls: string): boolean {
        return button(toolbar, cls).classList.contains("disabled");
    }

    function createToolbar(buttons: ToolButton[]) {
        return new Toolbar({ buttons }).init();
    }

    it("hides the buttons with the action, and shows them again", () => {
        const toolbar = createToolbar([{ action: "a", cssClass: "a" }, { action: "b", cssClass: "b" }]);
        expect(toolbar.isActionHidden("a")).toBe(false);

        toolbar.setActionHidden("a", true);
        expect(isHidden(toolbar, "a")).toBe(true);
        expect(isHidden(toolbar, "b")).toBe(false);
        expect(toolbar.isActionHidden("a")).toBe(true);
        expect(toolbar.isActionHidden("b")).toBe(false);

        toolbar.setActionHidden("a", false);
        expect(isHidden(toolbar, "a")).toBe(false);
        expect(toolbar.isActionHidden("a")).toBe(false);
    });

    it("keeps a button hidden while any reason hides it", () => {
        const toolbar = createToolbar([{ action: "a", cssClass: "a" }]);
        toolbar.setActionHidden("a", true, "one");
        toolbar.setActionHidden("a", true, "two");
        toolbar.setActionHidden("a", true);
        expect(toolbar.isActionHidden("a", "one")).toBe(true);
        expect(toolbar.isActionHidden("a", "three")).toBe(false);

        toolbar.setActionHidden("a", false, "one");
        expect(isHidden(toolbar, "a")).toBe(true);
        expect(toolbar.isActionHidden("a", "one")).toBe(false);

        // showing it without a reason does not undo the reasons
        toolbar.setActionHidden("a", false);
        expect(isHidden(toolbar, "a")).toBe(true);
        toolbar.setActionHidden("a", null);

        // a reason that is not set changes nothing
        toolbar.setActionHidden("a", false, "three");
        expect(isHidden(toolbar, "a")).toBe(true);

        toolbar.setActionHidden("a", false, "two");
        expect(isHidden(toolbar, "a")).toBe(false);
    });

    it("combines with the visible callback of the button", () => {
        let visible = true;
        const toolbar = createToolbar([{ action: "a", cssClass: "a", visible: () => visible }]);
        toolbar.setActionHidden("a", true, "x");

        // the callback shows it on update, the reason hides it again
        toolbar.updateInterface();
        expect(isHidden(toolbar, "a")).toBe(true);

        // when the reason goes while the callback hides it, it stays hidden
        visible = false;
        toolbar.updateInterface();
        toolbar.setActionHidden("a", false, "x");
        expect(isHidden(toolbar, "a")).toBe(true);

        visible = true;
        toolbar.updateInterface();
        expect(isHidden(toolbar, "a")).toBe(false);
    });

    it("shows a button whose visible is false when told without a reason, and leaves it to visible again with null", () => {
        // like the clone button of a dialog, which is hidden unless the dialog shows it
        const toolbar = createToolbar([
            { action: "clone", cssClass: "clone", visible: () => false },
            { action: "b", cssClass: "b", visible: false }
        ]);
        expect(isHidden(toolbar, "clone")).toBe(false); // the callback runs on update
        toolbar.updateInterface();
        expect(isHidden(toolbar, "clone")).toBe(true);

        toolbar.setActionHidden("clone", false);
        toolbar.setActionHidden("b", false);
        expect(isHidden(toolbar, "clone")).toBe(false);
        expect(isHidden(toolbar, "b")).toBe(false);
        expect(toolbar.isActionHidden("clone")).toBe(false);

        // it stays shown when the callback hides it on update
        toolbar.updateInterface();
        expect(isHidden(toolbar, "clone")).toBe(false);

        // a reason still hides it, and it is shown again without the reason
        toolbar.setActionHidden("clone", true, "x");
        expect(isHidden(toolbar, "clone")).toBe(true);
        toolbar.setActionHidden("clone", false, "x");
        expect(isHidden(toolbar, "clone")).toBe(false);

        toolbar.setActionHidden("clone", true);
        expect(isHidden(toolbar, "clone")).toBe(true);
        expect(toolbar.isActionHidden("clone")).toBe(true);

        toolbar.setActionHidden("clone", false);
        toolbar.setActionHidden("clone", null);
        toolbar.setActionHidden("b", null);
        expect(isHidden(toolbar, "clone")).toBe(true);
        expect(isHidden(toolbar, "b")).toBe(true);
    });

    it("enables a button whose disabled is true when told without a reason", () => {
        const toolbar = createToolbar([{ action: "a", cssClass: "a", disabled: () => true }]);
        toolbar.updateInterface();
        expect(isDisabled(toolbar, "a")).toBe(true);

        toolbar.setActionDisabled("a", false);
        toolbar.updateInterface();
        expect(isDisabled(toolbar, "a")).toBe(false);

        toolbar.setActionDisabled("a", true, "x");
        expect(isDisabled(toolbar, "a")).toBe(true);
        toolbar.setActionDisabled("a", null, "x");
        expect(isDisabled(toolbar, "a")).toBe(false);

        toolbar.setActionDisabled("a", null);
        expect(isDisabled(toolbar, "a")).toBe(true);
    });

    it("does not show a button with visible false, or one that something else hid, when a reason goes", () => {
        const toolbar = createToolbar([{ action: "a", cssClass: "a", visible: false }, { action: "b", cssClass: "b" }]);
        Fluent.toggle(button(toolbar, "b"), false);

        toolbar.setActionHidden("a", true, "x");
        toolbar.setActionHidden("b", true, "x");
        toolbar.setActionHidden("a", false, "x");
        toolbar.setActionHidden("b", false, "x");
        toolbar.updateInterface();

        expect(isHidden(toolbar, "a")).toBe(true);
        expect(isHidden(toolbar, "b")).toBe(true);
    });

    it("does not touch the buttons of actions with no reasons", () => {
        const visible = vi.fn(() => true);
        const toolbar = createToolbar([{ action: "a", cssClass: "a", visible }, { action: "b", cssClass: "b" }]);
        toolbar.setActionHidden("b", true);
        toolbar.setActionHidden("b", false);
        expect(visible).not.toHaveBeenCalled();
    });

    it("disables the buttons with the action, combined with their own disabled", () => {
        let disabled = false;
        const toolbar = createToolbar([
            { action: "a", cssClass: "a", disabled: () => disabled },
            { action: "b", cssClass: "b", disabled: true },
            { action: "c", cssClass: "c" }
        ]);

        toolbar.setActionDisabled("a", true, "x");
        toolbar.setActionDisabled("b", true, "x");
        toolbar.setActionDisabled("c", true, "x");
        toolbar.setActionDisabled("c", true, "y");
        expect(toolbar.isActionDisabled("a")).toBe(true);
        expect(toolbar.isActionDisabled("c", "y")).toBe(true);
        expect(isDisabled(toolbar, "a")).toBe(true);
        expect(isDisabled(toolbar, "c")).toBe(true);

        // the callback enables it on update, the reason disables it again
        toolbar.updateInterface();
        expect(isDisabled(toolbar, "a")).toBe(true);

        toolbar.setActionDisabled("c", false, "x");
        expect(isDisabled(toolbar, "c")).toBe(true);
        toolbar.setActionDisabled("c", false, "y");
        expect(isDisabled(toolbar, "c")).toBe(false);

        disabled = true;
        toolbar.setActionDisabled("a", false, "x");
        toolbar.setActionDisabled("b", false, "x");
        expect(isDisabled(toolbar, "a")).toBe(true);
        expect(isDisabled(toolbar, "b")).toBe(true);
        expect(toolbar.isActionDisabled("a")).toBe(false);
    });

    it("does not call the onClick of a button disabled for a reason", () => {
        const onClick = vi.fn();
        const toolbar = createToolbar([{ action: "a", cssClass: "a", onClick }]);
        toolbar.setActionDisabled("a", true);
        button(toolbar, "a").click();
        expect(onClick).not.toHaveBeenCalled();
        toolbar.setActionDisabled("a", false);
        button(toolbar, "a").click();
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("applies to a button created later, and to one placed outside the toolbar", () => {
        const outside = document.createElement("div");
        const toolbar = new Toolbar({
            buttons: [{ action: "add", cssClass: "add-button" }],
            buttonElement: (el, tb) => tb.action === "add" && outside.appendChild(el)
        }).init();

        toolbar.setActionHidden("add", true);
        toolbar.setActionDisabled("late", true);
        toolbar.setActionHidden("late", true);
        expect(outside.querySelector<HTMLElement>(".add-button").hidden).toBe(true);

        const late = toolbar.createButton(toolbar.domNode.querySelector(".tool-group"), { action: "late", cssClass: "late" });
        expect(late.hidden).toBe(true);
        expect(late.classList.contains("disabled")).toBe(true);

        toolbar.setActionHidden("late", false);
        toolbar.setActionHidden("add", false);
        expect(late.hidden).toBe(false);
        expect(outside.querySelector<HTMLElement>(".add-button").hidden).toBe(false);
    });

    it("ignores buttons without an action, empty actions, and calls after destroy", () => {
        const toolbar = createToolbar([{ cssClass: "a" }]);
        toolbar.setActionHidden(null, true);
        toolbar.setActionHidden("", true);
        expect(isHidden(toolbar, "a")).toBe(false);
        expect(toolbar.isActionHidden(null)).toBe(false);

        toolbar.destroy();
        expect(() => toolbar.setActionHidden("a", true)).not.toThrow();
        expect(() => toolbar.setActionDisabled("a", true)).not.toThrow();
        expect(toolbar.isActionHidden("a")).toBe(false);
    });
});
