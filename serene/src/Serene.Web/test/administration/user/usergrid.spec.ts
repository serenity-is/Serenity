import { mockAdmin, mockDynamicData, mockFetch, mockGridSize, mockRowLookup, unmockFetch, waitForAjaxRequests } from "test-utils";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { UserDialog } from "../../../Modules/Administration/User/UserDialog";
import { UserGrid } from "../../../Modules/Administration/User/UserGrid";
import { RoleRow, UserColumns, UserRow, UserService } from "../../../Modules/ServerTypes/Administration";

beforeAll(() => {
    mockDynamicData();
    mockAdmin();
    mockGridSize();
    mockFetch({ "*": () => ({ Entities: [], TotalCount: 0 }) });
});

afterAll(() => {
    unmockFetch();
});

beforeEach(() => {
    mockRowLookup(RoleRow, [{ RoleId: 1, RoleName: "Admin" }] as any);
});

// waits for the initial load of a grid
async function waitForInitialLoad() {
    const fetchSpy = mockFetch();
    await vi.waitFor(() => expect(fetchSpy.requests.some(x => x.url.endsWith("/List"))).toBe(true), { timeout: 5000 });
    await waitForAjaxRequests();
}

beforeEach(() => {
    mockFetch().requests.length = 0;
});

afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

describe("UserGrid", () => {
    it("wires up columns, dialog, id, isActive, localText and service", async () => {
        const grid = await new UserGrid({}).initAsync();
        expect(grid["getColumnsKey"]()).toBe(UserColumns.columnsKey);
        expect(grid["getDialogType"]()).toBe(UserDialog);
        expect(grid["getIdProperty"]()).toBe(UserRow.idProperty);
        expect(grid["getIsActiveProperty"]()).toBe(UserRow.isActiveProperty);
        expect(grid["getLocalTextPrefix"]()).toBe(UserRow.localTextPrefix);
        expect(grid["getService"]()).toBe(UserService.baseUrl);
        expect(grid["getDefaultSortBy"]()).toEqual([UserRow.Fields.Username]);
        expect(grid["createIncludeDeletedButton"]()).toBeUndefined();
        await waitForInitialLoad();
        grid.destroy();
    });

    it("formats the roles column with role names", async () => {
        const grid = await new UserGrid({}).initAsync();
        const columns = grid["createColumns"]();
        const roles = columns.find((x: any) => x.field == UserRow.Fields.Roles);
        expect(roles).toBeTruthy();
        // the roles lookup loads asynchronously
        await vi.waitFor(() => expect(roles.format({ value: [1], escape: (x: string) => x, item: {} } as any)).toContain("Admin"), { timeout: 5000 });
        await waitForInitialLoad();
        grid.destroy();
    });

    it("exposes deprecated lookup accessors", async () => {
        mockRowLookup(UserRow, [{ UserId: 1, Username: "admin" }] as any);
        expect(UserRow.getLookup().items.length).toBe(1);
        const lookup = await UserRow.getLookupAsync();
        expect(lookup.items.length).toBe(1);
    });
});
