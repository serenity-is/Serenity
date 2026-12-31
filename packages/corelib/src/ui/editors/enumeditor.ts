import { Enum, EnumKeyAttribute, Fluent, getCustomAttribute, getTypeFullName, IconClassName, isPromiseLike, localText, nsSerenity, peekTypeInfo, PropertyItem } from "../../base";
import { EnumTypeRegistry } from "../../types/enumtyperegistry";
import { ComboboxItem } from "./combobox";
import { ComboboxCommonOptions, ComboboxEditor } from "./comboboxeditor";
import { EditorProps } from "./editorwidget";

/**
 * Options for the {@link EnumEditor}.
 */
export interface EnumEditorOptions extends ComboboxCommonOptions {
    /** Key of the enum to load items from. */
    enumKey?: string;
    /** The enum type to load items from. */
    enumType?: any;
    /**
     * Whether the enum is a set of flags, like a [Flags] enum on the server side. Along with the multiple option, the value is a
     * number, the members selected OR-ed together, or null for none, and the members combining others, like SourceAdapter of the
     * list request capabilities, are offered too, while none (zero) is not. Without multiple, a single member is selected as usual.
     * When it is not set, it is what the enum is registered with, see the enumFlags option of registerEnum.
     */
    flags?: boolean;
}

/**
 * An editor that renders a select of enum values.
 * @typeParam P - Widget props type.
 */
export class EnumEditor<P extends EnumEditorOptions = EnumEditorOptions> extends ComboboxEditor<P, ComboboxItem> {
    static override[Symbol.typeInfo] = this.registerEditor(nsSerenity);

    /**
     * Creates an enum editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>) {
        super(props);

        this.updateItems();

        // the selection of a set of flags is shown as it is after its value is saved and loaded, see flagsValue
        Fluent.on(this.domNode, "change." + this.uniqueName, () => this.normalizeFlags());
    }

    /** The selection of a set of flags after it was last set or normalized, see normalizeFlags. */
    declare private flagsSelection: string[];

    /** The load of the enum, while a lazy loaded one is loading, see updateItems. */
    declare private loadingItems: PromiseLike<void>;

    /**
     * The value set while the enum is loading, which can't be selected yet as its item is not there, and is selected when the
     * items arrive: `value` for set_value, `values` for set_values. Null when none was set.
     */
    declare private valueWhileLoading: { value?: string, values?: string[], raw?: any };

    /**
     * Whether the enum is a set of flags, by the flags option, or else by the registration of the enum, when it is already
     * loaded.
     * @returns True for a set of flags.
     */
    protected isFlags(): boolean {
        if (this.options.flags != null)
            return !!this.options.flags;

        const enumType = this.options.enumType ?? (this.options.enumKey ? EnumTypeRegistry.tryGet(this.options.enumKey) : null);
        return !!(enumType && !isPromiseLike(enumType) && peekTypeInfo(enumType)?.enumFlags);
    }

    /**
     * Whether several members of a set of flags are selected, whose value is the number they make together.
     * @returns True for a set of flags with the multiple option.
     */
    protected isMultipleFlags(): boolean {
        return this.isMultiple() && this.isFlags();
    }

    /**
     * Maps an enum value to a combobox item.
     * @param value The enum value.
     * @param opt The enum key and type.
     * @returns The combobox item representing the enum value.
     */
    protected mapEnum(value: number | string, opt: { enumKey: string, enumType: any }): ComboboxItem<any> {
        const name = Enum.toString(opt.enumType, value);
        // a member may declare a key of its own, or none, in which case its text is shown as it is
        const textKey = Enum.getTextKey(opt.enumType, value);
        const text = Enum.getText(opt.enumType, value) ?? name;
        return {
            id: String(value),
            text: textKey === "" ? text : localText(textKey ?? "Enums." + opt.enumKey + "." + name, text),
            icon: this.mapIcon(value, opt)
        }
    }

    /**
     * Maps an enum value to an icon class name.
     * @param value The enum value.
     * @param opt The enum key and type.
     * @returns The icon class name representing the enum value, or undefined if none.
     */
    protected mapIcon(value: number | string, opt: { enumKey: string, enumType: any }): IconClassName | undefined {
        return Enum.getIconClass(opt.enumType, value);
    }

    /**
     * Loads the enum values into the editor.
     * @returns Void or a promise that resolves when items are loaded.
     */
    protected override updateItems(): void | PromiseLike<void> {
        this.clearItems();

        const enumType = this.options.enumType || EnumTypeRegistry.getOrLoad(this.options.enumKey);

        const then = (enumType: any) => {
            if (enumType == null)
                return;

            let enumKey = this.options.enumKey;

            if (enumKey == null && enumType != null) {
                enumKey = getCustomAttribute(enumType, EnumKeyAttribute, false)?.value ??
                    getTypeFullName(enumType);
            }

            const flags = this.isMultipleFlags();
            const values = Enum.getValues(enumType);
            for (const value of values) {
                // none of a set of flags is selecting none of its members, while the ones combining others, like
                // SourceAdapter, are offered as shortcuts
                if (flags && !(typeof value === "number" && value > 0))
                    continue;

                const item = this.mapEnum(value, { enumKey, enumType });
                this.addItem(item);
            }
        }

        if (isPromiseLike(enumType)) {
            // a lazy loaded enum, e.g. one with LazyLoadInclude of its [EnumKey]: a value set until its items arrive is kept,
            // and selected then, see set_value
            const loading = enumType.then(type => {
                then(type);
                if (this.loadingItems !== loading)
                    return;

                this.loadingItems = null;
                const pending = this.valueWhileLoading;
                this.valueWhileLoading = null;
                if (pending && "raw" in pending)
                    this.setEditValue({ value: pending.raw }, { name: "value" });
                else if (pending?.values)
                    this.set_values(pending.values);
                else if (pending)
                    this.set_value(pending.value);
            });
            this.loadingItems = loading;
            this.followChangesWhileLoading();
            return loading;
        }
        else
            then(enumType);
    }

    /**
     * What the user changes until the items arrive, e.g. clearing the value, replaces the value that is kept. Without
     * `keepUnlistedValues` the editor shows no value until then, so there is nothing to change, and an event that the code
     * triggers must not clear the value.
     */
    private followChangesWhileLoading() {
        const el = this.domNode;
        const event = "change." + this.uniqueName + "_loading";
        Fluent.off(el, event);
        Fluent.on(el, event, () => {
            if (this.loadingItems && this.valueWhileLoading && this.keepsUnlistedValues() && !el.dataset.comboboxsettingvalue)
                this.valueWhileLoading = this.isMultiple() ? { values: super.get_values()?.slice() ?? [] } : { value: super.get_value() };
        });
    }

    /**
     * Sets the value. While a lazy loaded enum is loading, the value is kept and selected when its items arrive.
     * @param value The value.
     */
    override set_value(value: string) {
        if (this.loadingItems)
            this.valueWhileLoading = { value };
        super.set_value(value);
    }

    /**
     * Gets the value, which is the one set while a lazy loaded enum is loading, see {@link set_value}.
     * @returns The value.
     */
    override get_value(): string {
        if (this.loadingItems && this.valueWhileLoading && !this.valueWhileLoading.values)
            return this.valueWhileLoading.value ?? null;
        return super.get_value();
    }

    protected override get_values(): string[] {
        if (this.loadingItems && this.valueWhileLoading?.values)
            return this.valueWhileLoading.values.slice();
        return super.get_values();
    }

    /**
     * Gets or sets the value of a set of flags with the multiple option, which is the members selected OR-ed together, or null when
     * none is selected. Setting it selects the members that show it:
     * - for a checklist, see the checkList option, every member whose bits are all in the value, so that the check box of a member
     *   combining others, like SourceAdapter, is checked when they are, as each check box tells whether its bits are set;
     * - otherwise, the fewest members that make it, so that there is a choice for each: the ones combining others first, the larger
     *   first, as long as all their bits are in the value and some are not covered yet, and then the single bits left.
     * The selection that the user makes is shown the same way, see normalizeFlags, so that it is shown as it is after the value is
     * saved and loaded.
     */
    get flagsValue(): number | null {
        if (this.loadingItems && this.valueWhileLoading && "raw" in this.valueWhileLoading) {
            const raw = this.valueWhileLoading.raw;
            return raw == null || raw === "" ? null : Number(raw);
        }

        const values = this.get_values() ?? [];
        return values.length ? values.reduce((sum, value) => sum | Number(value), 0) : null;
    }

    set flagsValue(value: number | string | null) {
        if (this.loadingItems && this.isMultiple()) {
            this.setEditValue({ value }, { name: "value" });
            return;
        }

        this.set_values(this.flagsSelectionOf(value == null || value === "" ? 0 : Number(value)));
    }

    /**
     * Returns the members that show a value of a set of flags, see {@link flagsValue}, in the order of the members.
     * @param flags - The value.
     */
    protected flagsSelectionOf(flags: number): string[] {
        const members = Object.keys(this.itemById ?? {}).map(Number)
            .filter(member => member > 0 && (member & flags) === member);

        const selected = new Set<string>();
        if (this.useCheckList()) {
            members.forEach(member => selected.add(String(member)));
        }
        else {
            let covered = 0;
            for (const member of members.sort((a, b) => bitCount(b) - bitCount(a) || b - a)) {
                if ((member & ~covered) !== 0) {
                    selected.add(String(member));
                    covered |= member;
                }
            }
        }

        // in the order of the members, not the one they were picked in
        const result = Object.keys(this.itemById ?? {}).filter(id => selected.has(id));

        // the bits that no member has any more, each as a value that is not in the list
        if (this.keepsUnlistedValues() && flags > 0) {
            const covered = members.reduce((sum, member) => sum | member, 0);
            for (let i = 0; i < 31; i++)
                if (flags & ~covered & (1 << i))
                    result.push(String(1 << i));
        }

        return result;
    }

    protected override set_values(value: string[]) {
        if (this.loadingItems)
            this.valueWhileLoading = { values: value?.slice() ?? [] };
        super.set_values(value);
        this.flagsSelection = this.get_values()?.slice() ?? [];
    }

    /**
     * Shows the selection of a set of flags with the multiple option as it is after its value is saved and loaded, see
     * {@link flagsValue}, after the user changes it: the value is the one before, with the bits of the members that were
     * selected, and without the ones of the members that were unselected, so that unselecting a member combining others, e.g.
     * one whose check box is checked as its bits are set, removes its bits, instead of leaving them to the others.
     */
    protected normalizeFlags() {
        if (!this.isMultipleFlags())
            return;

        const current = this.get_values() ?? [];
        const before = this.flagsSelection;

        let flags = 0;
        if (before) {
            flags = before.reduce((sum, id) => sum | Number(id), 0);
            current.filter(id => !before.includes(id)).forEach(id => flags |= Number(id));
            before.filter(id => !current.includes(id)).forEach(id => flags &= ~Number(id));
        }
        else
            flags = current.reduce((sum, id) => sum | Number(id), 0);

        const normalized = this.flagsSelectionOf(flags);
        if (normalized.join(",") !== current.join(","))
            this.set_values(normalized);
        else
            this.flagsSelection = current.slice();
    }

    /**
     * Sets the edit value from a source object, which is a number for several members of a set of flags.
     * @param source - The source object.
     * @param property - The property item.
     */
    override setEditValue(source: any, property: PropertyItem) {
        if (this.loadingItems && this.isMultiple()) {
            // whether it is a set of flags may not be known yet, and its members are not
            const raw = source[property.name];
            super.setEditValue(source, property);
            this.valueWhileLoading = Object.assign(this.valueWhileLoading ?? {}, { raw });
            return;
        }

        if (this.isMultipleFlags())
            this.flagsValue = source[property.name];
        else
            super.setEditValue(source, property);
    }

    /**
     * Gets the edit value into a target object, which is a number for several members of a set of flags.
     * @param property - The property item.
     * @param target - The target object.
     */
    override getEditValue(property: PropertyItem, target: any) {
        if (this.loadingItems && this.valueWhileLoading && "raw" in this.valueWhileLoading)
            target[property.name] = this.valueWhileLoading.raw;
        else if (this.isMultipleFlags())
            target[property.name] = this.flagsValue;
        else
            super.getEditValue(property, target);
    }

    /**
     * Whether the editor allows clearing the selection.
     * @returns True when clear is allowed.
     */
    protected override allowClear() {
        return (this.options.allowClear ?? true);
    }
}

/** The number of bits a member of a set of flags has, which is more than one for one combining others. */
function bitCount(value: number): number {
    let count = 0;
    for (; value; value &= value - 1)
        count++;
    return count;
}
