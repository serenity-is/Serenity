import { describe, expect, it, vi } from "vitest";
import { pageHeaderPlacement } from "./pageheaderplacement";

function createTitle() {
    const title = document.createElement("div");
    title.className = "grid-title";
    return title;
}

function createButton(cls: string) {
    const button = document.createElement("div");
    button.className = "tool-button " + cls;
    return button;
}

describe("pageHeaderPlacement", () => {
    it("puts the title first in the header as the heading of the page", () => {
        const header = document.createElement("section");
        header.appendChild(document.createElement("span"));
        const title = createTitle();
        pageHeaderPlacement({ header }).titleElement(title);
        expect(header.firstElementChild).toBe(title);
        expect(title.getAttribute("role")).toBe("heading");
        expect(title.getAttribute("aria-level")).toBe("1");
        expect(header.classList.contains("s-page-header")).toBe(true);
    });

    it("makes the text of a grid title the heading, so a subtitle in the title is not a part of it", () => {
        const header = document.createElement("section");
        const title = createTitle();
        const text = title.appendChild(document.createElement("div"));
        text.className = "title-text";
        const subtitle = title.appendChild(document.createElement("div"));
        subtitle.className = "subtitle-text";
        pageHeaderPlacement({ header }).titleElement(title);
        expect(text.getAttribute("role")).toBe("heading");
        expect(text.getAttribute("aria-level")).toBe("1");
        expect(title.hasAttribute("role")).toBe(false);
        expect(subtitle.hasAttribute("role")).toBe(false);
    });

    it("puts the add button in the actions of the header by default, and leaves the others", () => {
        const header = document.createElement("section");
        const placement = pageHeaderPlacement({ header });
        const add = createButton("add-button");
        const refresh = createButton("refresh-button");
        placement.buttonElement(add, { action: "add" });
        placement.buttonElement(refresh, { action: "refresh" });
        placement.buttonElement(createButton("no-action"), {});
        expect(add.parentElement.classList.contains("s-page-actions")).toBe(true);
        expect(add.parentElement.parentElement).toBe(header);
        expect(refresh.parentNode).toBeNull();
        expect(header.querySelectorAll(".s-page-actions").length).toBe(1);
    });

    it("puts the buttons with the given actions in the header, in their order", () => {
        const header = document.createElement("section");
        const placement = pageHeaderPlacement({ header, actions: ["export", "add"] });
        const add = createButton("add-button");
        const exp = createButton("export-button");
        placement.buttonElement(add, { action: "add" });
        placement.buttonElement(exp, { action: "export" });
        const actions = header.querySelector(".s-page-actions");
        expect(Array.from(actions.children)).toEqual([add, exp]);
    });

    it("gets the header from the function when it is first needed", () => {
        const header = document.createElement("section");
        const getHeader = vi.fn(() => header);
        const placement = pageHeaderPlacement({ header: getHeader });
        expect(getHeader).not.toHaveBeenCalled();
        placement.titleElement(createTitle());
        expect(getHeader).toHaveBeenCalled();
    });

    it("leaves the title and the buttons detached when there is no header", () => {
        const placement = pageHeaderPlacement({ header: () => null });
        const title = createTitle();
        const add = createButton("add-button");
        placement.titleElement(title);
        placement.buttonElement(add, { action: "add" });
        expect(title.parentNode).toBeNull();
        expect(add.parentNode).toBeNull();
    });
});
