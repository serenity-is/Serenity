import { PropertyDialog } from "@serenity-is/corelib";
import { EntityDialogWrapper, mockAdmin, mockFetch, mockGridSize, unmockFetch } from "test-utils";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import initPage, { StaticTextBlockDialog } from "../../Modules/Editors/StaticTextBlock/StaticTextBlockPage";
import { StaticTextBlockForm } from "../../Modules/ServerTypes/Demo";

beforeAll(() => {
    mockAdmin();
    mockGridSize();
    mockFetch({ "*": () => ({ Entities: [], TotalCount: 0 }) });
});

afterAll(() => {
    unmockFetch();
});

afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

describe("StaticTextBlockPage", () => {
    it("opens the static text block dialog", () => {
        const open = vi.spyOn(StaticTextBlockDialog.prototype, "dialogOpen").mockImplementation((() => ({})) as any);
        initPage();
        expect(open).toHaveBeenCalled();
    });
});

describe("StaticTextBlockDialog", () => {
    it("extends the property dialog and wires the form", () => {
        const wrapper = new EntityDialogWrapper(new StaticTextBlockDialog({}) as any);
        expect(wrapper.actual instanceof PropertyDialog).toBe(true);
        expect(wrapper.actual["getFormKey"]()).toBe(StaticTextBlockForm.formKey);
        expect(wrapper.actual["dialogTitle"]).toBe("A form with static text blocks");
        wrapper.actual.destroy();
    });

    it("is a static panel of the page, without buttons", () => {
        const wrapper = new EntityDialogWrapper(new StaticTextBlockDialog({}) as any);
        const opt = wrapper.actual["getDialogOptions"]();
        expect(opt.preferPanel).toBe(true);
        expect(opt.closeButton).toBe(false);
        expect(opt.buttons).toEqual([]);
        wrapper.actual.destroy();
    });

    it("loads the initial display field value", async () => {
        const wrapper = await new EntityDialogWrapper(new StaticTextBlockDialog({}) as any).initAsync();
        const load = vi.spyOn(wrapper.actual["propertyGrid"], "load");
        wrapper.actual["loadInitialEntity"]();
        expect(load).toHaveBeenCalledWith(expect.objectContaining({
            DisplayFieldValue: expect.stringContaining("DisplayFieldValue")
        }));
        wrapper.actual.destroy();
    });
});
