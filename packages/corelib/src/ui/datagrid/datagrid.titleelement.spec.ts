import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockFetch } from "../../test/mocks";
import { DataGrid } from "./datagrid";
import { EntityGrid } from "./entitygrid";

beforeEach(() => {
    mockFetch({ "*": () => ({}) });
});

class TitledGrid extends DataGrid<any, any> {
    protected override getInitialTitle() { return "Titled"; }
}

describe("DataGrid.titleElement", () => {
    it("puts the title inside the grid when it is not set", async () => {
        const grid = await new TitledGrid({}).initAsync();
        expect(grid.domNode.querySelector(".grid-title .title-text").textContent).toBe("Titled");
        expect(grid.domNode.firstElementChild.classList.contains("grid-title")).toBe(true);
    });

    it("appends the title to the given element", async () => {
        const target = document.createElement("div");
        const grid = await new TitledGrid({ titleElement: target }).initAsync();
        expect(target.querySelector(".grid-title .title-text").textContent).toBe("Titled");
        expect(grid.domNode.querySelector(".grid-title")).toBeNull();
        expect(grid.getTitle()).toBe("Titled");
    });

    it("appends the title to the element of the given selector", async () => {
        const target = document.createElement("div");
        target.id = "TitleTarget";
        document.body.appendChild(target);
        try {
            const grid = await new TitledGrid({ titleElement: "#TitleTarget" }).initAsync();
            expect(target.querySelector(".grid-title")).not.toBeNull();
            expect(grid.domNode.querySelector(".grid-title")).toBeNull();
        }
        finally {
            target.remove();
        }
    });

    it("puts the title inside the grid when the selector matches no element", async () => {
        const grid = await new TitledGrid({ titleElement: "#NoSuchTitleTarget" }).initAsync();
        expect(grid.domNode.querySelector(".grid-title")).not.toBeNull();
    });

    it("calls the callback with the title element, which may leave it detached", async () => {
        const titleElement = vi.fn();
        const grid = await new TitledGrid({ titleElement }).initAsync();
        expect(titleElement).toHaveBeenCalledTimes(1);
        const title = titleElement.mock.calls[0][0] as HTMLElement;
        expect(title.classList.contains("grid-title")).toBe(true);
        expect(title.parentNode).toBeNull();
        expect(grid.domNode.querySelector(".grid-title")).toBeNull();
        grid.setTitle("Changed");
        expect(grid.getTitle()).toBe("Changed");
        expect(title.querySelector(".title-text").textContent).toBe("Changed");
        expect(titleElement).toHaveBeenCalledTimes(1);
    });

    it("setTitle(null) removes a title placed outside the grid, and a new one is placed again", async () => {
        const target = document.createElement("div");
        const grid = await new TitledGrid({ titleElement: target }).initAsync();
        grid.setTitle(null);
        expect(target.querySelector(".grid-title")).toBeNull();
        grid.setTitle("Again");
        expect(target.querySelector(".grid-title .title-text").textContent).toBe("Again");
    });

    it("destroy removes a title placed outside the grid", async () => {
        const target = document.createElement("div");
        const grid = await new TitledGrid({ titleElement: target }).initAsync();
        grid.destroy();
        expect(target.querySelector(".grid-title")).toBeNull();
    });
});

describe("DataGrid.setSubtitle", () => {
    it("puts the subtitle in the title element, after the text of the title", async () => {
        const grid = await new TitledGrid({}).initAsync();
        grid.setSubtitle("12 records");
        const title = grid.domNode.querySelector(".grid-title");
        expect(title.lastElementChild.classList.contains("subtitle-text")).toBe(true);
        expect(title.querySelector(".subtitle-text").textContent).toBe("12 records");
        expect(grid.getTitle()).toBe("Titled");
    });

    it("replaces the subtitle, and removes it for null or an empty string", async () => {
        const grid = await new TitledGrid({}).initAsync();
        grid.setSubtitle("one");
        const strong = document.createElement("strong");
        strong.textContent = "two";
        grid.setSubtitle(strong);
        expect(grid.domNode.querySelectorAll(".subtitle-text").length).toBe(1);
        expect(grid.domNode.querySelector(".subtitle-text strong").textContent).toBe("two");
        grid.setSubtitle("");
        expect(grid.domNode.querySelector(".subtitle-text")).toBeNull();
        grid.setSubtitle("three");
        grid.setSubtitle(null);
        expect(grid.domNode.querySelector(".subtitle-text")).toBeNull();
    });

    it("goes with the title where it is placed", async () => {
        const target = document.createElement("div");
        const grid = await new TitledGrid({ titleElement: target }).initAsync();
        grid.setSubtitle("12 records");
        expect(target.querySelector(".grid-title > .subtitle-text").textContent).toBe("12 records");
        grid.destroy();
        expect(target.querySelector(".subtitle-text")).toBeNull();
    });

    it("keeps the subtitle when the title changes, and shows it once a grid without a title has one", async () => {
        const grid = await new DataGrid<any, any>({}).initAsync();
        grid.setSubtitle("12 records");
        expect(grid.domNode.querySelector(".subtitle-text")).toBeNull();
        grid.setTitle("Later");
        expect(grid.domNode.querySelector(".grid-title > .subtitle-text").textContent).toBe("12 records");
        grid.setTitle("Changed");
        expect(grid.domNode.querySelector(".grid-title > .subtitle-text").textContent).toBe("12 records");
        expect(grid.getTitle()).toBe("Changed");
    });
});

describe("DataGrid.buttonElement", () => {
    it("is passed to the toolbar, which places the buttons the callback moves", async () => {
        const target = document.createElement("div");
        class AddGrid extends EntityGrid<any, any> { }
        const grid = await new AddGrid({
            buttonElement: (button, tb) => tb.action === "add" && target.appendChild(button)
        }).initAsync();

        expect(target.querySelector(".add-button")).not.toBeNull();
        expect(grid.domNode.querySelector(".add-button")).toBeNull();
        expect(grid.domNode.querySelector(".grid-toolbar .refresh-button")).not.toBeNull();
        expect(grid["toolbar"].findButton("add-button").getNode()).toBe(target.querySelector(".add-button"));

        grid.destroy();
        expect(target.querySelector(".add-button")).toBeNull();
    });
});
