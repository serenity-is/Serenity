import { afterEach, describe, expect, it, vi } from "vitest";
import { getColumnBaseWidth, gridDefaults, resolveForceFitLimits, resolveMinGridWidth, setColumnBaseWidth, type Column } from "../../src/core";
import { fitColumnsWithLimits, setupColumnResize } from "../../src/grid/column-resizing";
import { SleekGrid } from "../../src/grid/sleekgrid";

function cols(...widths: number[]): Column[] {
    return widths.map((width, i) => ({ id: "c" + i, width, resizable: true }));
}

function widths(columns: Column[]) {
    return columns.map(c => c.width);
}

describe("fitColumnsWithLimits", () => {
    it("takes the ratios of a column from its own width, and not from the one its contents need", () => {
        const c = cols(85, 100);
        Object.assign(c[0], { fit: "rigid", fitWidth: 130, maxFitRatio: 1 });
        fitColumnsWithLimits(c, 1000, 30, {});
        expect(widths(c)).toEqual([85, 915]);

        c[0].maxFitRatio = 1.2;
        fitColumnsWithLimits(c, 1000, 30, {});
        expect(widths(c)).toEqual([102, 898]);
    });

    it("takes the ratios of a column from the width that is set in code, also when it is auto sized", () => {
        for (const [auto, shrunk, grown] of [[200, 100, 400], [320, 100, 400], [90, 90, 400], [500, 100, 500]]) {
            const c = cols(auto);
            Object.assign(c[0], { explicitWidth: 200, minFitRatio: 0.5, maxFitRatio: 2 });
            fitColumnsWithLimits(c, 40, 30, {});
            expect(widths(c)).toEqual([shrunk]);
            fitColumnsWithLimits(c, 2000, 30, {});
            expect(widths(c)).toEqual([grown]);
        }

        // the ratios of the grid are of its current width
        const d = cols(320);
        d[0].explicitWidth = 200;
        fitColumnsWithLimits(d, 2000, 30, { maxRatio: 2 });
        expect(widths(d)).toEqual([640]);
    });

    it("does not lose pixels to the error of the calculation or to fractions", () => {
        const c = cols(100, 100);
        c[0].minFitRatio = c[1].minFitRatio = 0.55;
        fitColumnsWithLimits(c, 50, 30, {});
        expect(widths(c)).toEqual([55, 55]);

        const d = cols(100, 100);
        d[0].maxFitRatio = d[1].maxFitRatio = 1.15;
        fitColumnsWithLimits(d, 500, 30, {});
        expect(widths(d)).toEqual([115, 115]);

        const f = cols(...Array.from({ length: 8 }, () => 100.5));
        fitColumnsWithLimits(f, 803, 30, {});
        expect(widths(f).reduce((a, b) => a + b, 0)).toBe(803);
    });

    it("keeps the pinned column at its current width, also when that is the last fitted one", () => {
        const c = cols(100, 100);
        fitColumnsWithLimits(c, 400, 30, {});
        expect(widths(c)).toEqual([200, 200]);
        fitColumnsWithLimits(c, 400, 30, {}, { pinned: 0 });
        expect(widths(c)).toEqual([200, 200]);
    });

    it("grows the columns in proportion to their widths up to the cap of maxRatio", () => {
        const c = cols(100, 200);
        fitColumnsWithLimits(c, 450, 30, { maxRatio: 2 });
        expect(widths(c)).toEqual([150, 300]);

        fitColumnsWithLimits(c, 1000, 30, { maxRatio: 2 });
        expect(widths(c)).toEqual([200, 400]);
    });

    it("gives the room a capped column leaves to the others", () => {
        const c = cols(100, 100);
        fitColumnsWithLimits(c, 400, 30, { maxWidth: 150 });
        expect(widths(c)).toEqual([150, 150]);

        const d = cols(100, 100);
        d[0].maxWidth = 120;
        fitColumnsWithLimits(d, 400, 30, {});
        expect(widths(d)).toEqual([120, 280]);
    });

    it("does not shrink a column wider than maxWidth, nor grow one narrower than minWidth", () => {
        const c = cols(300, 50);
        fitColumnsWithLimits(c, 1000, 30, { maxWidth: 200 });
        expect(widths(c)).toEqual([300, 200]);

        const d = cols(300, 50);
        fitColumnsWithLimits(d, 200, 30, { minWidth: 100 });
        expect(widths(d)).toEqual([150, 50]);
    });

    it("shrinks the columns down to the floor of minRatio, and leaves the rest to scroll", () => {
        const c = cols(100, 200);
        fitColumnsWithLimits(c, 240, 30, { minRatio: 0.6 });
        expect(widths(c)).toEqual([100, 140]);

        fitColumnsWithLimits(c, 100, 30, { minRatio: 0.6 });
        expect(widths(c)).toEqual([60, 120]);
    });

    it("never shrinks with minRatio 1", () => {
        const c = cols(100, 200);
        fitColumnsWithLimits(c, 150, 30, { minRatio: 1, maxRatio: 2 });
        expect(widths(c)).toEqual([100, 200]);
    });

    it("shrinks a column down to its minFitWidth, when that is more than the limits allow", () => {
        const c = cols(80, 80, 80);
        c[0].minFitWidth = 60;
        c[1].minFitWidth = 75;
        c[2].minFitWidth = 200;
        fitColumnsWithLimits(c, 100, 30, { maxRatio: 2 });
        expect(widths(c)).toEqual([60, 75, 80]);

        fitColumnsWithLimits(c, 100, 30, { minRatio: 1 });
        expect(widths(c)).toEqual([80, 80, 80]);
    });

    it("starts from a width that is set as the base, also when it is the one the last fitting gave", () => {
        const c = cols(100, 100);
        fitColumnsWithLimits(c, 300, 30, {});
        expect(widths(c)).toEqual([150, 150]);

        setColumnBaseWidth(c[0], 150);
        expect(getColumnBaseWidth(c[0])).toBe(150);
        setColumnBaseWidth(c[1], 50, { fixed: true });
        fitColumnsWithLimits(c, 300, 30, {});
        expect(widths(c)).toEqual([250, 50]);
    });

    it("keeps the column minWidth and maxWidth on top of the limits", () => {
        const c = cols(100, 100);
        c[0].minWidth = 90;
        fitColumnsWithLimits(c, 100, 30, {});
        expect(widths(c)).toEqual([90, 30]);
    });

    it("fills the width exactly when the proportions do not divide it", () => {
        const c = cols(100, 100, 100);
        fitColumnsWithLimits(c, 400, 30, {});
        expect(c[0].width + c[1].width + c[2].width).toBe(400);

        fitColumnsWithLimits(c, 200, 30, {});
        expect(c[0].width + c[1].width + c[2].width).toBe(200);
    });

    it("starts again from the base widths, so fitting does not drift", () => {
        const c = cols(100, 200);
        fitColumnsWithLimits(c, 900, 30, { maxRatio: 2 });
        expect(widths(c)).toEqual([200, 400]);
        fitColumnsWithLimits(c, 300, 30, { maxRatio: 2 });
        expect(widths(c)).toEqual([100, 200]);
        expect(c.map(getColumnBaseWidth)).toEqual([100, 200]);
    });

    it("takes a width changed after fitting as the new base", () => {
        const c = cols(100, 200);
        fitColumnsWithLimits(c, 600, 30, { maxRatio: 2 });
        c[0].width = 50;
        expect(getColumnBaseWidth(c[0])).toBe(50);
        expect(getColumnBaseWidth(c[1])).toBe(200);
        fitColumnsWithLimits(c, 250, 30, { maxRatio: 2 });
        expect(widths(c)).toEqual([50, 200]);
    });

    it("gives the base widths back when fit is false", () => {
        const c = cols(100, 200);
        fitColumnsWithLimits(c, 600, 30, {});
        fitColumnsWithLimits(c, 600, 30, {}, { fit: false });
        expect(widths(c)).toEqual([100, 200]);
    });

    it("keeps the widths of the pinned, fixed and not resizable columns", () => {
        const c = cols(100, 100, 100, 100);
        c[1].resizable = false;
        c[2].fitFixed = true;
        c[2].baseWidth = c[2].fittedWidth = 100;
        fitColumnsWithLimits(c, 1000, 30, {}, { pinned: 3 });
        expect(widths(c)).toEqual([700, 100, 100, 100]);
    });

    it("returns true when a rerenderOnResize column changes", () => {
        const c = cols(100, 100);
        expect(fitColumnsWithLimits(c, 200, 30, {})).toBe(false);
        c[0].rerenderOnResize = true;
        expect(fitColumnsWithLimits(c, 300, 30, {})).toBe(true);
    });
});

describe("fitColumnsWithLimits by the kind of the columns", () => {
    const limits = { minRatio: 0.6, minExplicitRatio: 0.8, maxRatio: 3, maxRigidRatio: 1.5 };

    it("shrinks the widest flexible columns first, down to a common width", () => {
        const c = cols(150, 400, 250);
        fitColumnsWithLimits(c, 701, 30, {});
        expect(widths(c)).toEqual([150, 301, 250]);
        fitColumnsWithLimits(c, 551, 30, {});
        expect(widths(c)).toEqual([150, 201, 200]);
    });

    it("shrinks the ones with an explicit width after the others, and never the rigid ones", () => {
        const c = cols(100, 200, 200);
        c[0].fit = "rigid";
        c[1].explicitWidth = 200;
        fitColumnsWithLimits(c, 440, 30, limits);
        expect(widths(c)).toEqual([100, 200, 140]);
        fitColumnsWithLimits(c, 400, 30, limits);
        expect(widths(c)).toEqual([100, 180, 120]);
        fitColumnsWithLimits(c, 100, 30, limits);
        expect(widths(c)).toEqual([100, 160, 120]);
    });

    it("does not treat a width as explicit when it is another one, or when the column is flexible", () => {
        const c = cols(200, 200);
        c[0].explicitWidth = 150;
        c[1].explicitWidth = 200;
        c[1].fit = "flexible";
        fitColumnsWithLimits(c, 100, 30, limits);
        expect(widths(c)).toEqual([120, 120]);
    });

    it("uses minRatio for the explicit widths too without a minExplicitRatio", () => {
        const c = cols(200);
        c[0].explicitWidth = 200;
        fitColumnsWithLimits(c, 100, 30, { minRatio: 0.7 });
        expect(widths(c)).toEqual([140]);
    });

    it("shrinks a rigid column last, when it has a minFitWidth or a minFitRatio", () => {
        const c = cols(100, 100, 200);
        c[0].fit = c[1].fit = "rigid";
        c[0].minFitWidth = 75;
        c[1].minFitRatio = 0.9;
        fitColumnsWithLimits(c, 320, 30, limits);
        expect(widths(c)).toEqual([100, 100, 120]);
        fitColumnsWithLimits(c, 100, 30, limits);
        expect(widths(c)).toEqual([75, 90, 120]);
    });

    it("shrinks a rigid column with an explicit width to what it needs, or to minExplicitRatio", () => {
        const c = cols(100, 100);
        c[0].fit = c[1].fit = "rigid";
        c[0].explicitWidth = c[1].explicitWidth = 100;
        c[0].minFitWidth = 90;
        c[1].minFitWidth = 50;
        fitColumnsWithLimits(c, 50, 30, limits);
        expect(widths(c)).toEqual([90, 80]);
    });

    it("grows the rigid columns after the flexible ones reach their caps", () => {
        const c = cols(100, 100);
        c[0].fit = "rigid";
        fitColumnsWithLimits(c, 350, 30, limits);
        expect(widths(c)).toEqual([100, 250]);
        fitColumnsWithLimits(c, 420, 30, limits);
        expect(widths(c)).toEqual([120, 300]);
        fitColumnsWithLimits(c, 900, 30, limits);
        expect(widths(c)).toEqual([150, 300]);
    });

    it("keeps the widths of manual columns", () => {
        const c = cols(100, 100);
        c[0].fit = "manual";
        c[0].minFitRatio = 0.1;
        fitColumnsWithLimits(c, 180, 30, limits);
        expect(widths(c)).toEqual([100, 80]);
        fitColumnsWithLimits(c, 300, 30, limits);
        expect(widths(c)).toEqual([100, 200]);
    });

    it("replaces the limits of the grid with the ratios of a column", () => {
        const c = cols(100, 100);
        c[0].minFitRatio = 0.5;
        c[0].maxFitRatio = 4;
        fitColumnsWithLimits(c, 50, 30, { ...limits, minWidth: 80, maxWidth: 200 });
        expect(widths(c)).toEqual([50, 80]);
        fitColumnsWithLimits(c, 1000, 30, { ...limits, minWidth: 80, maxWidth: 200 });
        expect(widths(c)).toEqual([400, 200]);
    });

    it("shrinks a column to its minWidth instead of the limits of the grid only when it is set in code", () => {
        const c = cols(80, 80, 80, 200);
        c[0].minWidth = c[1].minWidth = 50;
        c[1].minWidthSet = c[2].minWidthSet = c[3].minWidthSet = true;
        c[2].minWidth = 30;
        c[3].minWidth = 170;
        fitColumnsWithLimits(c, 100, 30, { minRatio: 0.6, minWidth: 60 });
        expect(widths(c)).toEqual([60, 50, 30, 170]);

        // the larger one, when the column has a ratio too
        c[1].minFitRatio = 0.9;
        c[3].minFitRatio = 0.5;
        fitColumnsWithLimits(c, 100, 30, { minRatio: 0.6, minWidth: 60 });
        expect(widths(c)).toEqual([60, 72, 30, 170]);
    });

    it("does not shrink a rigid column below what its values need, also when its minWidth is set", () => {
        const c = cols(100);
        c[0].fit = "rigid";
        c[0].minWidth = 50;
        c[0].minWidthSet = true;
        c[0].minFitWidth = 70;
        fitColumnsWithLimits(c, 30, 30, limits);
        expect(widths(c)).toEqual([70]);
    });

    it("grows a column up to its maxWidth instead of the limits of the grid, or to its own ratio when that is less", () => {
        const c = cols(100, 100, 100);
        c[0].maxWidth = c[1].maxWidth = 500;
        c[1].maxFitRatio = 4;
        fitColumnsWithLimits(c, 2000, 30, limits);
        expect(widths(c)).toEqual([500, 400, 300]);
    });

    it("starts from the fitWidth of a rigid column, and gives the base width back without fitting", () => {
        const c = cols(85, 200);
        c[0].fit = "rigid";
        c[0].fitWidth = 110;
        fitColumnsWithLimits(c, 300, 30, limits);
        expect(widths(c)).toEqual([110, 190]);
        expect(getColumnBaseWidth(c[0])).toBe(85);
        fitColumnsWithLimits(c, 300, 30, limits, { fit: false });
        expect(widths(c)).toEqual([85, 200]);

        setColumnBaseWidth(c[0], 90);
        expect(c[0].fitWidth).toBeUndefined();
    });
});

describe("resolveForceFitLimits", () => {
    it("gives null for none and empty values, and the limits otherwise", () => {
        const limits = { maxRatio: 2 };
        expect(resolveForceFitLimits(limits)).toBe(limits);
        expect(resolveForceFitLimits({})).toEqual({});
        expect(resolveForceFitLimits("none")).toBeNull();
        expect(resolveForceFitLimits(null)).toBeNull();
        expect(resolveForceFitLimits(undefined)).toBeNull();
    });
});

describe("resolveMinGridWidth", () => {
    it("takes pixels and breakpoint names", () => {
        expect(resolveMinGridWidth(500)).toBe(500);
        expect(resolveMinGridWidth("sm")).toBe(576);
        expect(resolveMinGridWidth("md")).toBe(768);
        expect(resolveMinGridWidth("lg")).toBe(992);
        expect(resolveMinGridWidth("xl")).toBe(1200);
        expect(resolveMinGridWidth("xxl")).toBe(1400);
        expect(resolveMinGridWidth(null)).toBe(0);
        expect(resolveMinGridWidth("huge" as any)).toBe(0);
    });
});

describe("setupColumnResize with forceFitLimits", () => {
    function fireMouse(type: string, target: EventTarget, pageX: number) {
        const ev = new MouseEvent(type, { bubbles: true, cancelable: true });
        Object.defineProperty(ev, "pageX", { value: pageX, configurable: true });
        target.dispatchEvent(ev);
    }

    function setup(rtl = false) {
        const container = document.createElement("div");
        const band = document.createElement("div");
        const c = cols(100, 100, 100);
        c.forEach((col, i) => {
            const el = band.appendChild(document.createElement("div"));
            el.className = "slick-header-column";
            el.dataset.c = String(i);
            Object.defineProperty(el, "offsetWidth", { configurable: true, get: () => col.width });
        });
        container.appendChild(band);
        const colResizing = vi.fn(), colResized = vi.fn();
        setupColumnResize({
            absoluteColMinWidth: 30, container, cols: c, colResizing, colResized,
            disposer: new AbortController(), headerColsElements: [band],
            getEditorLock: (() => ({ commitCurrentEdit: () => true })) as any,
            options: { forceFitColumns: true, forceFitLimits: {}, rtl }, removeNode: vi.fn()
        });
        return { band, c, colResizing, colResized };
    }

    it("adds a handle to the last column too", () => {
        const { band } = setup();
        expect(band.querySelectorAll(".slick-resizable-handle").length).toBe(3);
    });

    it("changes only the dragged column, and fixes its width at the end", () => {
        const { band, c, colResizing, colResized } = setup();
        const handle = band.querySelectorAll(".slick-resizable-handle")[1];
        fireMouse("mousedown", handle, 200);
        fireMouse("mousemove", document, 250);
        expect(widths(c)).toEqual([100, 150, 100]);
        expect(colResizing).toHaveBeenCalledWith(1);

        fireMouse("mousemove", document, 0);
        expect(widths(c)).toEqual([100, 30, 100]);

        fireMouse("mouseup", document, 0);
        expect(colResized).toHaveBeenCalled();
        expect(c[1].fitFixed).toBe(true);
        expect(getColumnBaseWidth(c[1])).toBe(30);
    });

    it("does not fix the width after a click on the handle", () => {
        const { band, c } = setup();
        const handle = band.querySelectorAll(".slick-resizable-handle")[1];
        fireMouse("mousedown", handle, 200);
        fireMouse("mouseup", document, 200);
        expect(c[1].fitFixed).toBeFalsy();
    });

    it("negates the drag distance in rtl mode", () => {
        const { band, c } = setup(true);
        const handle = band.querySelectorAll(".slick-resizable-handle")[0];
        fireMouse("mousedown", handle, 200);
        fireMouse("mousemove", document, 150);
        expect(c[0].width).toBe(150);
    });
});

describe("SleekGrid with forceFitLimits", () => {
    const grids: SleekGrid[] = [];

    afterEach(() => {
        while (grids.length)
            grids.pop().destroy();
        document.body.innerHTML = "";
    });

    function makeGrid(width: number, options: Record<string, unknown>) {
        const container = document.createElement("div");
        container.style.height = "300px";
        container.style.width = width + "px";
        document.body.append(container);
        const grid = new SleekGrid(container, [{ a: 1, b: 2 }], [
            { id: "a", field: "a", width: 100 },
            { id: "b", field: "b", width: 200 }
        ], { renderAllRows: true, renderAllCells: true, ...options });
        grids.push(grid);
        return { container, grid };
    }

    function gridWidths(grid: SleekGrid) {
        return grid.getColumns().map(c => c.width);
    }

    it("fits within the limits", () => {
        const { grid } = makeGrid(450, { forceFitColumns: true, forceFitLimits: { maxRatio: 2 } });
        expect(gridWidths(grid)).toEqual([150, 300]);
    });

    it("gives also a hidden column its base width back when fitting is turned off", () => {
        const { grid } = makeGrid(450, { forceFitColumns: true, forceFitLimits: { maxRatio: 2 } });
        const b = grid.getColumns()[1];
        b.visible = false;
        grid.invalidateColumns();
        grid.setOptions({ forceFitColumns: false });
        b.visible = true;
        grid.invalidateColumns();
        expect(gridWidths(grid)).toEqual([100, 200]);
    });

    it("leaves a manual column out also without limits", () => {
        const { container, grid } = makeGrid(450, { forceFitColumns: false });
        grid.getColumns()[0].fit = "manual";
        grid.setOptions({ forceFitColumns: true, forceFitLimits: "none" });
        expect(gridWidths(grid)).toEqual([100, 350]);
        container.style.width = "250px";
        grid.resizeCanvas();
        expect(gridWidths(grid)).toEqual([100, 150]);
    });

    it("does not fit while the grid is narrower than minGridWidth", () => {
        const { container, grid } = makeGrid(450, { forceFitColumns: true, forceFitLimits: { minGridWidth: "md" } });
        expect(gridWidths(grid)).toEqual([100, 200]);

        container.style.width = "800px";
        grid.resizeCanvas();
        expect(gridWidths(grid)).toEqual([267, 533]);

        container.style.width = "450px";
        grid.resizeCanvas();
        expect(gridWidths(grid)).toEqual([100, 200]);
    });

    it("gives the base widths back when forceFitColumns is turned off, and fits again when turned on", () => {
        const { grid } = makeGrid(600, { forceFitColumns: true, forceFitLimits: {} });
        expect(gridWidths(grid)).toEqual([200, 400]);

        grid.setOptions({ forceFitColumns: false });
        expect(gridWidths(grid)).toEqual([100, 200]);

        grid.setOptions({ forceFitColumns: true });
        expect(gridWidths(grid)).toEqual([200, 400]);
    });

    it("keeps the fitted widths when plain forceFitColumns is turned off", () => {
        const { grid } = makeGrid(600, { forceFitColumns: true });
        expect(gridWidths(grid)).toEqual([200, 400]);

        grid.setOptions({ forceFitColumns: false });
        expect(gridWidths(grid)).toEqual([200, 400]);
    });

    it("fits again around a width changed from code, taking it as the new base", () => {
        const { grid } = makeGrid(600, { forceFitColumns: true, forceFitLimits: { maxRatio: 2 } });
        expect(gridWidths(grid)).toEqual([200, 400]);

        grid.getColumns()[1].width = 100;
        grid.columnsResized(false);
        expect(gridWidths(grid)).toEqual([200, 200]);
        expect(grid.getColumns().map(getColumnBaseWidth)).toEqual([100, 100]);
    });

    it("fits the classic way with none, even when the defaults of all grids have limits", () => {
        const before = gridDefaults.forceFitLimits;
        gridDefaults.forceFitLimits = { minRatio: 1, maxRatio: 2 };
        try {
            const { container, grid } = makeGrid(1000, { forceFitColumns: true, forceFitLimits: "none" });
            // the columns grow beyond twice their widths, to fill the grid exactly
            expect(grid.getColumns().reduce((sum, c) => sum + c.width, 0)).toBe(1000);
            expect(gridWidths(grid)[0]).toBeGreaterThan(200);
            // the last column has no resize handle, as the others give way to a resized one
            expect(container.querySelectorAll(".slick-resizable-handle").length).toBe(1);

            const limited = makeGrid(1000, { forceFitColumns: true }).grid;
            expect(gridWidths(limited)).toEqual([200, 400]);
        }
        finally {
            gridDefaults.forceFitLimits = before;
        }
    });

    it("adds a resize handle to the last column only with limits", () => {
        const { container, grid } = makeGrid(600, { forceFitColumns: true });
        expect(container.querySelectorAll(".slick-resizable-handle").length).toBe(1);

        grid.setOptions({ forceFitLimits: {} });
        expect(container.querySelectorAll(".slick-resizable-handle").length).toBe(2);
    });
});
