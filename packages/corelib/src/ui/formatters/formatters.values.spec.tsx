import { formatterContext, GroupTotals, SleekGrid } from "@serenity-is/sleekgrid";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addLocalText, registerEnum } from "../../base";
import { AggregateFormatting, Aggregators } from "../../slick";
import { FormatterTypeRegistry } from "../../types/formattertyperegistry";
import { EditLink } from "../helpers/editlink";
import { PropertyItemColumnConverter } from "../helpers/propertyitemcolumnconverter";
import { BigIntFormatter } from "./bigintformatter";
import { DateFormatter } from "./dateformatter";
import { EnumFormatter } from "./enumformatter";
import { MinuteFormatter } from "./minuteformatter";

enum Day { Today = 1 }
registerEnum(Day, "Test.FormatterDay", "Test.FormatterDay");

afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
});

function cellText(format: any, value: any, enableHtmlRendering: boolean) {
    const element = document.body.appendChild(document.createElement("div"));
    const grid = new SleekGrid(element, [{ id: 1, x: value }], [{ id: "x", field: "x", format }], { renderAllRows: true, renderAllCells: true, enableHtmlRendering });
    const text = grid.getCellNode(0, 0).textContent;
    grid.destroy();
    return text;
}

describe("texts of formatters", () => {
    it.each([true, false])("shows the text of an enum as it is (HTML rendering %s)", html => {
        addLocalText("Enums.Test.FormatterDay.Today", "Aujourd'hui & <b>");
        const formatter = new EnumFormatter({ enumKey: "Test.FormatterDay" });
        expect(cellText((ctx: any) => formatter.format(ctx), 1, html)).toBe("Aujourd'hui & <b>");
        expect(EnumFormatter.toText(Day, 1)).toBe("Aujourd'hui & <b>");
        expect(EnumFormatter.format(Day, 1)).toBe("Aujourd&#39;hui &amp; &lt;b&gt;");
    });

    it.each([true, false])("shows a text that is not a date as it is (HTML rendering %s)", html => {
        const formatter = new DateFormatter();
        expect(cellText((ctx: any) => formatter.format(ctx), "R&D <b>", html)).toBe("R&D <b>");
    });

    it("writes negative minutes", () => {
        expect(MinuteFormatter.format(-90)).toBe("-01:30");
        expect(MinuteFormatter.format(-1)).toBe("-00:01");
        expect(MinuteFormatter.format(90)).toBe("01:30");
    });

    it.each([
        ["$#,##0", "$9,007,199,254,740,993"],
        ["#,##0 TL", "9,007,199,254,740,993 TL"],
        ["#,##0.00", "9,007,199,254,740,993.00"],
        ["0.##", "9007199254740993"],
        ["n0", "9,007,199,254,740,993"],
        ["n2", "9,007,199,254,740,993.00"],
        ["D20", "00009007199254740993"]
    ])("keeps the parts of the format %s for a number above 2^53", (format, expected) => {
        expect(BigIntFormatter.formatBigInt(9007199254740993n, format)).toBe(expected);
        expect(BigIntFormatter.formatBigInt(-9007199254740993n, format).replace("-", "")).toBe(expected);
    });

    it("encodes the ID in the address of an edit link", () => {
        expect(EditLink({ itemId: "A/B #1", itemType: "N.C" }).getAttribute("href")).toBe("#N-C/A%2FB%20%231");
    });
});

describe("a formatter that is loaded later", () => {
    it("keeps what its column was wrapped with, and asks for the fields that it needs", async () => {
        class LateFormatter {
            initializeColumn(column: any) { column.referencedFields = [...(column.referencedFields ?? []), "Extra"]; }
            format(ctx: any) { return "late " + ctx.value; }
        }
        vi.spyOn(FormatterTypeRegistry, "getOrLoad").mockReturnValue(Promise.resolve(LateFormatter) as any);
        const column = PropertyItemColumnConverter.toColumn({ name: "Name", formatterType: "Late" });
        const format = column.format;
        column.format = ctx => "[" + format(ctx) + "]";
        const populate = vi.fn();
        const ctx = (item: any) => formatterContext({ value: item.Name, item, column, grid: { getData: () => ({ populate }), getOptions: () => ({}) } as any });

        expect(column.format(ctx({ Name: "x" }))).toBe("[]");
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(column.format(ctx({ Name: "x" }))).toBe("[late x]");
        expect(column.format(ctx({ Name: "x" }))).toBe("[late x]");
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(populate).toHaveBeenCalledTimes(1);
    });
});

describe("totals of unusual values", () => {
    const total = (Type: any, values: any[], ...args: any[]) => {
        const aggregator = new Type("x", ...args), totals: any = {};
        aggregator.init();
        values.forEach(x => aggregator.accumulate(typeof x === "object" && x && !(x instanceof Date) ? x : { x }));
        aggregator.storeResult(totals);
        return totals[Type.aggregateKey].x;
    };

    it("leaves out what is not a number in sums and averages", () => {
        const values = [1, "2", 3n, true, " ", null, new Date(), "a"];
        expect(total(Aggregators.Sum, values)).toBe(6);
        expect(total(Aggregators.Avg, values)).toBe(2);
        expect(total(Aggregators.Avg, [true])).toBeNull();
    });

    it("compares numbers in texts, large integers and dates for the minimum and maximum", () => {
        expect(total(Aggregators.Max, ["9", "10"])).toBe("10");
        expect(total(Aggregators.Min, ["9", "10"])).toBe("9");
        expect(total(Aggregators.Max, ["9007199254740993", "10000000000000000"])).toBe("10000000000000000");
        expect(total(Aggregators.Max, ["2026-01-02", null, "2026-12-01T10:00:00"])).toBe("2026-12-01T10:00:00");
        expect(total(Aggregators.Min, [5n, 3])).toBe(3);
        expect(total(Aggregators.Min, ["a", ""])).toBeNull();
    });

    it("stores a weighted average with its own name, also when it is zero", () => {
        expect(total(Aggregators.WeightedAvg, [{ x: 1, w: 1 }, { x: 4, w: 2 }], "w")).toBe(3);
        expect(total(Aggregators.WeightedAvg, [{ x: 0, w: 5 }], "w")).toBe(0);
    });
});

describe("texts of totals", () => {
    const show = (column: any, totals: any, enableHtmlRendering: boolean) => {
        const item = Object.assign(new GroupTotals<any>(), totals);
        return (AggregateFormatting.groupTotalsFormat(formatterContext({ column, item, enableHtmlRendering })) as HTMLElement).textContent;
    };

    it.each([true, false])("shows a value with a special character as it is (HTML rendering %s)", html => {
        expect(show({ field: "x" }, { min: { x: "1'234 & <b>" } }, html)).toBe("1'234 & <b>");
    });

    it("never puts a value into the content of an element as HTML", () => {
        const ctx = formatterContext({ enableHtmlRendering: false });
        expect(AggregateFormatting.createAggregateValueNode({ field: "x" } as any, "<img src=x>", ctx).children.length).toBe(0);
        expect(AggregateFormatting.createAggregateValueNode({ field: "x", format: (c: any) => c.escape() } as any, "<img src=x>", ctx).children.length).toBe(0);
    });

    it("shows the total of a field that has the name of a property of the group", () => {
        expect(show({ field: "count" }, { group: { count: 7 }, sum: { count: 42 } }, false)).toBe("42");
    });
});
