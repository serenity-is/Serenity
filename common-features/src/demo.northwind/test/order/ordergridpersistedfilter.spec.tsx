import { addCustomAttribute, Attributes } from "@serenity-is/corelib";
import { mockFetch, mockGridSize, mockRowLookup, unmockFetch } from "test-utils";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { OrderGrid } from "../../Modules/Order/OrderGrid";
import { ShipperRow } from "../../Modules/ServerTypes/Demo";

let fetchSpy: ReturnType<typeof mockFetch>;

beforeAll(() => {
    mockGridSize();
    mockRowLookup(ShipperRow, [
        { ShipperID: 1, CompanyName: "Speedy Express" },
        { ShipperID: 2, CompanyName: "United Package" },
        { ShipperID: 3, CompanyName: "Federal Shipping" }
    ] as any);
    fetchSpy = mockFetch({ "*": () => ({ Entities: [], TotalCount: 0 }) });
});

afterAll(() => {
    unmockFetch();
    document.body.innerHTML = "";
});

describe("OrderGrid deferring its initialization, with a persisted shipper filter", () => {
    it("sends the restored quick filter with its first request", async () => {
        class DeferredOrderGrid extends OrderGrid {
            static { addCustomAttribute(this, Attributes.deferInit()); }
            protected override getPersistenceStorage() {
                return {
                    getItem: () => new Promise(r => setTimeout(() => r(JSON.stringify({ quickFilters: { ShipVia: ["1", "2"] } })), 20)),
                    setItem: () => { }
                } as any;
            }
        }
        const grid = await new DeferredOrderGrid({ element: document.body.appendChild(document.createElement("div")) }).initAsync();
        await vi.waitFor(() => expect(fetchSpy.requests.some(r => r.url.includes("/List"))).toBe(true));
        // the first request has the restored value, read from an async storage after the lookup of the editor loaded
        const list = fetchSpy.requests.filter(r => r.url.includes("/List"));
        expect(list[0].data.EqualityFilter.ShipVia).toEqual(["1", "2"]);
        grid.destroy();
    });
});
