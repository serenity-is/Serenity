import { Enum, EnumTypeRegistry, Formatter, formatterTypeInfo, htmlEncode, localText, registerType, SelectEditorTexts } from "@serenity-is/corelib";
import { FormatterContext, FormatterResult } from "@serenity-is/sleekgrid";
import { nsExtensions } from "../ServerTypes/Namespaces";

export class EnumSelectFormatter implements Formatter {
    static [Symbol.typeInfo] = formatterTypeInfo(nsExtensions); static { registerType(this); }

    constructor(public readonly props: { enumKey?: string, allowClear?: boolean, emptyItemText?: string } = {}) {
        this.props ??= {}
        this.props.allowClear ??= true;
    }

    format(ctx: FormatterContext): FormatterResult {
        const enumType = EnumTypeRegistry.get(this.props.enumKey ?? "EnumKeyOptionNotSpecified!");

        return (
            <select>
                {this.props.allowClear && <option value="">
                    {htmlEncode(this.props.emptyItemText ?? SelectEditorTexts.EmptyItemText)}
                </option>}
                {Enum.getValues(enumType).map(x => {
                    const value = String(x);
                    const name = Enum.toString(enumType, x);
                    // a member may declare a key of its own, or none, in which case its text is shown as it is, as in EnumEditor
                    const textKey = Enum.getTextKey(enumType, x);
                    const text = Enum.getText(enumType, x) ?? name;
                    return (
                        <option value={value} selected={value == ctx.value}>
                            {textKey === "" ? text : localText(textKey ?? "Enums." + this.props.enumKey + "." + name, text)}
                        </option>
                    );
                })}
            </select>
        );
    }

    get enumKey() { return this.props.enumKey }
    set enumKey(value) { this.props.enumKey = value }

    get allowClear() { return this.props.allowClear }
    set allowClear(value) { this.props.allowClear = value }

    get emptyItemText() { return this.props.emptyItemText }
    set emptyItemText(value) { this.props.emptyItemText = value }
}