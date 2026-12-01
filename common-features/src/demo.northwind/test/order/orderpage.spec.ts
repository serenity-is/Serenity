import * as corelib from "@serenity-is/corelib";
import { mockFetch, mockGridSize, unmockFetch } from "test-utils";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { OrderGrid } from "../../Modules/Order/OrderGrid";
import initPage from "../../Modules/Order/OrderPage";

beforeAll(() => {
    mockGridSize();
    mockFetch({ "*": () => ({ Entities: [], TotalCount: 0 }) });
});

afterAll(() => {
    unmockFetch();
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe("OrderPage", () => {
    it("initializes the grid page with query string state", async () => {
        const setShippingState = vi.fn();
        const grid = { set_shippingState: setShippingState, initAsync: () => Promise.resolve(grid) };
        const initSpy = vi.spyOn(corelib, "gridPageInit").mockReturnValue(grid as any);
        vi.spyOn(corelib, "parseQueryString").mockReturnValue({ shippingState: "2" } as any);
        await initPage();
        expect(initSpy).toHaveBeenCalledWith(OrderGrid);
        expect(setShippingState).toHaveBeenCalledWith(2);
    });

    it("skips setting the state when not in the query string", async () => {
        const setShippingState = vi.fn();
        const grid = { set_shippingState: setShippingState, initAsync: () => Promise.resolve(grid) };
        vi.spyOn(corelib, "gridPageInit").mockReturnValue(grid as any);
        vi.spyOn(corelib, "parseQueryString").mockReturnValue({} as any);
        await initPage();
        expect(setShippingState).not.toHaveBeenCalled();
    });

    it("sets the shipping state filter of the real grid once it is initialized", async () => {
        document.body.innerHTML = '<div id="GridDiv"></div>';
        vi.spyOn(corelib, "parseQueryString").mockReturnValue({ shippingState: "1" } as any);
        const initSpy = vi.spyOn(corelib, "gridPageInit");
        await initPage();
        const grid = initSpy.mock.results[0].value as OrderGrid;
        expect((grid as any).shippingStateFilter.value).toBe("1");
        grid.destroy();
        document.body.innerHTML = "";
    });
});