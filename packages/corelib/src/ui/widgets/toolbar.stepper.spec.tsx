import { describe, expect, it, vi } from "vitest";
import { Toolbar, type ToolButton } from "./toolbar";

function create(buttons: ToolButton[], options?: any) {
    return new Toolbar({ buttons, ...options }).init();
}

function stepper(state: { index: number, total: number }, extra?: Partial<ToolButton>): ToolButton {
    return {
        type: "stepper", action: "pages", hint: "Pages",
        text: () => `${state.index + 1} of ${state.total}`,
        items: [
            { action: "prev", icon: "fa fa-chevron-left", hint: "Previous", disabled: () => state.index <= 0, onClick: () => { state.index--; } },
            { action: "next", icon: "fa fa-chevron-right", hint: "Next", disabled: () => state.index >= state.total - 1, onClick: () => { state.index++; } }
        ],
        ...extra
    };
}

const isHidden = (el: HTMLElement) => el.hidden || el.classList.contains("hidden") || el.style.display === "none";

describe("stepper tool buttons", () => {
    it("is two buttons with their actions and a text between them", () => {
        const toolbar = create([stepper({ index: 2, total: 120 })]);
        const button = toolbar.domNode.querySelector<HTMLElement>(".tool-button.stepper-tool-button");
        expect(button.dataset.action).toBe("pages");
        expect(button.getAttribute("role")).toBe("group");
        expect(button.getAttribute("aria-label")).toBe("Pages");
        const children = Array.from(button.children) as HTMLElement[];
        expect(children.map(x => x.className.split(" ")[0])).toEqual(["tool-step", "tool-step-text", "tool-step"]);
        expect(children[0].dataset.action).toBe("prev");
        expect(children[2].dataset.action).toBe("next");
        expect(children[0].getAttribute("aria-label")).toBe("Previous");
        expect(children[1].textContent).toBe("3 of 120");
    });

    it("calls the onClick of a step, and shows its text and states again when the interface is updated", () => {
        const state = { index: 0, total: 2 };
        const toolbar = create([stepper(state)]);
        const [prev, next] = Array.from(toolbar.domNode.querySelectorAll<HTMLElement>(".tool-step"));
        const text = toolbar.domNode.querySelector(".tool-step-text");
        toolbar.updateInterface();
        expect(prev.classList.contains("disabled")).toBe(true);
        expect(next.classList.contains("disabled")).toBe(false);

        prev.click();
        expect(state.index).toBe(0);

        next.click();
        expect(state.index).toBe(1);
        toolbar.updateInterface();
        expect(text.textContent).toBe("2 of 2");
        expect(prev.classList.contains("disabled")).toBe(false);
        expect(next.classList.contains("disabled")).toBe(true);
    });

    it("has no text element shown without a text", () => {
        const toolbar = create([{ type: "stepper", items: [{ action: "a", hint: "A" }, { action: "b", hint: "B" }] }]);
        expect(toolbar.domNode.querySelector<HTMLElement>(".tool-step-text").hidden).toBe(true);
    });

    it("disables and hides its steps by their actions", () => {
        const toolbar = create([stepper({ index: 1, total: 3 })]);
        const next = toolbar.domNode.querySelector<HTMLElement>(".tool-step[data-action='next']");
        toolbar.setActionDisabled("next", true, "busy");
        expect(next.classList.contains("disabled")).toBe(true);
        toolbar.setActionDisabled("next", false, "busy");
        expect(next.classList.contains("disabled")).toBe(false);
        toolbar.setActionHidden("pages", true);
        expect(isHidden(toolbar.domNode.querySelector(".stepper-tool-button"))).toBe(true);
    });

    it("does nothing while the stepper is disabled", () => {
        const state = { index: 1, total: 3 };
        const toolbar = create([stepper(state, { disabled: true })]);
        toolbar.domNode.querySelector<HTMLElement>(".tool-step[data-action='next']").click();
        expect(state.index).toBe(1);
    });

    it("is an item for each of its steps in the actions menu", () => {
        const state = { index: 0, total: 3 };
        const toolbar = create([stepper(state, { inActionsMenu: true })]);
        expect(toolbar.domNode.querySelector(".stepper-tool-button")).toBeNull();
        const items = Array.from(toolbar.domNode.querySelectorAll<HTMLElement>(".actions-menu-button .tool-item"));
        expect(items.map(x => x.dataset.action)).toEqual(["prev", "next"]);
        expect(items.map(x => x.textContent.trim())).toEqual(["Previous", "Next"]);
        toolbar.updateInterface();
        expect(items[0].classList.contains("disabled")).toBe(true);
        items[1].click();
        expect(state.index).toBe(1);
        toolbar.updateInterface();
        expect(items[0].classList.contains("disabled")).toBe(false);
    });

    it("has both the steps and their items when it is in the menu in a narrow place", () => {
        const onClick = vi.fn();
        const toolbar = create([{
            type: "stepper", action: "pages", inActionsMenu: "narrow",
            items: [{ action: "prev", hint: "Previous", onClick }, { action: "next", hint: "Next", onClick }]
        }]);
        const button = toolbar.domNode.querySelector(".stepper-tool-button");
        expect(button.classList.contains("in-menu-when-narrow")).toBe(true);
        const items = Array.from(toolbar.domNode.querySelectorAll<HTMLElement>(".actions-menu-button .tool-item"));
        expect(items.length).toBe(2);
        expect(items.every(x => x.parentElement.classList.contains("tool-item-when-narrow"))).toBe(true);
        expect(toolbar.domNode.querySelector(".actions-menu-button").classList.contains("no-items-when-wide")).toBe(true);
    });
});
