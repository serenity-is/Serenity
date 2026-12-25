import { classTypeInfo, Criteria, Culture, FilterPanelTexts, nsSerenity, registerType, tryGetText, type PropertyItem } from "../../base";
import { FilterLine } from "./filterline";

/**
 * Stores filter lines for a grid and builds criteria and display text from them.
 */
export class FilterStore {
    static [Symbol.typeInfo] = classTypeInfo(nsSerenity); static { registerType(this); }

    /**
     * Creates a filter store.
     * @param fields - The filterable fields.
     */
    constructor(fields: PropertyItem[]) {

        this.items = [];

        if (fields == null)
            throw new Error("FilterStore: 'fields' argument is null!");

        this.fields = fields.slice();

        this.get_fields().sort(function (x, y) {
            let titleX = tryGetText(x.title);
            if (titleX == null) {
                titleX = x.title;
                if (titleX == null)
                    titleX = x.name;
            }

            let titleY = tryGetText(y.title);
            if (titleY == null) {
                titleY = y.title;
                if (titleY == null)
                    titleY = y.name;
            }

            return Culture.stringCompare(titleX, titleY);
        });

        this.fieldByName = {};

        for (const field of fields) {
            this.get_fieldByName()[field.name] = field;
        }
    }

    /**
     * Builds a criteria expression from a list of filter lines.
     * @param items - The filter lines.
     * @returns The criteria expression.
     */
    static getCriteriaFor(items: FilterLine[]): any[] {

        if (items == null)
            return [''];

        let criteria = [''];
        // the lines between parentheses, or null outside of them
        let block: any[] = null;
        let isBlockOr = false;

        const join = (left: any[], right: any[], isOr: boolean) => isOr ? Criteria.or(left, right) : Criteria.and(left, right);
        const closeBlock = () => {
            if (block)
                criteria = join(criteria, Criteria.paren(block), isBlockOr);
            block = null;
        };

        // the and/or of a line joins it to what is before it, so the one of the first line is not used
        for (const line of items) {
            if (line.leftParen || line.rightParen)
                closeBlock();

            if (line.leftParen) {
                block = line.criteria;
                isBlockOr = line.isOr;
            }
            else if (block)
                block = join(block, line.criteria, line.isOr);
            else
                criteria = join(criteria, line.criteria, line.isOr);
        }

        closeBlock();

        // a filter without parentheses is in a single pair of them, as it may be joined with other criteria
        return Criteria.isEmpty(criteria) || items.some(x => x.leftParen) ? criteria : Criteria.paren(criteria);
    }

    /**
     * Builds the display text for a list of filter lines.
     * @param items - The filter lines.
     * @returns The display text.
     */
    static getDisplayTextFor(items: FilterLine[]): string {

        if (items == null)
            return '';

        let inParens = false;
        let displayText = '';

        for (let i = 0; i < items.length; i++) {
            const line = items[i];

            if (inParens && (line.rightParen || line.leftParen)) {
                displayText += ')';
                inParens = false;
            }

            if (displayText.length > 0) {
                displayText += ' ' + FilterPanelTexts[line.isOr ? 'Or' : 'And'] + ' ';
            }

            if (line.leftParen) {
                displayText += '(';
                inParens = true;
            }

            displayText += line.displayText;
        }

        if (inParens) {
            displayText += ')';
        }

        return displayText;
    }

    private changed: ((store: FilterStore) => void)[] = [];
    declare private displayText: string;
    declare private fields: PropertyItem[];
    declare private fieldByName: { [key: string]: PropertyItem }
    declare private items: FilterLine[];

    /**
     * Returns the filterable fields.
     * @returns The fields.
     */
    get_fields(): PropertyItem[] {
        return this.fields;
    }

    /**
     * Returns the fields by name.
     * @returns The field map.
     */
    get_fieldByName(): { [key: string]: PropertyItem } {
        return this.fieldByName;
    }

    /**
     * Returns the filter lines.
     * @returns The filter lines.
     */
    get_items(): FilterLine[] {
        return this.items;
    }

    /**
     * Notifies listeners that the store changed.
     */
    raiseChanged(): void {
        this.displayText = null;
        this.changed?.forEach(h => h(this));
    }

    /**
     * Subscribes a listener to store changes.
     * @param listener - The listener.
     */
    add_changed(listener: (store: FilterStore) => void): void {
        listener && this.changed.push(listener);
    }

    /**
     * Unsubscribes a listener from store changes.
     * @param listener - The listener.
     */
    remove_changed(listener: (store: FilterStore) => void): void {
        this.changed = this.changed?.filter(h => h !== listener);
    }

    /**
     * Returns the active criteria for the current filter lines.
     * @returns The criteria expression.
     */
    get_activeCriteria(): any[] {
        return FilterStore.getCriteriaFor(this.items);
    }

    /**
     * Returns the display text for the current filter lines.
     * @returns The display text.
     */
    get_displayText(): string {
        if (this.displayText == null)
            this.displayText = FilterStore.getDisplayTextFor(this.items);

        return this.displayText;
    }
}