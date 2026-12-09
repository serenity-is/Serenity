import { describe, expect, it, vi } from "vitest";
import { Toolbar, type ToolButton } from "./toolbar";

class WidthToolbar extends Toolbar {
    width = 0;
    protected override getAvailableWidth() { return this.width; }
}

function create(buttons: ToolButton[]) {
    return new WidthToolbar({ buttons }).init();
}

describe("toggle tool buttons", () => {
    it("keeps its own state, starting with pressed, and tells it to onToggle", () => {
        const onToggle = vi.fn(), onClick = vi.fn();
        const toolbar = create([{ title: "Bold", type: "toggle", action: "bold", pressed: true, onToggle, onClick }]);
        const button = toolbar.domNode.querySelector<HTMLElement>(".tool-button");
        expect(button.classList.contains("toggle-tool-button")).toBe(true);
        expect(button.classList.contains("pressed")).toBe(true);
        expect(button.getAttribute("aria-pressed")).toBe("true");
        expect(toolbar.isActionPressed("bold")).toBe(true);

        button.click();
        expect(onToggle).toHaveBeenLastCalledWith(false, expect.anything());
        expect(onClick).toHaveBeenCalledTimes(1);
        expect(button.classList.contains("pressed")).toBe(false);
        expect(button.getAttribute("aria-pressed")).toBe("false");
        expect(toolbar.isActionPressed("bold")).toBe(false);

        button.click();
        expect(onToggle).toHaveBeenLastCalledWith(true, expect.anything());
        expect(button.classList.contains("pressed")).toBe(true);
    });

    it("with a function, shows the state of the application, also after updateInterface", () => {
        let on = false;
        const toolbar = create([{ title: "Cards", type: "toggle", action: "cards", pressed: () => on, onToggle: value => on = value }]);
        const button = toolbar.domNode.querySelector<HTMLElement>(".tool-button");
        expect(button.classList.contains("pressed")).toBe(false);
        button.click();
        expect(on).toBe(true);
        expect(button.classList.contains("pressed")).toBe(true);

        on = false;
        expect(button.classList.contains("pressed")).toBe(true);
        toolbar.updateInterface();
        expect(button.classList.contains("pressed")).toBe(false);

        // without an onToggle that changes the state, a click changes nothing
        const fixed = create([{ title: "Fixed", type: "toggle", pressed: () => false }]);
        const fixedButton = fixed.domNode.querySelector<HTMLElement>(".tool-button");
        fixedButton.click();
        expect(fixedButton.classList.contains("pressed")).toBe(false);
    });

    it("does not toggle while disabled, and setActionPressed sets it without calling onToggle", () => {
        const onToggle = vi.fn();
        const toolbar = create([{ title: "T", type: "toggle", action: "t", onToggle }]);
        const button = toolbar.domNode.querySelector<HTMLElement>(".tool-button");
        toolbar.setActionDisabled("t", true);
        button.click();
        expect(onToggle).not.toHaveBeenCalled();
        expect(button.classList.contains("pressed")).toBe(false);

        toolbar.setActionPressed("t", true);
        expect(button.classList.contains("pressed")).toBe(true);
        expect(toolbar.isActionPressed("t")).toBe(true);
        expect(onToggle).not.toHaveBeenCalled();
        expect(toolbar.isActionPressed("none")).toBe(false);
    });

    it("toggles with the Enter and Space keys", () => {
        const toolbar = create([{ title: "T", type: "toggle" }]);
        const button = toolbar.domNode.querySelector<HTMLElement>(".tool-button");
        expect(button.tabIndex).toBe(0);
        button.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
        expect(button.classList.contains("pressed")).toBe(true);
        button.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
        expect(button.classList.contains("pressed")).toBe(false);
    });
});

describe("switch tool buttons", () => {
    it("shows a switch with the title, which is on as checked tells", () => {
        const onToggle = vi.fn();
        const toolbar = create([{ title: "Show deleted", type: "switch", action: "deleted", checked: true, onToggle }]);
        const button = toolbar.domNode.querySelector<HTMLElement>(".tool-button");
        const input = button.querySelector<HTMLInputElement>("input.s-switch");
        expect(button.classList.contains("switch-tool-button")).toBe(true);
        expect(button.getAttribute("role")).toBe("switch");
        expect(button.getAttribute("aria-checked")).toBe("true");
        expect(input.checked).toBe(true);
        expect(button.textContent.trim()).toBe("Show deleted");

        button.click();
        expect(onToggle).toHaveBeenLastCalledWith(false, expect.anything());
        expect(input.checked).toBe(false);
        expect(button.getAttribute("aria-checked")).toBe("false");
        expect(toolbar.isActionPressed("deleted")).toBe(false);
    });
});

describe("toggles and switches in menus", () => {
    it("is an item with a check mark in a menu", () => {
        const toolbar = create([{ title: "View", items: [{ title: "Wrap", type: "toggle", action: "wrap", pressed: true }, { title: "Plain" }] }]);
        const item = toolbar.domNode.querySelector<HTMLElement>(".tool-item[data-action=wrap]");
        expect(item.classList.contains("tool-item-check")).toBe(true);
        expect(item.getAttribute("role")).toBe("menuitemcheckbox");
        expect(item.classList.contains("checked")).toBe(true);
        expect(item.querySelector(".tool-item-checkmark")).not.toBeNull();
        expect(toolbar.domNode.querySelectorAll(".tool-item-checkmark").length).toBe(1);

        item.click();
        expect(item.classList.contains("checked")).toBe(false);
        expect(item.getAttribute("aria-checked")).toBe("false");
        expect(toolbar.isActionPressed("wrap")).toBe(false);
    });

    it("the button and its item in the actions menu share one state", () => {
        const onToggle = vi.fn();
        const toolbar = create([{ title: "Deleted", type: "switch", action: "deleted", inActionsMenu: "md", onToggle }]);
        const button = toolbar.domNode.querySelector<HTMLElement>(".tool-group > .tool-button[data-action=deleted]");
        const item = toolbar.domNode.querySelector<HTMLElement>(".tool-item[data-action=deleted]");
        button.click();
        expect(item.classList.contains("checked")).toBe(true);
        item.click();
        expect(onToggle).toHaveBeenLastCalledWith(false, expect.anything());
        expect(button.querySelector<HTMLInputElement>("input").checked).toBe(false);
        expect(button.classList.contains("pressed")).toBe(false);
    });
});
