import * as corelib from "@serenity-is/corelib";
import { OrderDialog, OrderRow, OrderService } from "@serenity-is/demo.northwind";
import { mockFetch, mockGridSize, unmockFetch } from "test-utils";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import initPage, { WrappedHeadersGrid } from "../../../Modules/Grids/Columns/WrappedHeaders/WrappedHeadersPage";
import { WrappedHeadersColumns } from "../../../Modules/ServerTypes/Demo";

beforeAll(() => {
    mockGridSize();
});

beforeEach(() => {
    mockFetch({ "*": () => ({ Entities: [], TotalCount: 0 }) });
});

afterEach(() => {
    unmockFetch();
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

describe("WrappedHeadersPage", () => {
    it("initializes the grid page", () => {
        const spy = vi.spyOn(corelib, "gridPageInit").mockReturnValue({} as any);
        initPage();
        expect(spy).toHaveBeenCalledWith(WrappedHeadersGrid);
    });
});

describe("WrappedHeadersGrid", () => {
    it("wires up columns, dialog, row and service", () => {
        const grid = new WrappedHeadersGrid({});
        expect(grid["getColumnsKey"]()).toBe(WrappedHeadersColumns.columnsKey);
        expect(grid["getDialogType"]()).toBe(OrderDialog);
        expect(grid["getRowDefinition"]()).toBe(OrderRow);
        expect(grid["getService"]()).toBe(OrderService.baseUrl);
        grid.destroy();
    });
});
