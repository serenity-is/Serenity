import { FormatterContext, FormatterResult } from "@serenity-is/sleekgrid";
import { DialogTexts, faIcon, formatterTypeInfo, iconClassName, IconClassName, localText, nsSerenity, registerType } from "../../base";
import { Formatter } from "../../slick";

/**
 * Renders a boolean as a checkbox in the cells that can be edited, and elsewhere as a check mark for `true` and nothing
 * for `false`, so that a cell doesn't look like it can be changed (with optional text). In a header filter and the title
 * of a group it is the text.
 */
export class CheckboxFormatter implements Formatter {
    static [Symbol.typeInfo] = formatterTypeInfo(nsSerenity); static { registerType(this); }

    /**
     * Creates a new CheckboxFormatter.
     * @param props - Formatter options.
     * @param props.falseText - Text for `false`.
     * @param props.falseIcon - Icon for `false`.
     * @param props.nullText - Text for `null`.
     * @param props.nullIcon - Icon for `null`.
     * @param props.trueText - Text for `true`.
     * @param props.trueIcon - Icon for `true`.
     * @param props.showText - Whether to show text (defaults to `true`, or `false` in grid cells).
     * @param props.showHint - Whether to surface text as `title` hint.
     * @param props.showCheckbox - `true` for a checkbox in all the cells, e.g. when a click handler changes the value without
     * an editor, and `false` for none. By default, only the cells that can be edited have it.
     */
    constructor(public readonly props: {
        falseText?: string,
        falseIcon?: IconClassName,
        nullText?: string,
        nullIcon?: IconClassName,
        trueText?: string,
        trueIcon?: IconClassName,
        showText?: boolean,
        showHint?: boolean,
        showCheckbox?: boolean
    } = {}) {
        this.props ??= {};
    }

    /**
     * Formats the boolean value as a checkbox, a check mark or icon/text markup.
     * @param ctx - Formatter context containing the cell value.
     * @returns Checkbox, check mark, icon, or text markup for the cell.
     */
    format(ctx: FormatterContext): FormatterResult {
        const text = ctx.value == null ?
            localText(this.props.nullText, this.props.nullText ?? '') :
            (ctx.value ? localText(this.props.trueText, this.props.trueText ?? DialogTexts.YesButton) :
                localText(this.props.falseText, this.props.falseText ?? DialogTexts.NoButton));

        // there are only texts in these, where nothing would be shown for false
        const isTitle = ctx.purpose === "header-filter" || ctx.purpose === "group-header";
        const showText = this.props?.showText ?? isTitle;
        const isMark = ctx.value != null && !isTitle && !this.hasCheckbox(ctx);

        const hint = (this.props?.showHint ?? (!showText && (isMark || this.props?.trueText || this.props?.falseText || this.props?.nullText))) ? text : void 0;
        let iconClass = ctx.value == null ? this.props.nullIcon : (ctx.value ? this.props.trueIcon : this.props.falseIcon);
        if (iconClass != null)
            iconClass = iconClassName(iconClass);

        const icon = iconClass == "" ? "" : iconClass ? <i class={[iconClass, "slick-edit-preclick"]} title={hint} /> :
            (ctx.value == null || isTitle ? null : isMark ? this.checkMark(ctx.value, text, showText, hint) :
                <span class={["check-box no-float readonly slick-edit-preclick", ctx.value && 'checked']} title={hint} />);

        if (!showText)
            return icon ?? "";

        if (icon == null && hint == null)
            return text;

        if (!icon)
            return <span title={hint}>{text}</span>;

        return <span title={hint}>{icon} {text}</span>;

    }

    private hasCheckbox(ctx: FormatterContext): boolean {
        return this.props.showCheckbox ?? !!ctx.grid?.isCellEditable?.(ctx.row, ctx.cell);
    }

    private checkMark(value: any, text: string, showText: boolean, hint: string): HTMLElement {
        if (showText)
            return value ? <i class={["check-mark checked", faIcon("check")]} aria-hidden="true" /> as HTMLElement : null;

        // the empty one has its name too, for the screen readers
        return <span class={["check-mark", value && "checked", value && faIcon("check")]} role="img" aria-label={text} title={hint} /> as HTMLElement;
    }
}
