import { FormatterContext, FormatterResult } from "@serenity-is/sleekgrid";
import { Enum, EnumKeyAttribute, formatterTypeInfo, getCustomAttribute, getTypeFullName, htmlEncode, isPromiseLike, localText, nsSerenity, registerType } from "../../base";
import { Formatter } from "../../slick";
import { EnumTypeRegistry } from "../../types/enumtyperegistry";

/** Renders enum values as localized text via `Enums.<EnumKey>.<Name>`. */
export class EnumFormatter implements Formatter {
    static [Symbol.typeInfo] = formatterTypeInfo(nsSerenity); static { registerType(this); }

    /**
     * Creates a new EnumFormatter.
     * @param props - Formatter options.
     * @param props.enumKey - Full enum key (e.g. `"MyProject.MyEnum"`). Resolved via {@link EnumTypeRegistry}.
     */
    constructor(public readonly props: { enumKey?: string } = {}) {
        this.props ??= {};
    }

    /**
     * Formats the enum value as localized text.
     * @param ctx - Formatter context containing the enum value.
     * @returns Localized enum text or a placeholder element when the enum type loads asynchronously.
     */
    format(ctx: FormatterContext): FormatterResult {
        const enumType = EnumTypeRegistry.getOrLoad(this.enumKey);
        if (isPromiseLike(enumType)) {
            const node = document.createElement("span");
            enumType.then(resolved => {
                const text = new Text(EnumFormatter.toText(resolved, ctx.value));
                node.parentElement && node.replaceWith(text);
            });
            return node;
        }
        const text = EnumFormatter.toText(enumType, ctx.value);
        return ctx.escape ? ctx.escape(text) : htmlEncode(text);
    }

    /** Gets the enum key used to resolve the enum type. @returns The enum key. */
    get enumKey() { return this.props.enumKey; }
    /**
     * Sets the enum key used to resolve the enum type.
     * @param value - The enum key.
     */
    set enumKey(value: string) { this.props.enumKey = value; }

    /**
     * Formats an enum value given an enum type.
     * @param enumType - Registered enum object.
     * @param value - Enum value, numeric or string.
     * @returns Localized display text.
     */
    static format(enumType: any, value: any) {
        return htmlEncode(EnumFormatter.toText(enumType, value));
    }

    /**
     * Returns the localized text of an enum value as plain text, e.g. for the content of an element, unlike
     * {@link format}, which encodes it to be a part of HTML.
     * @param enumType - The enum type.
     * @param value - The enum value.
     * @returns The localized text, or an empty string when the value is null.
     */
    static toText(enumType: any, value: any): string {
        if (value == null)
            return '';

        const name = Enum.toString(enumType, value);
        if (!name)
            return '';

        const enumKey = getCustomAttribute(enumType, EnumKeyAttribute, false)?.value ??
            getTypeFullName(enumType);
        return localText("Enums." + enumKey + '.' + name, name);
    }

    /**
     * Gets localized text for an enum name.
     * @param enumKey - Enum key (e.g. `"MyEnum"`).
     * @param name - Member name.
     * @returns Localized string (falls back to name).
     */
    static getText(enumKey: string, name: string) {
        if (!name)
            return '';

        return htmlEncode(localText("Enums." + enumKey + '.' + name, name));
    }

    /**
     * Gets the member name for a value.
     * @param enumType - Enum object.
     * @param value - Numeric value.
     * @returns Enum member name or empty string.
     */
    static getName(enumType: any, value: any) {
        if (value == null) {
            return '';
        }
        return Enum.toString(enumType, value);
    }
}
