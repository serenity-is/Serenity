import * as corelib from "@serenity-is/corelib";
import { Fluent, confirmDialog } from "@serenity-is/corelib";
import { CustomerService } from "@serenity-is/demo.northwind";
import { mockAdmin, mockGridSize } from "test-utils";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import initPage, { InlineActionGrid } from "../../../Modules/Grids/RowActions/InlineActionButtons/InlineActionButtonsPage";

const orderLoadEntitySpy = vi.fn();

vi.mock(import("@serenity-is/corelib"), async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        confirmDialog: vi.fn().mockImplementation((_, onYes) => onYes())
    }
});

vi.mock(import("@serenity-is/demo.northwind"), async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        OrderDialog: class extends actual.OrderDialog {
            constructor(opt?: any) {
                super(opt);
                this.loadEntityAndOpenDialog = orderLoadEntitySpy;
            }
        } as any
    }
});

beforeAll(() => {
    mockAdmin();
    mockGridSize();
    vi.useFakeTimers();
});

afterEach(() => {
    vi.clearAllMocks();
    vi.clearAllTimers();
    Fluent(document.body).empty();
});

async function createInlineActionGrid(): Promise<InlineActionGrid> {
    const div = document.body.appendChild(document.createElement("div"));
    const grid = await new InlineActionGrid({ element: div }).initAsync();

    grid.setItems([
        {
            CustomerID: "A1357"
        }, {
            CustomerID: "A2468"
        }
    ]);

    return grid;
}

describe("Inline Action Buttons", () => {
    it("initializes the page", () => {
        const spy = vi.spyOn(corelib, "gridPageInit").mockReturnValue({} as any);
        initPage();
        expect(spy).toHaveBeenCalledWith(InlineActionGrid);
    });

    it("should call edit item when clicking view-details action", async () => {
        const grid = await createInlineActionGrid();
        const editSpy = (grid as any).editItem = vi.fn();

        const actions = grid.element.findAll<HTMLAnchorElement>(".inline-action[data-action=view-details]");
        expect(actions.length).toBe(2);
        actions[1].click();
        expect(editSpy).toHaveBeenCalledTimes(1);
        expect(editSpy).toHaveBeenLastCalledWith("A2468");
        actions[0].click();
        expect(editSpy).toHaveBeenLastCalledWith("A1357");
    });

    it("should create a new order dialog when clicking new-order action", async () => {
        const grid = await createInlineActionGrid();
        const actions = grid.element.findAll<HTMLAnchorElement>(".inline-action[data-action=new-order]");
        expect(actions.length).toBe(2);

        actions[1].click();
        expect(orderLoadEntitySpy).toHaveBeenCalledTimes(1);
        expect(orderLoadEntitySpy).toHaveBeenLastCalledWith({ CustomerID: "A2468" });
        actions[0].click();
        expect(orderLoadEntitySpy).toHaveBeenLastCalledWith({ CustomerID: "A1357" });
    });

    it("should ignore clicks when the default is already prevented", async () => {
        const grid = await createInlineActionGrid();
        const spy = vi.spyOn(Fluent, "isDefaultPrevented").mockReturnValue(true);
        const deleteSpy = vi.spyOn(CustomerService, "Delete").mockImplementation((() => null) as any);
        grid.element.findAll<HTMLAnchorElement>(".inline-action[data-action=delete-row]")[0].click();
        expect(deleteSpy).not.toHaveBeenCalled();
        spy.mockRestore();
        grid.destroy();
    });

    it("should confirm and delete the customer when clicking delete-row action", async () => {
        const grid = await createInlineActionGrid();
        const actions = grid.element.findAll<HTMLAnchorElement>(".inline-action[data-action=delete-row]");
        expect(actions.length).toBe(2);

        const deleteSpy = vi.spyOn(CustomerService, "Delete").mockImplementation(((request: any, onSuccess: any) => {
            onSuccess?.();
            return null as any;
        }) as any);
        const refresh = vi.spyOn(grid, "refresh").mockImplementation((() => { }) as any);

        actions[1].click();
        expect(confirmDialog).toHaveBeenCalledTimes(1);
        expect(deleteSpy).toHaveBeenCalledTimes(1);
        expect(deleteSpy).toHaveBeenLastCalledWith({ EntityId: "A2468" }, expect.anything());
        expect(refresh).toHaveBeenCalled();
        actions[0].click();
        expect(confirmDialog).toHaveBeenCalledTimes(2);
        expect(deleteSpy).toHaveBeenLastCalledWith({ EntityId: "A1357" }, expect.anything());
    });
});