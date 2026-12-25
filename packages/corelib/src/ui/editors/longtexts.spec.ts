import { describe, expect, it } from "vitest";
import { Culture, parseDecimal } from "../../base";
import { parseTypedDate } from "../helpers/dateediting";
import { AutoNumeric } from "./autonumeric";
import { sortItems } from "./servicelookupeditor-localprocess";

describe("a very long text", () => {
    const zeros = "0".repeat(100000), spaces = " ".repeat(100000);

    function setNumber(value: string) {
        const input = document.createElement("input");
        AutoNumeric.init(input, { vMin: "-999999999999", vMax: "999999999999", mDec: 4 });
        AutoNumeric.setValue(input, value);
        return input.value;
    }

    it.each<[string, () => any, any]>([
        ["a number that is read", () => parseDecimal(zeros + "x"), NaN],
        ["a number with zeros in its decimals", () => setNumber("1." + zeros + "1"), "1.0000"],
        ["a number without an exponent", () => setNumber(zeros), "0.0000"],
        ["a date", () => parseTypedDate("!" + spaces + "a\nb").valueOf(), NaN],
        ["a sort", () => sortItems([{ n: 1 }, { n: 2 }], ["a" + spaces + "b"]).map(x => x.n), [1, 2]]
    ])("doesn't take long as %s", (_, run, expected) => {
        const start = performance.now();
        expect(run()).toEqual(expected);
        expect(performance.now() - start).toBeLessThan(1000);
    });
});

describe("the texts that are read without a slow expression", () => {
    it("are the same numbers", () => {
        for (const [text, value] of [["1.5", 1.5], [".5", 0.5], ["5.", 5], ["-1,234.50", -1234.5], [" +7 ", 7], ["1.2.3", NaN], ["1 2", NaN], ["", null]])
            expect(parseDecimal(text as string), text as string).toEqual(value);
        expect(Culture.decimalSeparator).toBe(".");
    });

    it("are the same dates, and one that starts with a T is not empty", () => {
        expect(parseTypedDate("05/06/2024   10:30")).toEqual(new Date(2024, 5, 5, 10, 30));
        expect(parseTypedDate("Tue May 02 2023")).toEqual(new Date(2023, 4, 2));
        expect(parseTypedDate("tomorrow").valueOf()).toBeNaN();
        expect(parseTypedDate("Tomorrow").valueOf()).toBeNaN();
        expect(parseTypedDate("05/06/2024\nabc").valueOf()).toBeNaN();
    });

    it("are the same sort fields, also for a name that ends with Desc or Asc", () => {
        const items = [{ Id: 1, Name: "b", ItemDesc: "x" }, { Id: 2, Name: "a", ItemDesc: "y" }];
        const ids = (...sort: string[]) => sortItems(items, sort).map(x => x.Id);
        expect(ids("Name")).toEqual([2, 1]);
        expect(ids(" Name  desc ")).toEqual([1, 2]);
        expect(ids("Name ASC")).toEqual([2, 1]);
        expect(ids("ItemDesc")).toEqual([1, 2]);
        expect(ids("ItemDesc DESC")).toEqual([2, 1]);
    });
});
