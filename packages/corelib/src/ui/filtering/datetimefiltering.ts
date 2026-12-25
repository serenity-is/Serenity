import { Criteria, Culture, formatDate, formatISODateTimeUTC, nsSerenity, parseISODateTime } from "../../base";
import { DateEditor } from "../editors/dateeditor";
import { DateTimeEditor } from "../editors/datetimeeditor";
import { BaseEditorFiltering } from "./baseeditorfiltering";
import { CriteriaWithText } from "./criteriawithtext";
import { FilterOperator } from "./filteroperator";

/**
 * Filtering handler for date-time fields using a date-time editor.
 */
export class DateTimeFiltering extends BaseEditorFiltering<DateEditor> {
    static override[Symbol.typeInfo] = this.registerClass(nsSerenity);

    /**
     * Creates a date-time filtering handler.
     */
    constructor() {
        super(DateTimeEditor)
    }

    /** The calendar starts with 00:00, which is the whole day, instead of 12:00. */
    override getEditorOptions() {
        return { defaultHour: 0, ...super.getEditorOptions() };
    }

    /**
     * Returns the operators supported by this filtering handler.
     * @returns The operators.
     */
    getOperators(): FilterOperator[] {
        return this.appendNullableOperators(
            this.appendComparisonOperators([]));
    }

    /**
     * Returns the criteria for the current operator, handling day-boundary comparisons.
     * @returns The criteria with display text.
     */
    override getCriteria() {
        const result: CriteriaWithText = {};

        switch (this.get_operator().key) {
            case 'eq':
            case 'ne':
            case 'lt':
            case 'le':
            case 'gt':
            case 'ge': {
                {
                    // a time of 00:00 is for the whole day, and any other one for its minute, or second
                    const date = parseISODateTime(this.getEditorValue());
                    const wholeDay = !date.getHours() && !date.getMinutes() && !date.getSeconds();
                    const next = new Date(date.valueOf());
                    if (wholeDay)
                        next.setDate(next.getDate() + 1);
                    else if (date.getSeconds())
                        next.setSeconds(next.getSeconds() + 1);
                    else
                        next.setMinutes(next.getMinutes() + 1);

                    const text = formatDate(date, wholeDay ? null :
                        date.getSeconds() ? Culture.dateTimeFormat : Culture.dateTimeFormat.replace(':ss', ''));
                    result.displayText = this.displayText(this.get_operator(), [text]);

                    const criteria = Criteria(this.getCriteriaField());
                    const toValue = (d: Date) => this.get_field().editorParams?.useUtc ? formatISODateTimeUTC(d) :
                        formatDate(d, wholeDay ? 'yyyy-MM-dd' : 'yyyy-MM-ddTHH:mm:ss');
                    const dateValue = toValue(date);
                    const nextValue = toValue(next);
                    switch (this.get_operator().key) {
                        case 'eq': {
                            result.criteria = Criteria.and(criteria.ge(dateValue), criteria.lt(nextValue));
                            return result;
                        }
                        case 'ne': {
                            result.criteria = Criteria.paren(Criteria.or(criteria.lt(dateValue), criteria.ge(nextValue)));
                            return result;
                        }
                        case 'lt': {
                            result.criteria = criteria.lt(dateValue);
                            return result;
                        }
                        case 'le': {
                            result.criteria = criteria.lt(nextValue);
                            return result;
                        }
                        case 'gt': {
                            result.criteria = criteria.ge(nextValue);
                            return result;
                        }
                        case 'ge': {
                            result.criteria = criteria.ge(dateValue);
                            return result;
                        }
                    }
                }
                break;
            }
        }

        return super.getCriteria();
    }
}
