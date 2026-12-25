import { FormValidationTexts, addValidationRule, formatNumber, nsSerenity, parseInteger, stringFormat } from "../../base";
import { IDoubleValue } from "../../interfaces";
import { AutoNumeric, type AutoNumericOptions } from "./autonumeric";
import { DecimalEditor } from "./decimaleditor";
import { EditorProps, EditorWidget } from "./editorwidget";

/**
 * Options for the {@link IntegerEditor}.
 */
export interface IntegerEditorOptions {
    /** Minimum allowed value. */
    minValue?: number;
    /** Maximum allowed value. */
    maxValue?: number;
    /** Whether negative values are allowed. */
    allowNegatives?: boolean;
}

/**
 * An editor that renders an integer input with AutoNumeric formatting.
 * @typeParam P - Widget props type.
 */
export class IntegerEditor<P extends IntegerEditorOptions = IntegerEditorOptions> extends EditorWidget<P> implements IDoubleValue {
    static override[Symbol.typeInfo] = this.registerEditor(nsSerenity, [IDoubleValue]);

    /** Creates the default text input element.
     * @returns The text input element. */
    static override createDefaultElement() { return <input type="text" /> as HTMLInputElement; }
    /** The text input element that backs the editor. */
    declare readonly domNode: HTMLInputElement;

    /**
     * Creates an integer editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>) {
        super(props);

        this.domNode.classList.add('integerQ');
        this.initAutoNumeric();
        this.addRangeRule();
    }

    /**
     * Adds a validation rule for the minimum and maximum, which shows a message and keeps the number in the input.
     */
    protected addRangeRule() {
        addValidationRule(this.domNode, () => {
            if (AutoNumeric.isInRange(this.domNode))
                return null;
            const { vMin, vMax, mDec } = AutoNumeric.getSettings(this.domNode);
            const fmt = mDec > 0 ? '#,##0.' + '#'.repeat(mDec) : '#,##0';
            return stringFormat(FormValidationTexts.Range, formatNumber(vMin, fmt), formatNumber(vMax, fmt));
        }, "NumberRange");
    }

    /**
     * Cleans up the AutoNumeric instance.
     */
    override destroy() {
        AutoNumeric.destroy(this.domNode);
        super.destroy();
    }

    /**
     * Initializes the AutoNumeric instance.
     */
    protected initAutoNumeric() {
        AutoNumeric.init(this.domNode, this.getAutoNumericOptions());
    }

    /**
     * Returns the AutoNumeric options for this editor.
     * @returns AutoNumeric options.
     */
    protected getAutoNumericOptions(): AutoNumericOptions {
        const numericOptions: AutoNumericOptions = Object.assign({}, DecimalEditor.defaultAutoNumericOptions(), {
            vMin: this.options.minValue ?? (this.options.allowNegatives ? (this.options.maxValue != null ? ("-" + Math.abs(this.options.maxValue)) : '-2147483647') : '0'),
            vMax: this.options.maxValue ?? 2147483647,
            aSep: null
        });

        for (const key of Object.keys(this.options)) {
            if (AutoNumeric.allowedSettingKeys.has(key)) {
                (numericOptions as any)[key] = (this.options as any)[key];
            }
        }

        return numericOptions;
    }

    /**
     * Returns the current integer value.
     * @returns The value, or null when empty.
     */
    get_value(): number {
        let val: string;
        if (AutoNumeric.hasInstance(this.domNode)) {
            val = AutoNumeric.getValue(this.domNode);
            if (!val?.trim())
                return null;
            else
                return parseInt(val, 10);
        }
        else {
            val = this.domNode.value?.trim();
            if (!val)
                return null;
            return parseInteger(val)
        }
    }

    /**
     * Returns the current integer value.
     * @returns The value, or null when empty.
     */
    get value(): number {
        return this.get_value();
    }

    /**
     * Sets the integer value.
     * @param value - The value to set.
     */
    set_value(value: number) {
        if (value == null || (value as any) === '' || Number.isNaN(value))
            AutoNumeric.clear(this.domNode);
        else if (AutoNumeric.hasInstance(this.domNode))
            AutoNumeric.setValue(this.domNode, value);
        else
            this.domNode.value = formatNumber(value);
    }

    /** Sets the integer value.
     * @param v - The integer value to set. */
    set value(v: number) {
        this.set_value(v);
    }

    /**
     * Whether the current value is valid.
     * @returns True when valid.
     */
    get_isValid(): boolean {
        return !isNaN(this.get_value());
    }
}