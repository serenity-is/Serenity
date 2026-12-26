import { Formatter, formatterTypeInfo, htmlEncode, registerType, toSingleLine } from "@serenity-is/corelib";
import { FormatterContext, FormatterResult } from "@serenity-is/sleekgrid";
import { nsExtensions } from "../ServerTypes/Namespaces";

export class SingleLineTextFormatter implements Formatter {
    static [Symbol.typeInfo] = formatterTypeInfo(nsExtensions); static { registerType(this); }

    format(ctx: FormatterContext): FormatterResult {
        const text = SingleLineTextFormatter.toText(ctx.value);
        return ctx.escape ? ctx.escape(text) : text;
    }

    /** Gets the text of a value that may have HTML in it, in a single line. The text is HTML encoded. */
    public static formatValue(value: string) {
        return htmlEncode(SingleLineTextFormatter.toText(value));
    }

    private static toText(value: string): string {
        // the content of a template belongs to an inert document, so the browser only parses it
        const template = document.createElement("template");
        template.innerHTML = value ?? '';
        return toSingleLine(template.content.textContent);
    }
}