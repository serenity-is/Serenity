import { Culture, FormValidationTexts, addValidationRule, formatNumber, nsSerenity, parseDecimal, stringFormat } from "../../base";
import { IDoubleValue } from "../../interfaces";
import { AutoNumeric, AutoNumericOptions } from "./autonumeric";
import { EditorProps, EditorWidget } from "./editorwidget";

/**
 * Returns the negative form of an AutoNumeric min/max value, preserving the
 * string format (e.g. leading zeros and decimal places) instead of coercing
 * through Math.abs, which would turn "0000.00" into 0 and lose the format.
 */
function toNegativeValue(value: string | number): string {
    if (typeof value === 'string')
        return value.startsWith('-') ? value : '-' + value;
    return '-' + Math.abs(value);
}

/**
 * Options for the {@link DecimalEditor}.
 */
export interface DecimalEditorOptions {
    /** Minimum allowed value as a string. */
    minValue?: string;
    /** Maximum allowed value as a string. */
    maxValue?: string;
    /** Number of decimal places. */
    decimals?: any;
    /** Whether to pad decimals with zeros. */
    padDecimals?: any;
    /** Whether negative values are allowed. */
    allowNegatives?: boolean;
}

/**
 * An editor that renders a decimal input with AutoNumeric formatting.
 * @typeParam P - Widget props type.
 */
export class DecimalEditor<P extends DecimalEditorOptions = DecimalEditorOptions> extends EditorWidget<P> implements IDoubleValue {
    static override[Symbol.typeInfo] = this.registerEditor(nsSerenity, [IDoubleValue]);

    /** Creates the default text input element.
     * @returns The text input element. */
    static override createDefaultElement() { return <input type="text" /> as HTMLInputElement; }
    /** The text input element that backs the editor. */
    declare readonly domNode: HTMLInputElement;

    /**
     * Creates a decimal editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>) {
        super(props);

        this.domNode.classList.add('decimalQ');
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
            vMin: this.options.minValue ?? (this.options.allowNegatives ? (this.options.maxValue != null ? toNegativeValue(this.options.maxValue) : '-999999999999.99') : '0.00'),
            vMax: this.options.maxValue ?? '999999999999.99'
        });

        if (this.options.decimals != null) {
            numericOptions.mDec = this.options.decimals;
        }

        if (this.options.padDecimals != null) {
            numericOptions.aPad = this.options.padDecimals;
        }

        for (const key of Object.keys(this.options)) {
            if (AutoNumeric.allowedSettingKeys.has(key)) {
                (numericOptions as any)[key] = (this.options as any)[key];
            }
        }

        // whole numbers as limits, e.g. 0 and 100, don't tell that the value is one, too
        if (numericOptions.mDec == null && !/\./.test(`${numericOptions.vMin} ${numericOptions.vMax}`))
            numericOptions.mDec = 2;

        return numericOptions;
    }

    /**
     * Returns the current decimal value.
     * @returns The value, or null when empty.
     */
    get_value(): number {
        let val;
        if (AutoNumeric.hasInstance(this.domNode)) {
            val = AutoNumeric.getValue(this.domNode);

            if (!!(val == null || val === ''))
                return null;

            return parseFloat(val);
        }

        val = this.domNode.value;
        return parseDecimal(val);
    }

    /**
     * Returns the current decimal value.
     * @returns The value, or null when empty.
     */
    get value(): number {
        return this.get_value();
    }

    /**
     * Sets the decimal value.
     * @param value - The value to set.
     */
    set_value(value: number) {
        if (value == null || (value as any) === '' || Number.isNaN(value)) {
            AutoNumeric.clear(this.domNode);
        }
        else if (AutoNumeric.hasInstance(this.domNode)) {
            AutoNumeric.setValue(this.domNode, value);
        }
        else
            this.domNode.value = formatNumber(value);
    }

    /** Sets the decimal value.
     * @param v - The decimal value to set. */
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

    /**
     * Returns the default AutoNumeric options for decimal editors.
     * @returns AutoNumeric options.
     */
    static defaultAutoNumericOptions(): AutoNumericOptions {
        const other = Culture.decimalSeparator === '.' ? ',' : '.';
        return {
            aDec: Culture.decimalSeparator,
            altDec: other,
            aSep: Culture.groupSeparator && Culture.groupSeparator !== Culture.decimalSeparator ? Culture.groupSeparator : other,
            aPad: true
        };
    }
}