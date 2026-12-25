import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatISODateTimeUTC, setScriptData, type PropertyItem } from "../../base";
import { propertyItemToQuickFilter } from "../datagrid/datagrid-internal";
import { BooleanEditor } from "../editors/booleaneditor";
import { RadioButtonEditor } from "../editors/radiobuttoneditor";
import { DateTimeFiltering } from "./datetimefiltering";
import { EditorFiltering } from "./editorfiltering";
import type { IFiltering } from "./ifiltering";
import { LookupFiltering } from "./lookupfiltering";
import { StringFiltering } from "./stringfiltering";

// used by their names
void [BooleanEditor, RadioButtonEditor];

function create<T extends IFiltering>(filtering: T, field: PropertyItem, operator: string): T {
    filtering.set_container(document.body.appendChild(document.createElement("div")));
    filtering.set_field(field);
    filtering.set_operator({ key: operator });
    filtering.createEditor();
    return filtering;
}

beforeEach(() => {
    setScriptData("Lookup.FilterValues", {
        items: [{ id: 1, parent: 1, text: "One" }, { id: 2, parent: 2, text: "Two" }], idField: "id", textField: "text"
    });
});

afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
});

describe("LookupFiltering", () => {
    const editorParams = { lookupKey: "FilterValues", cascadeFrom: "Country", cascadeField: "parent" };

    it("lists all the items of a lookup that depends on another field in the form", async () => {
        const filtering = create(new LookupFiltering(), { name: "City", editorParams }, "eq");
        await (filtering as any).editor.initAsync();
        expect((filtering as any).editor.items.length).toBe(2);
    });

    it("lets a quick filter depend on another one by the field of the form", () => {
        const options = (quickFilterParams?: any) => propertyItemToQuickFilter({ name: "City", filteringType: "Lookup", editorParams, quickFilterParams }).options;
        expect(options()).toEqual({ lookupKey: "FilterValues" });
        expect(options({ cascadeFrom: "Region" })).toEqual({ lookupKey: "FilterValues", cascadeFrom: "Region", cascadeField: "parent" });
        expect(options({ cascadeFrom: "Region", cascadeField: "region" }).cascadeField).toBe("region");
    });

    it("finds the rows with one of the values of an editor for multiple values", () => {
        const field = { name: "City", editorParams: { lookupKey: "FilterValues", multiple: true } };
        const filtering = create(new LookupFiltering(), field, "eq");
        expect(() => filtering.getCriteria()).toThrow();
        (filtering as any).editor.values = ["1", "2"];
        expect(filtering.getCriteria().criteria).toEqual([["City"], "in", [["1", "2"]]]);
        filtering.set_operator({ key: "ne" });
        expect(filtering.getCriteria().criteria).toEqual([["City"], "not in", [["1", "2"]]]);
    });
});

describe("DateTimeFiltering", () => {
    function criteria(operator: string, value: string, editorParams?: any) {
        const filtering = create(new DateTimeFiltering(), { name: "D", title: "D", editorParams }, operator);
        (filtering as any).editor.value = value;
        // the formats of the texts are not loaded in the tests
        vi.spyOn(filtering as any, "displayText").mockImplementation((_, values: any[]) => values[0]);
        return filtering.getCriteria();
    }

    it.each([
        ["eq", [[["D"], ">=", "2026-12-25T14:30:00"], "and", [["D"], "<", "2026-12-25T14:31:00"]]],
        ["ne", ["()", [[["D"], "<", "2026-12-25T14:30:00"], "or", [["D"], ">=", "2026-12-25T14:31:00"]]]],
        ["lt", [["D"], "<", "2026-12-25T14:30:00"]],
        ["le", [["D"], "<", "2026-12-25T14:31:00"]],
        ["gt", [["D"], ">=", "2026-12-25T14:31:00"]],
        ["ge", [["D"], ">=", "2026-12-25T14:30:00"]]
    ])("uses the time for %s", (operator, expected) => {
        const result = criteria(operator, "2026-12-25T14:30:00.000");
        expect(result.criteria).toEqual(expected);
        expect(result.displayText).toContain("14:30");
    });

    it("is for the whole day without a time", () => {
        const result = criteria("gt", "2026-12-25T00:00:00.000");
        expect(result.criteria).toEqual([["D"], ">=", "2026-12-26"]);
        expect(result.displayText).not.toContain("00:00");
    });

    it("sends the UTC times of the local day for a UTC field", () => {
        const start = new Date(2026, 11, 25), end = new Date(2026, 11, 26);
        const result = criteria("eq", formatISODateTimeUTC(start), { useUtc: true });
        expect(result.criteria).toEqual([[["D"], ">=", formatISODateTimeUTC(start)], "and", [["D"], "<", formatISODateTimeUTC(end)]]);
    });

    it("starts the calendar with the whole day", () => {
        const filtering = create(new DateTimeFiltering(), { name: "D" }, "eq");
        expect((filtering as any).editor.getFlatpickrOptions().defaultHour).toBe(0);
    });
});

describe("filter texts and empty values", () => {
    it("needs a value for contains and starts with, but not for equals", () => {
        for (const operator of ["contains", "startswith"]) {
            const filtering = create(new StringFiltering(), { name: "S" }, operator);
            expect(() => filtering.getCriteria()).toThrow();
        }
        expect(create(new StringFiltering(), { name: "S" }, "eq").getCriteria().criteria).toEqual([["S"], "=", ""]);
    });

    it("shows nothing for a line without a state", () => {
        const filtering = create(new StringFiltering(), { name: "S" }, "eq");
        filtering.loadState(undefined);
        expect(filtering.get_container().querySelector("input").value).toBe("");
    });

    it("tells the selected radio button and the state of a check box", () => {
        const radio = create(new EditorFiltering({ editorType: "RadioButton" }), { name: "R", editorParams: { lookupKey: "FilterValues" } }, "eq");
        (radio as any).editor.value = "2";
        expect(radio.getEditorText()).toBe("Two");

        const check = create(new EditorFiltering({ editorType: "Boolean" }), { name: "B" }, "eq");
        (check as any).editor.value = true;
        const on = check.getEditorText();
        (check as any).editor.value = false;
        expect(check.getEditorText()).not.toBe(on);
    });
});
