import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Column } from "../../src/core/column";
import { GridOptions } from "../../src/core/gridoptions";
import { SleekGrid } from "../../src/grid/sleekgrid";
import { FrozenLayout } from "../../src/layouts/frozen-layout";

function rows(count: number) {
    return Array.from({ length: count }, (_, i) => ({ c1: i, c2: i * 2, c3: i * 3 }));
}

function columns(): Column[] {
    return [{ field: "c1", frozen: true, width: 100 }, { field: "c2", width: 800 }, { field: "c3", width: 800 }];
}

function createGrid(options?: GridOptions) {
    return new SleekGrid(document.body.appendChild(document.createElement("div")), rows(50), columns(),
        { rowHeight: 20, layoutEngine: new FrozenLayout(), bodyScroller: true, ...options });
}

describe("options.bodyScroller", () => {
    const oldGetComputedStyle = window.getComputedStyle;

    beforeEach(() => {
        window.getComputedStyle = (_el: HTMLElement) => {
            return { height: '400px', width: '500px', getPropertyValue: (_prop: string) => 500 } as any;
        };
    });

    afterEach(() => {
        window.getComputedStyle = oldGetComputedStyle;
        document.body.replaceChildren();
    });

    it("is off by default", () => {
        const grid = createGrid({ bodyScroller: undefined });
        const container = grid.getContainerNode();

        expect(container.querySelector(".sg-body-scroller")).toBeNull();
        expect(container.querySelector(".sg-hbar")).toBeNull();
        expect(container.classList.contains("sg-body-scroll")).toBe(false);
    });

    it("moves the body panes into one element that scrolls them vertically", () => {
        const grid = createGrid();
        const container = grid.getContainerNode();
        const scroller = container.querySelector<HTMLElement>(":scope > .sg-body-scroller");

        expect(scroller).toBeTruthy();
        expect(container.classList.contains("sg-body-scroll")).toBe(true);
        const viewports = Array.from(scroller.children);
        expect(viewports.length).toBeGreaterThan(1);
        expect(viewports.every(x => x.classList.contains("slick-viewport") && x.classList.contains("sg-body"))).toBe(true);
        expect(container.querySelectorAll(".slick-viewport.sg-body").length).toBe(viewports.length);
        expect(grid.getScrollContainerY()).toBe(scroller);
        expect(grid.getScrollContainerX()).toBe(scroller.querySelector(".slick-viewport.sg-body.sg-main"));
    });

    it("puts the horizontal scrollbar after the scroller and not inside it", () => {
        const grid = createGrid();
        const container = grid.getContainerNode();
        const scroller = container.querySelector<HTMLElement>(".sg-body-scroller");
        const hbar = container.querySelector<HTMLElement>(".sg-hbar");

        expect(hbar.parentElement).toBe(container);
        expect(scroller.nextElementSibling).toBe(hbar);
        expect(hbar.querySelector(".sg-hbar-content")).toBeTruthy();
    });

    it("shows the scrollbar only while the columns are wider than the main pane", () => {
        const wide = createGrid();
        expect(wide.getContainerNode().querySelector<HTMLElement>(".sg-hbar").hidden).toBe(false);
        expect(wide.getContainerNode().classList.contains("sg-hscroll")).toBe(true);

        const narrow = new SleekGrid(document.body.appendChild(document.createElement("div")), rows(50),
            [{ field: "c1", frozen: true, width: 100 }, { field: "c2", width: 100 }],
            { rowHeight: 20, layoutEngine: new FrozenLayout(), bodyScroller: true });
        expect(narrow.getContainerNode().querySelector<HTMLElement>(".sg-hbar").hidden).toBe(true);
        expect(narrow.getContainerNode().classList.contains("sg-hscroll")).toBe(false);
    });

    it("scrolls the main pane and the header with the scrollbar", () => {
        const grid = createGrid();
        const container = grid.getContainerNode();
        const hbar = container.querySelector<HTMLElement>(".sg-hbar");
        const main = grid.getScrollContainerX();

        hbar.scrollLeft = 120;
        hbar.dispatchEvent(new Event("scroll"));

        expect(main.scrollLeft).toBe(120);
        expect(container.querySelector<HTMLElement>(".slick-header.sg-main").scrollLeft).toBe(120);
    });

    it("moves the scrollbar when the main pane is scrolled", () => {
        const grid = createGrid();
        const hbar = grid.getContainerNode().querySelector<HTMLElement>(".sg-hbar");
        const main = grid.getScrollContainerX();

        main.scrollLeft = 80;
        (grid as any).handleScroll();

        expect(hbar.scrollLeft).toBe(80);
    });

    it("scrolls the main pane with the wheel turned sideways over a pinned pane", () => {
        const grid = createGrid();
        const container = grid.getContainerNode();
        const pinned = container.querySelector<HTMLElement>(".sg-body-scroller > .slick-viewport.sg-start");
        const main = grid.getScrollContainerX();

        pinned.dispatchEvent(new WheelEvent("wheel", { deltaY: 100, shiftKey: true, bubbles: true }));
        expect(main.scrollLeft).toBe(100);

        pinned.dispatchEvent(new WheelEvent("wheel", { deltaX: 50, bubbles: true }));
        expect(main.scrollLeft).toBe(150);

        // a vertical turn is left to the browser, which scrolls the scroller
        pinned.dispatchEvent(new WheelEvent("wheel", { deltaY: 100, bubbles: true }));
        expect(main.scrollLeft).toBe(150);
    });

    it("removes the scroller and the scrollbar when the grid is destroyed", () => {
        const grid = createGrid();
        const container = grid.getContainerNode();
        grid.destroy();

        expect(container.querySelector(".sg-body-scroller")).toBeNull();
        expect(container.querySelector(".sg-hbar")).toBeNull();
    });
});
