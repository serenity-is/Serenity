import { describe, expect, it, vi } from "vitest";
import { Toolbar, ToolButton } from "./toolbar";

describe("Toolbar.buttonElement", () => {
    function createToolbar(buttons: ToolButton[], outside: HTMLElement, actions = ["add"]) {
        return new Toolbar({
            buttons,
            buttonElement: (button, tb) => actions.includes(tb.action) && outside.appendChild(button)
        }).init();
    }

    it("is called with each button and its definition", () => {
        const buttonElement = vi.fn();
        const buttons: ToolButton[] = [{ action: "a", cssClass: "a" }, { action: "b", cssClass: "b" }];
        new Toolbar({ buttons, buttonElement }).init();
        expect(buttonElement).toHaveBeenCalledTimes(2);
        expect(buttonElement.mock.calls[0][0].classList.contains("a")).toBe(true);
        expect(buttonElement.mock.calls[0][1]).toBe(buttons[0]);
        expect(buttonElement.mock.calls[1][1]).toBe(buttons[1]);
    });

    it("leaves a button the callback places outside there, and puts the others in the toolbar", () => {
        const outside = document.createElement("div");
        const toolbar = createToolbar([
            { action: "add", cssClass: "add-button" },
            { action: "refresh", cssClass: "refresh-button" }
        ], outside);

        expect(outside.querySelector(".add-button")).not.toBeNull();
        expect(toolbar.domNode.querySelector(".add-button")).toBeNull();
        expect(toolbar.domNode.querySelector(".tool-group .refresh-button")).not.toBeNull();
    });

    it("findButton finds a button placed outside the toolbar", () => {
        const outside = document.createElement("div");
        const toolbar = createToolbar([{ action: "add", cssClass: "add-button" }], outside);
        expect(toolbar.findButton("add-button").getNode()).toBe(outside.querySelector(".add-button"));
        expect(toolbar.findButton(".add-button").getNode()).toBe(outside.querySelector(".add-button"));
    });

    it("updateInterface updates a button placed outside the toolbar", () => {
        const outside = document.createElement("div");
        let disabled = false;
        createToolbar([{ action: "add", cssClass: "add-button", disabled: () => disabled }], outside)
            .updateInterface();
        const button = outside.querySelector(".add-button");
        expect(button.classList.contains("disabled")).toBe(false);
        disabled = true;
        const toolbar = createToolbar([{ action: "add", cssClass: "other-button", disabled: () => disabled }], outside);
        toolbar.updateInterface();
        expect(outside.querySelector(".other-button").classList.contains("disabled")).toBe(true);
    });

    it("a button placed outside the toolbar still calls its onClick", () => {
        const outside = document.createElement("div");
        const onClick = vi.fn();
        createToolbar([{ action: "add", cssClass: "add-button", onClick }], outside);
        outside.querySelector<HTMLElement>(".add-button").click();
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it("destroy removes the buttons placed outside the toolbar", () => {
        const outside = document.createElement("div");
        const toolbar = createToolbar([{ action: "add", cssClass: "add-button" }, { cssClass: "other" }], outside);
        toolbar.destroy();
        expect(outside.querySelector(".add-button")).toBeNull();
    });

    it("keeps the group boundary of a separator on a button placed outside, without an empty group", () => {
        const outside = document.createElement("div");
        const toolbar = createToolbar([
            { cssClass: "first" },
            { action: "add", cssClass: "add-button", separator: true },
            { cssClass: "second" }
        ], outside);

        const groups = toolbar.domNode.querySelectorAll(".tool-group");
        expect(groups.length).toBe(2);
        expect(groups[0].querySelector(".first")).not.toBeNull();
        expect(groups[1].querySelector(".second")).not.toBeNull();
    });

    it("does not add an empty group when the last button with a separator is placed outside", () => {
        const outside = document.createElement("div");
        const toolbar = createToolbar([
            { cssClass: "first" },
            { action: "add", cssClass: "add-button", separator: true }
        ], outside);

        expect(toolbar.domNode.querySelectorAll(".tool-group").length).toBe(1);
    });

    it("starts the group of a separator with the next button that goes into the toolbar", () => {
        const outside = document.createElement("div");
        const toolbar = createToolbar([
            { cssClass: "first" },
            { action: "add", cssClass: "add-button", separator: true },
            { cssClass: "second", separator: true }
        ], outside);

        const groups = toolbar.domNode.querySelectorAll(".tool-group");
        expect(groups.length).toBe(2);
        expect(groups[0].querySelector(".first")).not.toBeNull();
        expect(groups[1].querySelector(".second")).not.toBeNull();
    });

    it("does not add the right separator of a button placed outside", () => {
        const outside = document.createElement("div");
        const toolbar = createToolbar([{ action: "add", cssClass: "add-button", separator: "right" }], outside);
        expect(toolbar.domNode.querySelector(".separator")).toBeNull();
        expect(outside.querySelector(".separator")).toBeNull();
    });

    it("createButton calls the callback for a button added later", () => {
        const outside = document.createElement("div");
        const toolbar = createToolbar([{ cssClass: "first" }], outside);
        const button = toolbar.createButton(toolbar.domNode.querySelector(".tool-group"), { action: "add", cssClass: "late" });
        expect(button.parentNode).toBe(outside);
        expect(toolbar.findButton("late").getNode()).toBe(button);
    });

    it("a hotkey clicks a button placed outside the toolbar", () => {
        const outside = document.createElement("div");
        const onClick = vi.fn();
        let handler: () => void;
        const mousetrap = { bind: vi.fn((_key: string, fn: () => void) => handler = fn), reset: vi.fn() };
        const prior = (window as any).Mousetrap;
        (window as any).Mousetrap = () => mousetrap;
        try {
            document.body.appendChild(outside);
            createToolbar([{ action: "add", cssClass: "add-button", hotkey: "alt+n", onClick }], outside);
            expect(mousetrap.bind).toHaveBeenCalledWith("alt+n", expect.any(Function));
            handler();
            expect(onClick).toHaveBeenCalledTimes(1);
        }
        finally {
            (window as any).Mousetrap = prior;
            outside.remove();
        }
    });
});
