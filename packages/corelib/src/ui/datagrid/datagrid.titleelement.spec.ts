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
