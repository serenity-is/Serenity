import { iconClassName, type AnyIconClass, type UtilityColor } from "../../base";

/**
 * An item of a {@link Segmented} control.
 */
export interface SegmentedItem {
    /** The value of the item. */
    value: string;
    /** The text of the item. An item without a text should have a {@link hint}, which screen readers read then. */
    text?: any;
    /** An icon before the text. */
    icon?: AnyIconClass;
    /** A number, or a short text, shown in a badge after the text, e.g. how many records the item filters to. */
    count?: number | string;
    /** The color of the badge of the {@link count}, e.g. `danger` or `success`, which is a neutral one by default. */
    countColor?: UtilityColor;
    /** The tooltip of the item. */
    hint?: string;
    /** Whether the item can't be chosen. */
    disabled?: boolean;
}

/**
 * The props of the {@link Segmented} control.
 */
export interface SegmentedProps {
    /** The name of the radio buttons, which also gives their IDs, e.g. "view" gives "view_list". */
    name: string;
    /** The items, which should be a few with short texts, as they are side by side. */
    items: SegmentedItem[];
    /** The value of the item that is on. */
    value?: string;
    /** Called with the value of the item that is chosen. */
    onChange?: (value: string, e: Event) => void;
    /** What it switches, for screen readers. */
    label?: string;
    /** `sm` for a small one, `lg` for a large one. */
    size?: "sm" | "lg";
    /** More classes for the group. */
    class?: string;
}

/** The classes of the badge of the count of an item. */
function segmentedCountClass(color?: UtilityColor): string {
    return "badge rounded-pill s-segmented-count" + (color ? " text-bg-" + color : "");
}

/**
 * Shows the count of an item of a {@link Segmented} control that is created already, adding or removing its badge.
 * @param label - The label of the item, see {@link SegmentedOption}.
 * @param count - The count, null for none.
 * @param color - The color of the badge.
 */
export function setSegmentedCount(label: HTMLElement, count: number | string, color?: UtilityColor): void {
    let badge = label.querySelector<HTMLElement>(":scope > .s-segmented-count");
    if (count == null || count === "") {
        badge?.remove();
        return;
    }
    if (!badge)
        label.append(badge = <span /> as HTMLElement);
    badge.className = segmentedCountClass(color);
    badge.textContent = "" + count;
}

/**
 * Creates one item of a {@link Segmented} control: a radio button that is not seen, and its label, which looks like a
 * button. It is for the ones that build the group themselves, like the RadioButtonEditor.
 * @param name - The name of the radio buttons of the group.
 * @param item - The item.
 * @param checked - Whether it is the one that is on.
 * @param onChange - Called when it is chosen.
 * @returns The radio button and its label.
 */
export function SegmentedOption(name: string, item: SegmentedItem, checked?: boolean,
    onChange?: (value: string, e: Event) => void): [HTMLInputElement, HTMLLabelElement] {
    const id = name + "_" + item.value;
    const input = <input type="radio" class="btn-check" name={name} id={id} value={item.value}
        checked={!!checked} disabled={!!item.disabled} autocomplete="off"
        onChange={e => onChange?.(item.value, e)} /> as HTMLInputElement;
    const label = <label class="btn btn-outline-secondary" for={id} title={item.hint || null}>
        {item.icon ? <i class={iconClassName(item.icon)} aria-hidden="true" /> : null}{item.text}
    </label> as HTMLLabelElement;
    if (item.text == null && item.hint)
        input.setAttribute("aria-label", item.hint);
    setSegmentedCount(label, item.count, item.countColor);
    return [input, label];
}

/**
 * A segmented control: a row of joined buttons one of which is on, e.g. the switch of the views of a page, or the
 * filter of a list by a status, with the number of the records of each. They are radio buttons, so the arrow keys
 * move between them. A toolbar has it as a button of the `segmented` type, and a form as a RadioButtonEditor with
 * its `segmented` option.
 */
export function Segmented(props: SegmentedProps): HTMLElement {
    return <div class={["btn-group s-segmented", props.size && "btn-group-" + props.size, props.class]}
        role="radiogroup" aria-label={props.label || null}>
        {props.items.map(x => SegmentedOption(props.name, x, x.value === props.value, props.onChange))}
    </div> as HTMLElement;
}
