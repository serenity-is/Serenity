import { describe, expect, it } from "vitest";
import { Toolbar, toolButtonKindClass, type ToolButton } from "./toolbar";

describe("ToolButton kind and iconColor", () => {
    function render(tb: ToolButton): HTMLElement {
        return new Toolbar({ buttons: [tb] }).init().domNode.querySelector<HTMLElement>(".tool-button");
    }

    it("a button without a kind is a plain tool button", () => {
        const button = render({ title: "A", cssClass: "a", icon: "fa fa-plus" });
        expect(button.classList.contains("btn")).toBe(false);
        expect(button.className).toBe("tool-button a icon-tool-button");
        expect(button.querySelector("i").className).toBe("fa fa-plus");
    });

    it("maps a kind to the Bootstrap button classes", () => {
        expect(toolButtonKindClass(null)).toBeNull();
        expect(toolButtonKindClass("primary")).toBe("btn btn-primary");
        expect(toolButtonKindClass("outline-danger")).toBe("btn btn-outline-danger");
        expect(toolButtonKindClass("outline")).toBe("btn btn-outline-secondary");
        expect(toolButtonKindClass("link")).toBe("btn btn-link");

        const button = render({ title: "Save", cssClass: "save", kind: "primary" });
        expect(button.className).toBe("tool-button btn btn-primary save");
    });

    it("adds the iconColor to the icon of a plain button, unless the icon has a color", () => {
        expect(render({ icon: "fa fa-plus", iconColor: "green" }).querySelector("i").className).toBe("fa fa-plus text-green");
        expect(render({ icon: "fa fa-plus text-danger", iconColor: "green" }).querySelector("i").className).toBe("fa fa-plus text-danger");
        expect(render({ icon: ["fa", "fa-plus"], iconColor: "green" }).querySelector("i").className).toBe("fa fa-plus text-green");
    });

    it("leaves the colors out of the icon of a button with a kind, which has the color of its text", () => {
        expect(render({ icon: "fa fa-trash", iconColor: "danger", kind: "danger" }).querySelector("i").className).toBe("fa fa-trash");
        expect(render({ icon: "fa fa-trash text-danger", kind: "outline-danger" }).querySelector("i").className).toBe("fa fa-trash");
        expect(render({ icon: ["fa fa-plus", "text-green"], kind: "primary" }).querySelector("i").className).toBe("fa fa-plus");
    });

    it("still does not call onClick of a disabled button with a kind", () => {
        let clicks = 0;
        const button = render({ title: "A", kind: "primary", disabled: true, onClick: () => clicks++ });
        button.click();
        expect(clicks).toBe(0);
    });
});
