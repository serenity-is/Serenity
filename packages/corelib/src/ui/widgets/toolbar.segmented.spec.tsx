import { describe, expect, it, vi } from "vitest";
import { Toolbar, type ToolButton } from "./toolbar";

class WidthToolbar extends Toolbar {
    width = 0;
    protected override getAvailableWidth() { return this.width; }
}

function create(buttons: ToolButton[]) {
    return new WidthToolbar({ buttons }).init();
}

const segments = (): ToolButton[] => [
    { value: "all", title: "All", count: 24 },
    { value: "on", title: "On", count: 20, countColor: "success" },
    { value: "off", title: "Off", count: 4 }];

const inputsOf = (toolbar: Toolbar) => Array.from(toolbar.domNode.querySelectorAll<HTMLInputElement>(".segmented-tool-button input"));
const itemsOf = (toolbar: Toolbar) => Array.from(toolbar.domNode.querySelectorAll<HTMLElement>(".tool-item-radio"));

const isHidden = (el: HTMLElement) => el.hidden || el.classList.contains("hidden") || el.style.display === "none";

describe("segmented tool buttons", () => {
    it("keeps what is chosen itself, starting with its value, and tells it to onChange", () => {
        const onChange = vi.fn();
        const toolbar = create([{ type: "segmented", action: "status", hint: "Status", value: "all", onChange, items: segments() }]);
        document.body.append(toolbar.domNode);
        const button = toolbar.domNode.querySelector<HTMLElement>(".tool-button");
        expect(button.classList.contains("segmented-tool-button")).toBe(true);
        expect(button.dataset.action).toBe("status");
        expect(button.querySelector(".s-segmented").getAttribute("aria-label")).toBe("Status");
        const inputs = inputsOf(toolbar);
        expect(inputs.map(x => x.checked)).toEqual([true, false, false]);
        expect(button.querySelectorAll(".s-segmented-count")[1].className).toContain("text-bg-success");
        expect(toolbar.getActionValue("status")).toBe("all");

        inputs[2].click();
        expect(onChange).toHaveBeenCalledWith("off", expect.anything());
        expect(toolbar.getActionValue("status")).toBe("off");

        toolbar.setActionValue("status", "on");
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(inputs.map(x => x.checked)).toEqual([false, true, false]);
        toolbar.destroy();
    });

    it("with a function, shows the state of the application, and its counts, after updateInterface", () => {
        let status = "on", count = 1;
        const toolbar = create([{
            type: "segmented", action: "status", value: () => status, onChange: value => status = value,
            items: [{ value: "all", title: "All", count: () => count }, { value: "on", title: "On" },
            { value: "off", title: "Off", visible: () => count > 1, disabled: () => count > 2 }]
        }]);
        document.body.append(toolbar.domNode);
        const inputs = inputsOf(toolbar);
        expect(inputs.map(x => x.checked)).toEqual([false, true, false]);
        expect(inputs[2].hidden).toBe(true);
        inputs[0].click();
        expect(status).toBe("all");

        status = "off";
        count = 3;
        toolbar.updateInterface();
        expect(inputs.map(x => x.checked)).toEqual([false, false, true]);
        expect(toolbar.domNode.querySelector(".s-segmented-count").textContent).toBe("3");
        expect(inputs[2].hidden).toBe(false);
        expect((inputs[2].nextElementSibling as HTMLElement).hidden).toBe(false);
        expect(inputs[2].disabled).toBe(true);
        toolbar.destroy();
    });

    it("does not change while it is disabled, and is hidden by its action", () => {
        const onChange = vi.fn();
        const toolbar = create([{ type: "segmented", action: "status", value: "all", onChange, items: segments() }]);
        document.body.append(toolbar.domNode);
        toolbar.setActionDisabled("status", true);
        const inputs = inputsOf(toolbar);
        inputs[1].click();
        expect(onChange).not.toHaveBeenCalled();
        expect(inputs.map(x => x.checked)).toEqual([true, false, false]);
        toolbar.setActionDisabled("status", null);
        toolbar.setActionHidden("status", true);
        expect(isHidden(toolbar.domNode.querySelector<HTMLElement>(".segmented-tool-button"))).toBe(true);
        toolbar.destroy();
    });

    it("is an item for each segment in the actions menu, with a check mark on the one that is on", () => {
        const onChange = vi.fn();
        const toolbar = create([
            { title: "First", inActionsMenu: true },
            { type: "segmented", action: "status", value: "all", onChange, inActionsMenu: true, items: segments() },
            { title: "Last", inActionsMenu: true }]);
        expect(toolbar.domNode.querySelector(".segmented-tool-button")).toBeNull();
        const items = itemsOf(toolbar);
        expect(items.map(x => x.getAttribute("role"))).toEqual(["menuitemradio", "menuitemradio", "menuitemradio"]);
        expect(items.map(x => x.classList.contains("checked"))).toEqual([true, false, false]);
        expect(items.map(x => x.dataset.action)).toEqual(["status", "status", "status"]);
        expect(items[0].querySelector(".s-segmented-count").textContent).toBe("24");
        // a group of its own: a divider before and after
        const lis = Array.from(toolbar.domNode.querySelectorAll(".actions-menu-button > .dropdown-menu > li"));
        expect(lis.map(x => x.classList.contains("tool-item-divider"))).toEqual([false, true, false, false, false, true, false]);

        items[1].click();
        expect(onChange).toHaveBeenCalledWith("on", expect.anything());
        expect(items.map(x => x.getAttribute("aria-checked"))).toEqual(["false", "true", "false"]);
        expect(toolbar.getActionValue("status")).toBe("on");
        items[1].click();
        expect(onChange).toHaveBeenCalledTimes(1);

        toolbar.setActionHidden("status", true);
        expect(items.every(isHidden)).toBe(true);
        toolbar.destroy();
    });

    it("moves into the actions menu below a width, both showing the same choice", () => {
        const toolbar = create([{ type: "segmented", action: "status", value: "all", inActionsMenu: "md", items: segments() }]);
        document.body.append(toolbar.domNode);
        const button = toolbar.domNode.querySelector<HTMLElement>(".segmented-tool-button");
        const items = itemsOf(toolbar);
        toolbar.width = 1000;
        toolbar.updateActionsMenu();
        expect(button.classList.contains("in-actions-menu")).toBe(false);
        expect(items.every(x => x.parentElement.hidden)).toBe(true);

        toolbar.width = 500;
        toolbar.updateActionsMenu();
        expect(button.classList.contains("in-actions-menu")).toBe(true);
        expect(items.every(x => !x.parentElement.hidden)).toBe(true);
        items[2].click();
        expect(inputsOf(toolbar).map(x => x.checked)).toEqual([false, false, true]);
        toolbar.destroy();
    });
});
