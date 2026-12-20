import { vi, type Mock } from "vitest";

/** A grid with a single loaded row, whose methods to open its dialog are mocks */
export function mockSampleGrid(): {
    openDialogsAsPanel: boolean, domNode: HTMLElement, getView: () => any, itemId: (item: any) => any,
    initEntityDialog: Mock, addButtonClick: Mock, editItem: Mock
} {
    return {
        openDialogsAsPanel: null as boolean,
        domNode: document.createElement("div"),
        getView: () => ({ getItems: () => [{ ID: 1 }] }),
        itemId: (item: any) => item.ID,
        initEntityDialog: vi.fn(),
        addButtonClick: vi.fn(),
        editItem: vi.fn()
    };
}
