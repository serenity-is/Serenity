import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SleekGrid } from "../../src/grid";

let container: HTMLElement;

const heightOf = (name: string) => container.style.getPropertyValue(name);

beforeEach(() => {
    container = document.body.appendChild(document.createElement("div"));
    // the heights that the stylesheet gives the body panes and their canvases from the properties of the container
    const original = window.getComputedStyle;
    vi.spyOn(window, "getComputedStyle").mockImplementation((el: Element, pseudo?: string) => {
        const name = el.matches(".sg-body.grid-canvas") ? "--sg-virtual-height" :
            el.matches(".sg-body.slick-viewport, .sg-body-scroller") ? "--sg-body-height" : null;
        return name ? { height: heightOf(name) || "0px" } as any : original.call(window, el, pseudo);
    });
});

afterEach(() => {
    vi.restoreAllMocks();
    container.remove();
});

function createGrid(autoHeight: boolean, bodyScroller: boolean) {
    const rows = Array.from({ length: 5 }, (_, i) => ({ c1: i }));
    const grid = new SleekGrid(container, rows, [{ field: "c1" }], { autoHeight, bodyScroller, rowHeight: 20, useCssVars: false } as any);
    const setCount = (count: number) => {
        rows.length = 0;
        for (let i = 0; i < count; i++)
            rows.push({ c1: i });
        grid.updateRowCount();
    };
    return { grid, setCount };
}

describe.each([false, true])("autoHeight with bodyScroller: %s", bodyScroller => {
    it("is as high as the rows, also after there are less of them", () => {
        const { setCount } = createGrid(true, bodyScroller);
        expect([heightOf("--sg-body-height"), heightOf("--sg-virtual-height")]).toEqual(["100px", "100px"]);

        setCount(8);
        expect([heightOf("--sg-body-height"), heightOf("--sg-virtual-height")]).toEqual(["160px", "160px"]);

        setCount(2);
        expect([heightOf("--sg-body-height"), heightOf("--sg-virtual-height")]).toEqual(["40px", "40px"]);

        setCount(0);
        expect([heightOf("--sg-body-height"), heightOf("--sg-virtual-height")]).toEqual(["0px", "0px"]);

        setCount(3);
        expect([heightOf("--sg-body-height"), heightOf("--sg-virtual-height")]).toEqual(["60px", "60px"]);
    });

    it("the canvas of a grid that scrolls still fills its viewport", () => {
        const { setCount } = createGrid(false, bodyScroller);
        container.style.setProperty("--sg-body-height", "200px");
        setCount(2);
        expect(parseFloat(heightOf("--sg-virtual-height"))).toBeGreaterThan(40);
    });
});
