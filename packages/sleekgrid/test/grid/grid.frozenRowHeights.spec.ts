import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SleekGrid } from "../../src/grid/sleekgrid";
import { FrozenLayout } from "../../src/layouts/frozen-layout";

function rows(count: number) {
    return Array.from({ length: count }, (_, i) => ({ c1: i, c2: i * 2 }));
}

function cssVar(grid: SleekGrid, name: string): string {
    const style: CSSStyleDeclaration = (grid as any)._cssVarRules?.style ?? grid.getContainerNode().style;
    return style.getPropertyValue(name);
}

describe("heights of the frozen panes", () => {
    const oldGetComputedStyle = window.getComputedStyle;

    beforeEach(() => {
        window.getComputedStyle = (_el: HTMLElement) => {
            return { height: '1000px', width: '1000px', getPropertyValue: (_prop: string) => 1000 } as any;
        };
    });

    afterEach(() => {
        window.getComputedStyle = oldGetComputedStyle;
        document.body.replaceChildren();
    });

    it("are set for a grid that is created with rows", () => {
        const grid = new SleekGrid(document.body.appendChild(document.createElement("div")), rows(50),
            [{ field: "c1" }, { field: "c2" }], { rowHeight: 20, frozenRows: 2, layoutEngine: new FrozenLayout() });

        expect(cssVar(grid, "--sg-top-height")).toBe("40px");
        expect(cssVar(grid, "--sg-body-height")).toBe("960px");
    });

    it("are set when the rows arrive after the grid is created", () => {
        const grid = new SleekGrid(document.body.appendChild(document.createElement("div")), [],
            [{ field: "c1" }, { field: "c2" }], { rowHeight: 20, frozenRows: 2, layoutEngine: new FrozenLayout() });

        expect(cssVar(grid, "--sg-top-height")).toBe("0px");

        grid.setData(rows(50));
        grid.updateRowCount();

        expect(cssVar(grid, "--sg-top-height")).toBe("40px");
        expect(cssVar(grid, "--sg-body-height")).toBe("960px");
    });

    it("follow the number of rows when it is less than the frozen ones", () => {
        const grid = new SleekGrid(document.body.appendChild(document.createElement("div")), rows(50),
            [{ field: "c1" }, { field: "c2" }], { rowHeight: 20, frozenRows: 3, layoutEngine: new FrozenLayout() });

        expect(cssVar(grid, "--sg-top-height")).toBe("60px");

        grid.setData(rows(1));
        grid.updateRowCount();

        expect(cssVar(grid, "--sg-top-height")).toBe("20px");
    });
});
