import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Fluent, setScriptData, type PropertyItem } from "../../base";
import { getWidgetFrom } from "../widgets/widgetutils";
import { FilterDialog } from "./filterdialog";
import { FilterDisplayBar } from "./filterdisplaybar";
import type { FilterLine } from "./filterline";
import { FilterPanel } from "./filterpanel";
import { FilterStore } from "./filterstore";
import { IntegerFiltering } from "./integerfiltering";
import { LookupFiltering } from "./lookupfiltering";

// used by their names
void [IntegerFiltering, LookupFiltering];

const fields: PropertyItem[] = [
    { name: "Qty", title: "Qty", filteringType: "Integer" },
    { name: "Price", title: "Price", filteringType: "Integer" },
    { name: "Category", title: "Category", filteringType: "Lookup", editorParams: { lookupKey: "FilterDialogApply" } }
];

const qtyLine = (): FilterLine => ({ field: "Qty", operator: "eq", state: 5, criteria: [["Qty"], "=", 5], displayText: "Qty is 5" });

async function open(lines: FilterLine[]) {
    const store = new FilterStore(fields);
    store.get_items().push(...lines);
    const changed = vi.fn();
    const dialog = await new FilterDialog({}).initAsync();
    const panel = dialog.get_filterPanel();
    panel.set_store(store);
    store.add_changed(changed);
    const rows = () => Array.from(panel.domNode.querySelectorAll<HTMLElement>(".filter-line"));
    const ok = () => {
        const e = new Event("click", { cancelable: true });
        (dialog as any).getDialogButtons()[0].click(e);
        return e;
    };
    return { store, changed, dialog, panel, rows, ok };
}

function selectField(panel: FilterPanel, row: HTMLElement, field: string) {
    getWidgetFrom<any>(row.querySelector("input.field-select")).value = field;
    panel["rowFieldChange"](row);
}

describe("FilterDialog", () => {
    beforeEach(() => {
        setScriptData("Lookup.FilterDialogApply", { items: [{ id: 1, text: "One" }], idField: "id", textField: "text" });
    });

    afterEach(() => {
        Fluent(document.body).empty();
        vi.restoreAllMocks();
    });

    it("stays open and keeps the filter when a line has no value", async () => {
        const { store, changed, panel, rows, ok } = await open([qtyLine()]);
        panel["addEmptyRow"](false);
        selectField(panel, rows()[1], "Price");

        for (let i = 0; i < 2; i++) {
            expect(ok().defaultPrevented).toBe(true);
            expect(panel.hasErrors).toBe(true);
            expect(panel.domNode.querySelectorAll("span.error").length).toBe(1);
        }
        expect(changed).not.toHaveBeenCalled();
        expect(store.get_items().map(x => x.field)).toEqual(["Qty"]);
    });

    it("applies the deletion of the last line with the OK button", async () => {
        const { store, changed, rows, ok } = await open([qtyLine()]);
        rows()[0].querySelector<HTMLElement>("a.delete").click();
        expect(changed).not.toHaveBeenCalled();
        expect(store.get_items().length).toBe(1);
        // an empty line to start again with
        expect(rows().length).toBe(1);

        expect(ok().defaultPrevented).toBe(false);
        expect(store.get_items().length).toBe(0);
        expect(changed).toHaveBeenCalledTimes(1);
    });

    it("applies it at once in a panel that doesn't wait for a button", async () => {
        const store = new FilterStore(fields);
        store.get_items().push(qtyLine());
        const panel = await new FilterPanel({}).initAsync();
        panel.set_store(store);
        panel.domNode.querySelector<HTMLElement>("a.delete").click();
        expect(store.get_items().length).toBe(0);
        panel.destroy();
    });

    it("opens for a filter that has a field that doesn't exist anymore, without its line", async () => {
        const { rows } = await open([{ field: "Removed", operator: "eq", state: "1", criteria: [["Removed"], "=", "1"], displayText: "x" }, qtyLine()]);
        expect(rows().length).toBe(1);
    });

    it("destroys the editors of a deleted line", async () => {
        const { rows } = await open([qtyLine(), { field: "Category", operator: "eq", state: "1", criteria: [["Category"], "=", "1"], displayText: "x" }]);
        const editor = getWidgetFrom<any>(rows()[1].querySelector("input.field-select"));
        expect(editor.domNode).toBeTruthy();
        rows()[1].querySelector<HTMLElement>("a.delete").click();
        expect(editor.domNode).toBeFalsy();
    });

    it("keeps the text of a lookup that is still loading when its line is not changed", async () => {
        const { store, panel, ok } = await open([{ field: "Category", operator: "eq", state: "1", criteria: [["Category"], "=", "1"], displayText: "Category is One" }]);
        const row: any = panel.domNode.querySelector(".filter-line");
        vi.spyOn(row.__Filtering.editor, "text", "get").mockReturnValue("");
        ok();
        expect(store.get_items()[0].displayText).toBe("Category is One");
    });

    it("has links that can be reached with the keyboard", async () => {
        const { rows, store } = await open([qtyLine()]);
        expect(rows()[0].querySelector("a.delete").hasAttribute("href")).toBe(true);
        const bar = new FilterDisplayBar({});
        bar.set_store(store);
        expect(Array.from(bar.domNode.querySelectorAll("a")).every(x => x.hasAttribute("href"))).toBe(true);
        bar.destroy();
    });
});
