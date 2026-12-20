import { DecimalEditor } from "@serenity-is/corelib";
import { OrderDetailRow, ProductRow } from "@serenity-is/demo.northwind";
import { GridEditorDialog } from "@serenity-is/extensions";
import { EntityDialogWrapper, mockAdmin, mockFetch, mockGridSize, mockRowLookup, unmockFetch } from "test-utils";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import initPage, { ChangingLookupTextDialog, ChangingLookupTextEditor } from "../../../Modules/Editors/Lookups/ChangingLookupText/ChangingLookupTextPage";
import { ChangingLookupTextForm } from "../../../Modules/ServerTypes/Demo";

beforeAll(() => {
    mockAdmin();
    mockGridSize();
    mockRowLookup(ProductRow, [{ ProductID: 1, ProductName: "Chai", UnitPrice: 18.5, UnitsInStock: 5, SupplierCompanyName: "Exotic" }]);
    mockFetch({ "*": () => ({ Entities: [], TotalCount: 0 }) });
});

afterAll(() => {
    unmockFetch();
});

afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

describe("ChangingLookupTextPage", () => {
    it("initializes the dialog page", async () => {
        const open = vi.spyOn(ChangingLookupTextDialog.prototype, "loadNewAndOpenDialog").mockImplementation((() => ({})) as any);
        await initPage();
        expect(open).toHaveBeenCalled();
    });
});

describe("ChangingLookupTextEditor", () => {
    it("uses the product lookup key", () => {
        const editor = new ChangingLookupTextEditor({});
        expect(editor["getLookupKey"]()).toBe(ProductRow.lookupKey);
        editor.destroy();
    });

    it("appends price, stock and supplier to the item text", () => {
        const editor = new ChangingLookupTextEditor({});
        const text = editor["getItemText"](
            { ProductID: 1, ProductName: "Chai", UnitPrice: 18.5, UnitsInStock: 5, SupplierCompanyName: "Exotic" } as ProductRow,
            { textField: "ProductName" } as any);
        expect(text).toContain("Chai");
        expect(text).toContain("$18.50");
        expect(text).toContain("5 in stock");
        expect(text).toContain("Exotic");
        editor.destroy();
    });

    it("reports out of stock and unknown supplier", () => {
        const editor = new ChangingLookupTextEditor({});
        const text = editor["getItemText"](
            { ProductID: 1, ProductName: "Chai", UnitPrice: 1, UnitsInStock: 0 } as ProductRow,
            { textField: "ProductName" } as any);
        expect(text).toContain("out of stock");
        expect(text).toContain("Unknown");
        editor.destroy();
    });
});

describe("ChangingLookupTextDialog", () => {
    it("extends the grid editor dialog and wires form", async () => {
        const wrapper = await new EntityDialogWrapper(new ChangingLookupTextDialog({})).initAsync();
        expect(wrapper.actual instanceof GridEditorDialog).toBe(true);
        expect(wrapper.actual["getFormKey"]()).toBe(ChangingLookupTextForm.formKey);
        expect(wrapper.actual["getLocalTextPrefix"]()).toBe(OrderDetailRow.localTextPrefix);
        expect(wrapper.actual["isStaticPanel"]()).toBe(true);
        wrapper.actual.destroy();
    });

    it("hides apply changes and save and close buttons", async () => {
        const wrapper = await new EntityDialogWrapper(new ChangingLookupTextDialog({})).initAsync();
        wrapper.actual["updateInterface"]();
        const toolbar = wrapper.actual["toolbar"];
        expect(toolbar.isActionHidden("apply-changes")).toBe(true);
        expect(toolbar.isActionHidden("save-and-close")).toBe(true);
        expect(toolbar.findButton("apply-changes-button").getNode().hidden).toBe(true);
        expect(toolbar.findButton("save-and-close-button").getNode().hidden).toBe(true);
        wrapper.actual.destroy();
    });

    it("updates unit price when a product is selected", async () => {
        const wrapper = await new EntityDialogWrapper(new ChangingLookupTextDialog({})).initAsync();
        const form = wrapper.actual["form"] as ChangingLookupTextForm;
        form.ProductID.value = 1 as any;
        form.ProductID.element.trigger("change");
        // the handler awaits the product lookup
        await vi.waitFor(() => expect(form.UnitPrice.value).toBe(18.5), { timeout: 5000 });
        wrapper.actual.destroy();
    });

    it("does not update unit price when the product is cleared", async () => {
        const wrapper = await new EntityDialogWrapper(new ChangingLookupTextDialog({})).initAsync();
        const form = wrapper.actual["form"] as ChangingLookupTextForm;
        form.UnitPrice.value = 99 as any;
        form.ProductID.value = null;
        // the handler returns at once without a product, before it would await the lookup
        const getLookup = vi.spyOn(ProductRow, "getLookupAsync");
        form.ProductID.element.trigger("change");
        expect(getLookup).not.toHaveBeenCalled();
        expect(form.UnitPrice.value).toBe(99);
        wrapper.actual.destroy();
    });

    it("validates that discount is not higher than total price", async () => {
        let rule: any;
        vi.spyOn(DecimalEditor.prototype, "addValidationRule").mockImplementation((_uniqueName: string, r: any) => { rule = r; });
        const wrapper = await new EntityDialogWrapper(new ChangingLookupTextDialog({})).initAsync();
        const form = wrapper.actual["form"] as ChangingLookupTextForm;
        form.UnitPrice.value = 10 as any;
        form.Quantity.value = 2;
        form.Discount.value = 25;
        expect(rule()).toContain("Discount can't be higher than total price!");
        form.Discount.value = 1;
        expect(rule()).toBeUndefined();
        wrapper.actual.destroy();
    });
});
