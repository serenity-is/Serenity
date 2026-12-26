import { applyFormatterResultToCellNode, formatterContext } from "@serenity-is/sleekgrid";
import { describe, expect, it, vi } from "vitest";
import { SingleLineTextFormatter } from "../../Modules/Formatters/SingleLineTextFormatter";

describe("SingleLineTextFormatter", () => {
    it("formats the ctx value", () => {
        const formatter = new SingleLineTextFormatter();
        expect(formatter.format({ value: "hello" } as any)).toBe("hello");
    });

    it("strips html tags and collapses newlines", () => {
        expect(SingleLineTextFormatter.formatValue("<div>line1</div> line2")).toBe("line1 line2");
        expect(SingleLineTextFormatter.formatValue("line1\r\nline2\nline3")).toBe("line1 line2 line3");
    });

    it("handles null value", () => {
        expect(SingleLineTextFormatter.formatValue(null)).toBe("");
    });

    it("html encodes special characters", () => {
        expect(SingleLineTextFormatter.formatValue("<b>&amp;</b>")).toBe("&amp;");
    });

    it("shows special characters as they are in a cell, whether the grid renders HTML or not", () => {
        for (const enableHtmlRendering of [false, true]) {
            const ctx = formatterContext({ value: "a < b &amp; c\nd", enableHtmlRendering } as any);
            const cell = document.createElement("div");
            applyFormatterResultToCellNode(ctx, new SingleLineTextFormatter().format(ctx), cell);
            expect(cell.textContent).toBe("a < b & c d");
        }
    });

    it("parses the value in an inert document", () => {
        const html = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML");
        const documents: Document[] = [];
        const spy = vi.spyOn(Element.prototype, "innerHTML", "set").mockImplementation(function (this: Element, value: string) {
            html.set.call(this, value);
            documents.push(this instanceof HTMLTemplateElement ? this.content.ownerDocument : this.ownerDocument);
        });
        try {
            expect(new SingleLineTextFormatter().format({ value: "x <img src='a.png'>" } as any)).toBe("x");
            expect(documents.length).toBeGreaterThan(0);
            expect(documents.every(x => x !== document && !x.defaultView)).toBe(true);
        }
        finally {
            spy.mockRestore();
        }
    });
});
