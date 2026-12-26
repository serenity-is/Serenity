import { describe, expect, it } from "vitest";
import { AutoTooltips } from "../../src/plugins/autotooltips";

describe("AutoTooltips.defaults", () => {
    it("enableForCells true", () => {
        expect(AutoTooltips.defaults.enableForCells).toBe(true);
    });

    it("enableForHeaders false", () => {
        expect(AutoTooltips.defaults.enableForHeaderCells).toBeFalsy();
    });

    it("maxToolTipLength null", () => {
        expect(AutoTooltips.defaults.maxToolTipLength).toBe(null);
    });

    it("replaceExisting true", () => {
        expect(AutoTooltips.defaults.replaceExisting).toBe(true);
    });
});

function mockGrid() {
    const grid = {
        node: {
            title: <string>null,
            textContent: "text-content",
            clientWidth: 10,
            scrollWidth: 20
        },
        onMouseEnterList: <any[]>[],
        onMouseEnter: {
            subscribe: function (f: any) { grid.onMouseEnterList.push(f); },
            unsubscribe: function (f: any) {
                const idx = grid.onMouseEnterList.indexOf(f);
                expect(idx >= 0).toBe(true);
                grid.onMouseEnterList.splice(idx, 1);
            }
        },
        onHeaderMouseEnterList: <any[]>[],
        onHeaderMouseEnter: {
            subscribe: function (f: any) { grid.onHeaderMouseEnterList.push(f); },
            unsubscribe: function (f: any) {
                const idx = grid.onHeaderMouseEnterList.indexOf(f);
                expect(idx >= 0).toBe(true);
                grid.onHeaderMouseEnterList.splice(idx, 1);
            }
        },
        getCellFromEvent: function (e: any) {
            grid.getCellFromEventCalls++;
            return e.cell === undefined ? { row: 7, cell: 3 } : e.cell;
        },
        getCellFromEventCalls: 0,
        getCellNode: function (row: number, cell: number) {
            grid.getCellNodeCalls++;
            return row == 7 && cell == 3 ? grid.node : null
        },
        getCellNodeCalls: 0
    };
    return grid;
}

describe("AutoTooltips.enableForCells", () => {

    it("attaches to onMouseEnter when enableForCells not specified", () => {
        const plugin = new AutoTooltips();
        const grid = mockGrid();
        plugin.init(grid as any);
        expect(grid.onMouseEnterList.length).toBe(1);
        plugin.destroy();
        expect(grid.onMouseEnterList.length).toBe(0);
    });

    it("attaches to onMouseEnter when enableForCells is true", () => {
        const plugin = new AutoTooltips({ enableForCells: true });
        const grid = mockGrid();
        plugin.init(grid as any);
        expect(grid.onMouseEnterList.length).toBe(1);
        plugin.destroy();
        expect(grid.onMouseEnterList.length).toBe(0);
    });

    it("does not attach to onMouseEnter when enableForCells is false", () => {
        const plugin = new AutoTooltips({ enableForCells: false });
        const grid = mockGrid();
        plugin.init(grid as any);
        expect(grid.onMouseEnterList.length).toBe(0);
        plugin.destroy();
        expect(grid.onMouseEnterList.length).toBe(0);
    });

});

describe("AutoTooltips.enableForHeaderCells", () => {

    it("attaches to onHeaderMouseEnter when enableForCells is true", () => {
        const plugin = new AutoTooltips({ enableForHeaderCells: true });
        const grid = mockGrid();
        plugin.init(grid as any);
        expect(grid.onHeaderMouseEnterList.length).toBe(1);
        plugin.destroy();
        expect(grid.onHeaderMouseEnterList.length).toBe(0);
    });

    it("does not attache to onHeaderMouseEnter when enableForHeaderCells not specified", () => {
        const plugin = new AutoTooltips();
        const grid = mockGrid();
        plugin.init(grid as any);
        expect(grid.onHeaderMouseEnterList.length).toBe(0);
        plugin.destroy();
        expect(grid.onHeaderMouseEnterList.length).toBe(0);
    });

    it("does not attach to onHeaderMouseEnter when enableForHeaderCells is false", () => {
        const plugin = new AutoTooltips({ enableForHeaderCells: false });
        const grid = mockGrid();
        plugin.init(grid as any);
        expect(grid.onHeaderMouseEnterList.length).toBe(0);
        plugin.destroy();
        expect(grid.onHeaderMouseEnterList.length).toBe(0);
    });

});

describe("AutoTooltips cell mouse enter event handler", () => {
    it("ignores when no cell at event pos", () => {
        const plugin = new AutoTooltips({ enableForCells: true });
        const grid = mockGrid();
        plugin.init(grid as any);
        const handler = grid.onMouseEnterList[0];
        expect(handler).toBeDefined();
        handler({ cell: null });
        expect(grid.getCellFromEventCalls).toBe(1);
        expect(grid.getCellNodeCalls).toBe(0);
        expect(grid.node.title).toBe(null);
    });

    it("ignores when no cell node at event pos", () => {
        const plugin = new AutoTooltips({ enableForCells: true });
        const grid = mockGrid();
        plugin.init(grid as any);
        const handler = grid.onMouseEnterList[0];
        expect(handler).toBeDefined();
        handler({ cell: { row: 999, cell: 9999 } });
        expect(grid.getCellFromEventCalls).toBe(1);
        expect(grid.getCellNodeCalls).toBe(1);
        expect(grid.node.title).toBe(null);
    });

    it("ignores when node has title and replaceExisting is false", () => {
        const plugin = new AutoTooltips({ enableForCells: true, replaceExisting: false });
        const grid = mockGrid();
        grid.node.title = "hasTitle";
        plugin.init(grid as any);
        const handler = grid.onMouseEnterList[0];
        expect(handler).toBeDefined();
        handler({});
        expect(grid.getCellFromEventCalls).toBe(1);
        expect(grid.getCellNodeCalls).toBe(1);
        expect(grid.node.title).toBe("hasTitle");
    });

    it("sets title to empty string when there is no overflow", () => {
        const plugin = new AutoTooltips({ enableForCells: true });
        const grid = mockGrid();
        grid.node.title = "title-before";
        grid.node.textContent = "nooverflow-text";
        grid.node.scrollWidth = grid.node.clientWidth;
        plugin.init(grid as any);
        const handler = grid.onMouseEnterList[0];
        expect(handler).toBeDefined();
        handler({});
        expect(grid.node.title).toBe("");
    });

    it("applies textContent as title when there is overflow", () => {
        const plugin = new AutoTooltips({ enableForCells: true });
        const grid = mockGrid();
        grid.node.textContent = "overflowed-text";
        grid.node.scrollWidth = grid.node.clientWidth + 10;
        plugin.init(grid as any);
        const handler = grid.onMouseEnterList[0];
        expect(handler).toBeDefined();
        handler({});
        expect(grid.node.title).toBe("overflowed-text");
    });

    it("truncates the title with an ellipsis when maxToolTipLength is exceeded", () => {
        const plugin = new AutoTooltips({ enableForCells: true, maxToolTipLength: 10 });
        const grid = mockGrid();
        grid.node.textContent = "this is a very long text";
        grid.node.scrollWidth = grid.node.clientWidth + 10;
        plugin.init(grid as any);
        const handler = grid.onMouseEnterList[0];
        expect(handler).toBeDefined();
        handler({});
        expect(grid.node.title).toBe("this is...");
    });

    it("does not truncate when maxToolTipLength is set but text fits", () => {
        const plugin = new AutoTooltips({ enableForCells: true, maxToolTipLength: 100 });
        const grid = mockGrid();
        grid.node.textContent = "short-text";
        grid.node.scrollWidth = grid.node.clientWidth + 10;
        plugin.init(grid as any);
        const handler = grid.onMouseEnterList[0];
        expect(handler).toBeDefined();
        handler({});
        expect(grid.node.title).toBe("short-text");
    });

});

function makeHeaderCol(overrides: any = {}) {
    const col = document.createElement("div");
    col.className = "slick-header-column";
    col.textContent = "header-text";
    Object.defineProperty(col, "clientWidth", { value: 10, configurable: true });
    Object.defineProperty(col, "scrollWidth", { value: overrides.scrollWidth ?? 20, configurable: true });
    return col;
}

describe("AutoTooltips header mouse enter event handler", () => {

    it("sets title to column name when header overflows and column has no toolTip", () => {
        const plugin = new AutoTooltips({ enableForHeaderCells: true });
        const grid = mockGrid();
        plugin.init(grid as any);
        const handler = grid.onHeaderMouseEnterList[0];
        expect(handler).toBeDefined();
        const headerCol = makeHeaderCol();
        handler({ column: { name: "colname" }, target: headerCol });
        expect(headerCol.title).toBe("colname");
    });

    it("sets title to empty string when header does not overflow", () => {
        const plugin = new AutoTooltips({ enableForHeaderCells: true });
        const grid = mockGrid();
        plugin.init(grid as any);
        const handler = grid.onHeaderMouseEnterList[0];
        expect(handler).toBeDefined();
        const headerCol = makeHeaderCol({ scrollWidth: 10 });
        handler({ column: { name: "colname" }, target: headerCol });
        expect(headerCol.title).toBe("");
    });

    it("sets title to empty string when column name is not a string", () => {
        const plugin = new AutoTooltips({ enableForHeaderCells: true });
        const grid = mockGrid();
        plugin.init(grid as any);
        const handler = grid.onHeaderMouseEnterList[0];
        expect(handler).toBeDefined();
        const headerCol = makeHeaderCol();
        handler({ column: { name: 123 }, target: headerCol });
        expect(headerCol.title).toBe("");
    });

    it("does nothing when column already has a toolTip", () => {
        const plugin = new AutoTooltips({ enableForHeaderCells: true });
        const grid = mockGrid();
        plugin.init(grid as any);
        const handler = grid.onHeaderMouseEnterList[0];
        expect(handler).toBeDefined();
        const headerCol = makeHeaderCol();
        handler({ column: { name: "colname", toolTip: "existing" }, target: headerCol });
        expect(headerCol.title).toBe("");
    });

    it("does nothing when there is no column", () => {
        const plugin = new AutoTooltips({ enableForHeaderCells: true });
        const grid = mockGrid();
        plugin.init(grid as any);
        const handler = grid.onHeaderMouseEnterList[0];
        expect(handler).toBeDefined();
        const headerCol = makeHeaderCol();
        handler({ column: null, target: headerCol });
        expect(headerCol.title).toBe("");
    });

    it("does nothing when no header column node is found", () => {
        const plugin = new AutoTooltips({ enableForHeaderCells: true });
        const grid = mockGrid();
        plugin.init(grid as any);
        const handler = grid.onHeaderMouseEnterList[0];
        expect(handler).toBeDefined();
        const target = document.createElement("div");
        handler({ column: { name: "colname" }, target });
        expect(target.title).toBe("");
    });

    it("uses inner slick-column-name overflow when header has extra buttons", () => {
        const plugin = new AutoTooltips({ enableForHeaderCells: true });
        const grid = mockGrid();
        plugin.init(grid as any);
        const handler = grid.onHeaderMouseEnterList[0];
        const headerCol = makeHeaderCol({ scrollWidth: 20 });
        headerCol.textContent = "";
        const nameSpan = document.createElement("span");
        nameSpan.className = "slick-column-name";
        Object.defineProperty(nameSpan, "clientWidth", { value: 10, configurable: true });
        Object.defineProperty(nameSpan, "scrollWidth", { value: 10, configurable: true });
        headerCol.appendChild(nameSpan);

        handler({ column: { name: "colname" }, target: nameSpan });
        expect(headerCol.title).toBe("");
    });

    it("sets title from inner slick-column-name overflow", () => {
        const plugin = new AutoTooltips({ enableForHeaderCells: true });
        const grid = mockGrid();
        plugin.init(grid as any);
        const handler = grid.onHeaderMouseEnterList[0];
        const headerCol = makeHeaderCol({ scrollWidth: 10 });
        headerCol.textContent = "";
        const nameSpan = document.createElement("span");
        nameSpan.className = "slick-column-name";
        Object.defineProperty(nameSpan, "clientWidth", { value: 10, configurable: true });
        Object.defineProperty(nameSpan, "scrollWidth", { value: 20, configurable: true });
        headerCol.appendChild(nameSpan);

        handler({ column: { name: "colname" }, target: nameSpan });
        expect(headerCol.title).toBe("colname");
    });

});

describe("AutoTooltips and titles of others", () => {
    it("leaves the tooltip of a formatter", () => {
        const plugin = new AutoTooltips({ enableForCells: true });
        const node = document.createElement("div");
        node.title = "of the formatter";
        node.setAttribute("tooltip", "of the formatter");
        let handler: any;
        plugin.init({ onMouseEnter: { subscribe: (x: any) => handler = x }, getCellFromEvent: () => ({ row: 0, cell: 0 }), getCellNode: () => node } as any);
        handler({});
        expect(node.title).toBe("of the formatter");
    });

    it("leaves the title that a header has, and only clears its own", () => {
        const plugin = new AutoTooltips({ enableForCells: false, enableForHeaderCells: true });
        let handler: any;
        plugin.init({ onHeaderMouseEnter: { subscribe: (x: any) => handler = x } } as any);
        const header = document.createElement("div");
        header.className = "slick-header-column";
        let scrollWidth = 200;
        Object.defineProperty(header, "scrollWidth", { get: () => scrollWidth });
        header.title = "help";
        handler({ column: { name: "Name" }, target: header });
        expect(header.title).toBe("help");
        header.title = "";
        handler({ column: { name: "Name" }, target: header });
        expect(header.title).toBe("Name");
        scrollWidth = 0;
        handler({ column: { name: "Name" }, target: header });
        expect(header.title).toBe("");
    });
});
