import { Enum, EnumKeyAttribute, getCustomAttribute, getTypeFullName, isPromiseLike, localText, nsSerenity } from "../../base";
import { getLookup } from "../../compat";
import { IReadOnly, IStringValue } from "../../interfaces";
import { EnumTypeRegistry } from "../../types/enumtyperegistry";
import { SegmentedOption } from "../widgets/segmented";
import { EditorProps, EditorWidget } from "./editorwidget";

/**
 * Options for the {@link RadioButtonEditor}.
 */
export interface RadioButtonEditorOptions {
    /** Key of the enum to load radio options from. */
    enumKey?: string;
    /** The enum type to load radio options from. */
    enumType?: any;
    /** Key of the lookup to load radio options from. */
    lookupKey?: string;
    /**
     * Shows the options as a segmented control, a row of joined buttons one of which is on, instead of radio buttons
     * with their texts. It is for a few options with short texts, as they are side by side. The value is the same.
     */
    segmented?: boolean;
}

/**
 * An editor that renders a set of radio buttons for enum or lookup values.
 * @typeParam P - Widget props type.
 */
export class RadioButtonEditor<P extends RadioButtonEditorOptions = RadioButtonEditorOptions> extends EditorWidget<P> implements IReadOnly {
    static override[Symbol.typeInfo] = this.registerEditor(nsSerenity, [IStringValue, IReadOnly]);

    declare private _pendingValue: string;

    /**
     * Creates a radio button editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>) {
        super(props);

        if (this.options.segmented) {
            this.domNode.classList.add("btn-group", "s-segmented");
            this.domNode.setAttribute("role", "radiogroup");
        }

        if (!this.options.enumKey &&
            this.options.enumType == null &&
            !this.options.lookupKey) {
            return;
        }

        if (this.options.lookupKey) {
            const lookup = getLookup(this.options.lookupKey);
            for (const item of lookup.items) {
                const textValue = (item as any)[lookup.textField];
                const text = (textValue == null ? '' : textValue.toString());
                const idValue = (item as any)[lookup.idField];
                const id = (idValue == null ? '' : idValue.toString());
                this.addRadio(id, text);
            }
        }
        else {
            const enumType = this.options.enumType || EnumTypeRegistry.getOrLoad(this.options.enumKey);
            const then = (enumType: any) => {
                let enumKey = this.options.enumKey;
                if (enumKey == null && enumType != null) {
                    enumKey = getCustomAttribute(enumType, EnumKeyAttribute, false)?.value ??
                        getTypeFullName(enumType);
                }

                const values = this.getEnumValues(enumType);
                for (const x of values) {
                    const name = Enum.toString(enumType, x);
                    this.addRadio(x.toString(), localText("Enums." + enumKey + "." + name, name));
                }

                // radios are ready now; apply any value that was set while the enum was still loading
                if (this._pendingValue != null)
                    this.set_value(this._pendingValue);

                this._pendingValue = void 0;
            }
            if (isPromiseLike(enumType))
                enumType.then(then);
            else
                then(enumType);
        }
    }

    /**
     * Returns the enum values for the given enum type.
     * @param enumType - The enum type.
     * @returns The enum values.
     */
    protected getEnumValues(enumType: any): any[] {
        // string enums of a StringEnum have string members, which Enum.getValues returns as they are
        return Enum.getValues(enumType);
    }

    /**
     * Adds a radio button for the given value and text.
     * @param value - The radio value.
     * @param text - The display text.
     */
    protected addRadio(value: string, text: string): void {
        if (this.options.segmented) {
            this.domNode.append(...SegmentedOption(this.uniqueName, { value, text }));
            return;
        }
        this.domNode.appendChild(<label><input type="radio" name={this.uniqueName} id={this.uniqueName + '_' + value} value={value} />{text}</label>);
    }

    /**
     * Returns the currently selected radio value.
     * @returns The selected value.
     */
    get_value(): string {
        if (this.domNode.querySelector('input'))
            return this.element.findFirst('input:checked').val();

        // radios are not ready yet (async enum load); return the preserved value
        return this._pendingValue;
    }

    /**
     * Returns the currently selected radio value.
     * @returns The selected value.
     */
    get value(): string {
        return this.get_value();
    }

    /**
     * Sets the selected radio value.
     * @param value - The value to select.
     */
    set_value(value: string): void {
        this._pendingValue = value;

        if (!this.domNode.querySelector('input'))
            return; // not loaded yet; the preserved value is applied once radios are ready

        if (value === this.get_value())
            return;

        const inputs = this.element.findAll<HTMLInputElement>('input');
        let checks = inputs.filter(x => x.checked);
        if (checks.length > 0) {
            (checks[0] as HTMLInputElement).checked = false;
        }
        if (value) {
            checks = inputs.filter(x => (x as HTMLInputElement).value === value);
            if (checks.length > 0) {
                (checks[0] as HTMLInputElement).checked = true;
            }
        }
    }

    /** Sets the selected radio value. */
    set value(v: string) {
        this.set_value(v);
    }

    /**
     * Returns whether the editor is read-only.
     * @returns True when read-only.
     */
    get_readOnly(): boolean {
        return this.domNode.getAttribute("disabled") != null;
    }

    /**
     * Sets whether the editor is read-only.
     * @param value - True to enable read-only mode.
     */
    set_readOnly(value: boolean): void {
        if (this.get_readOnly() !== !!value) {
            this.element.attr("disabled", value ? 'disabled' : null)
                .findEach('input[type=radio]', x => x.attr('disabled', value ? 'disabled' : null));
        }
    }

}