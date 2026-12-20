import * as corelib from "@serenity-is/corelib";
import { OrderDialog, OrderRow, OrderService, OrderShippingState, ShipperRow } from "@serenity-is/demo.northwind";
import { mockFetch, mockGridSize, mockRowLookup, unmockFetch } from "test-utils";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import initPage, { InitialValuesForQuickFilters } from "../../../Modules/Grids/Filters/InitialValuesForQuickFilters/InitialValuesForQuickFiltersPage";
import { InitialFiltersColumns } from "../../../Modules/ServerTypes/Demo";

const fld = OrderRow.Fields;

beforeAll(() => {
    mockGridSize();
});

beforeEach(() => {
    // every grid of the sample has the ship via filter, which loads this lookup, so a test that creates one before
    // it is mocked would leave the editors of the later ones without the shippers
    mockRowLookup(ShipperRow, [
        { ShipperID: 1, CompanyName: "Speedy Express" },
        { ShipperID: 2, CompanyName: "United Package" },
        { ShipperID: 3, CompanyName: "Federal Shipping" }
    ] as any);
    mockFetch({ "*": () => ({ Entities: [], TotalCount: 0 }) });
});

afterEach(() => {
    unmockFetch();
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

describe("InitialValuesForQuickFiltersPage", () => {
    it("initializes the grid page", () => {
        const spy = vi.spyOn(corelib, "gridPageInit").mockReturnValue({} as any);
        initPage();
        expect(spy).toHaveBeenCalledWith(InitialValuesForQuickFilters);
    });
});

describe("InitialValuesForQuickFilters", () => {
    it("wires up columns, dialog, row and service", () => {
        const grid = new InitialValuesForQuickFilters({});
        expect(grid["getColumnsKey"]()).toBe(InitialFiltersColumns.columnsKey);
        expect(grid["getDialogType"]()).toBe(OrderDialog);
        expect(grid["getRowDefinition"]()).toBe(OrderRow);
        expect(grid["getService"]()).toBe(OrderService.baseUrl);
        grid.destroy();
    });

    it("sets initial values for order date and shipping state quick filters", async () => {
        const grid = await new InitialValuesForQuickFilters({}).initAsync();
        const filters = grid["getQuickFilters"]();

        // the range is set through the state of the filter, as the editor of the range can be of any kind, e.g. a
        // single input one that the application gives to all of its date columns
        const orderDate = filters.find((x: any) => x.field === fld.OrderDate);
        expect(orderDate).toBeTruthy();
        const loadState = vi.fn();
        (orderDate as any).loadState = loadState;
        const widget = {};
        (orderDate as any).init(widget);
        expect(loadState).toHaveBeenCalledTimes(1);
        expect(loadState.mock.calls[0][0]).toBe(widget);
        const state = loadState.mock.calls[0][1];
        expect(state[0]).toBe("2010-05-01");
        expect(state[1]).toMatch(/^\d{4}-11-01$/);

        const shippingState = filters.find((x: any) => x.field === fld.ShippingState);
        expect(shippingState).toBeTruthy();
        const enumEditor = { value: null } as any;
        (shippingState as any).init(enumEditor);
        expect(enumEditor.value).toBe(OrderShippingState.Shipped.toString());

        grid.destroy();
    });

    it("sets initial values of the ship via quick filter", async () => {
        const grid = await new InitialValuesForQuickFilters({}).initAsync();
        const shipVia = { values: null } as any;
        vi.spyOn(grid, "findQuickFilter" as any).mockImplementation((_t: any, field: any) => field === fld.ShipVia ? shipVia : null);
        grid["createQuickFilters"]();
        expect(shipVia.values).toEqual(["1", "2"]);
        grid.destroy();
    });
});

describe("InitialValuesForQuickFilters deferring its initialization", () => {
    it("sends the shipper values that createQuickFilters sets with its first request", async () => {
        const fetchSpy = mockFetch({ "*": () => ({ Entities: [], TotalCount: 0 }) });
        class DeferredGrid extends InitialValuesForQuickFilters {
            static { corelib.addCustomAttribute(this, corelib.Attributes.deferInit()); }
        }
        const grid = await new DeferredGrid({ element: document.body.appendChild(document.createElement("div")) }).initAsync();
        // the values are set right after the editors are created, before the lookup editor has its items
        await fetchSpy.waitForMethod(OrderService.Methods.List);
        const list = fetchSpy.requests.filter(r => r.url.includes("/List"));
        expect(list[0].data.EqualityFilter.ShipVia).toEqual(["1", "2"]);
        grid.destroy();
    });
});
