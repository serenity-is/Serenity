import { describe, expect, it } from "vitest";
import type { FilterLine } from "./filterline";
import { FilterStore } from "./filterstore";

/** A line like `or (B`, with the and/or, the parentheses and the name of its field. */
function line(text: string): FilterLine {
    const [, isOr, right, left, field] = /^(or |and )?(\) )?(\()?(\w)$/.exec(text);
    return { field, isOr: isOr === "or ", leftParen: !!left, rightParen: !!right, criteria: [[field], "=", 1], displayText: field };
}

/** The criteria as the server reads them, with all the parentheses. */
function show(c: any): string {
    if (c[0] === "()")
        return show(c[1]);
    return c[1] === "=" ? c[0][0] : `(${show(c[0])} ${c[1]} ${show(c[2])})`;
}

describe("FilterStore.getCriteriaFor with parentheses", () => {
    it.each([
        [["A", "or (B", "and C", "and ) D"], "((A or (B and C)) and D)"],
        [["A", "and (B", "or C", "or ) D"], "((A and (B or C)) or D)"],
        [["(A", "or B", "or ) C"], "((A or B) or C)"],
        [["(A", "or B", "and ) C", "or D"], "(((A or B) and C) or D)"],
        [["(A", "or B", "and (C", "or D"], "((A or B) and (C or D))"],
        [["A", "or B", "and C"], "((A or B) and C)"]
    ])("joins %j with the and/or of each line", (lines, expected) => {
        expect(show(FilterStore.getCriteriaFor(lines.map(line)))).toBe(expected);
    });

    it("puts a filter without parentheses in a pair of them", () => {
        expect(FilterStore.getCriteriaFor([line("A")])).toEqual(["()", [["A"], "=", 1]]);
        expect(FilterStore.getCriteriaFor([line("(A")])).toEqual(["()", [["A"], "=", 1]]);
        expect(FilterStore.getCriteriaFor([])).toEqual([""]);
    });

    it("doesn't use the and/or of the first line, e.g. after the line before it was deleted", () => {
        expect(show(FilterStore.getCriteriaFor(["or (B", "and C", "and ) D"].map(line)))).toBe("((B and C) and D)");
    });
});
