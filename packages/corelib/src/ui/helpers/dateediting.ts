import { addDisposingListener } from "@serenity-is/domwise";
import { Culture, Fluent, formatDate, getjQuery, parseDate } from "../../base";

export function dateInputChangeHandler(e: Event) {
    if (Culture.dateOrder !== 'dmy' && Culture.dateOrder !== 'mdy')
        return;

    const input = e.target as HTMLInputElement;
    if (input?.getAttribute("type") === "date")
        return;

    let val = input.value ?? '';
    if (val.length >= 6 && val.length <= 8 && /^[0-9]*$/.test(val)) {
        input.value = val.substring(0, 2) + Culture.dateSeparator + val.substring(2, 4) + Culture.dateSeparator + val.substring(4);
    }

    val = input.value ?? '';
    if (val.length >= 5) {
        const d = parseDate(val);
        if (d && !isNaN(d.valueOf()))
            input.value = formatDate(d, null) ?? '';
    }
}

function isDigit(c: string): boolean {
    return c >= '0' && c <= '9';
}

export function dateInputKeyupHandler(e: KeyboardEvent) {

    const input = e.target as HTMLInputElement;
    if (input?.getAttribute("type") == "date") {
        // for browser date editors, format might not match culture setting
        return;
    }

    if (input.getAttribute('readonly') != null || input.getAttribute("disabled") != null)
        return;

    let val: string = input.value ?? '';
    if (!!(val.length === 0 || input.selectionEnd !== val.length))
        return;

    if (val.indexOf(Culture.dateSeparator + Culture.dateSeparator) >= 0) {
        // remove double separator
        input.value = val.split(Culture.dateSeparator + Culture.dateSeparator).join(Culture.dateSeparator);
        return;
    }

    if (e.key === 'slash' || e.key === 'NumpadDivide' || e.key === '/') {

        if (val[val.length - 1] !== Culture.dateSeparator)
            return;

        switch (val.length) {
            case 2: {
                if (isDigit(val[0])) {
                    // 4/ -> 04/
                    val = '0' + val;
                    break;
                }
                else {
                    return;
                }
            }

            case 4: {
                if (isDigit(val[0]) &&
                    isDigit(val[2]) &&
                    val[1] == Culture.dateSeparator) {
                    // 4/5/ -> 04/05/
                    val = '0' + val[0] + Culture.dateSeparator + '0' +
                        val[2] + Culture.dateSeparator;
                    break;
                }
                else {
                    return;
                }
            }

            case 5: {
                if (isDigit(val[0]) &&
                    isDigit(val[2]) &&
                    isDigit(val[3]) &&
                    val[1] === Culture.dateSeparator) {
                    // 4/12/ -> 04/12/
                    val = '0' + val;
                    break;
                }
                else if (isDigit(val[0]) &&
                    isDigit(val[1]) &&
                    isDigit(val[3]) &&
                    // 12/4/ -> 12/04/
                    val[2] === Culture.dateSeparator) {
                    val = val[0] + val[1] +
                        Culture.dateSeparator + '0' + val[3] + Culture.dateSeparator;
                    break;
                }
                else {
                    break;
                }
            }
            default: {
                return;
            }
        }
        input.value = val ?? '';
    }

    if (Culture.dateOrder !== 'dmy')
        return;

    if (!(val.length < 6 && (e.key >= '0' && e.key <= '9' || e.key >= 'Numpad0' && e.key <= 'Numpad9') &&
        isDigit(val[val.length - 1])))
        return;

    switch (val.length) {
        case 1:
            if (val.charCodeAt(0) <= 51)
                return;
            val = '0' + val;
            break;

        case 2:
            if (!isDigit(val[0]))
                return;
            break;

        case 3:
            if (!isDigit(val[0]) ||
                val[1] !== Culture.dateSeparator ||
                val.charCodeAt(2) <= 49) {
                return;
            }
            val = '0' + val[0] + Culture.dateSeparator + '0' + val[2];
            break;

        case 4:
            if (val[1] == Culture.dateSeparator) {
                if (!isDigit(val[0]) ||
                    !isDigit(val[2])) {
                    return;
                }

                val = '0' + val;
                break;
            }
            else if (val[2] == Culture.dateSeparator) {
                if (!isDigit(val[0]) ||
                    !isDigit(val[1]) ||
                    val.charCodeAt(3) <= 49) {
                    return;
                }

                val = val[0] + val[1] + Culture.dateSeparator +
                    '0' + val[3];
                break;
            }
            else
                return;
        case 5:
            if (val[2] !== Culture.dateSeparator ||
                !isDigit(val[0]) ||
                !isDigit(val[1]) ||
                !isDigit(val[3])) {
                return;
            }
            break;
        default:
            return;
    }

    input.value = val + Culture.dateSeparator;
}

/**
 * Parses a date that the user typed, which can have a time, e.g. 050624, 05/06/24, 5/6 for this year, or 5/6/24 9:30.
 * @returns The date, null for an empty text, or an invalid date.
 */
export function parseTypedDate(text: string): Date {
    text = text?.trim();
    if (!text)
        return null;
    // the date, and the time after it; not in one expression, as that is slow for many spaces
    let datePart = /^[^\sT]+/.exec(text)?.[0] ?? text;
    const timePart = text.substring(datePart.length).replace(/^[\sT]+/, '');
    const s = Culture.dateSeparator;
    if (Culture.dateOrder !== 'ymd' && /^\d{6}(\d{2})?$/.test(datePart))
        datePart = datePart.substring(0, 2) + s + datePart.substring(2, 4) + s + datePart.substring(4);
    else if (/^\d{1,2}[/.\-\\]\d{1,2}$/.test(datePart)) {
        const sep = datePart.replace(/\d/g, '');
        const year = new Date().getFullYear();
        datePart = Culture.dateOrder === 'ymd' ? year + sep + datePart : datePart + sep + year;
    }
    // a date like "May 02 2023" has spaces
    const date = parseDate(datePart);
    if (!timePart || !date || isNaN(date.valueOf()))
        return timePart ? parseDate(text) : date;
    const time = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:\.\d+)?)?$/.exec(timePart);
    if (!time || +time[1] > 23 || +time[2] > 59 || +(time[3] ?? 0) > 59)
        return parseDate(text);
    date.setHours(+time[1], +time[2], +(time[3] ?? 0), 0);
    return date;
}

/**
 * Makes flatpickr use the dates in its input as we read them. It would read the typed ones itself, which only knows years with
 * four digits, and it doesn't see the ones that are set by code.
 */
export class FlatpickrInput {
    private reported: string;
    private readonly picker: any;
    private readonly setPickerDate: (date: any, triggerChange?: boolean, format?: string) => void;

    /**
     * @param input - The input.
     * @param format - Formats a date for the input.
     */
    constructor(private readonly input: HTMLInputElement, private readonly format: (date: Date) => string) {
        const picker = this.picker = (input as any)._flatpickr;
        this.noteValue();
        // before the other handlers, so that they see the date as it will be
        input.addEventListener("change", this.onChange, true);

        const setDate = picker?.setDate;
        const open = picker?.open;
        this.setPickerDate = setDate;
        if (typeof setDate !== "function")
            return;
        picker.setDate = (date: any, triggerChange?: boolean, format?: string) => {
            // it calls this for the text in the input, when it is left, or for Enter
            if (typeof date === "string" && date === input.value)
                this.settle(triggerChange);
            else
                setDate.call(picker, date, triggerChange, format);
        };
        picker.open = (...args: any[]) => {
            this.settle(false);
            return open.apply(picker, args);
        };
    }

    /** Remembers the date in the input as the one whose change event is already raised, or that doesn't need one. */
    noteValue(): void {
        this.reported = this.getKey();
        this.picker?.isOpen && this.settle(false);
    }

    destroy(): void {
        this.input.removeEventListener("change", this.onChange, true);
    }

    /** Two texts with the same date have the same key. */
    private getKey(): string {
        const text = this.input.value?.trim() ?? '';
        const date = parseTypedDate(text);
        return date && !isNaN(date.valueOf()) ? date.valueOf().toString() : text;
    }

    private readonly onChange = (e: Event) => {
        const date = parseTypedDate(this.input.value);
        if (date && !isNaN(date.valueOf()))
            this.input.value = this.format(date);
        const key = this.getKey();
        // the one of the browser, after we raised it for Enter
        if (e.isTrusted && key === this.reported)
            e.stopImmediatePropagation();
        this.reported = key;
    }

    /** Selects the date of the input in the calendar. A text that is not a date stays, for the validation to show it. */
    private settle(triggerChange: boolean): void {
        const { input, picker } = this;
        const date = parseTypedDate(input.value);
        const valid = date && !isNaN(date.valueOf());
        const text = valid ? this.format(date) : input.value;
        input.value = text;
        if (valid)
            this.setPickerDate.call(picker, date, false);
        else
            picker.clear?.(false);
        input.value = text;
        if (triggerChange && this.getKey() !== this.reported)
            Fluent.trigger(input, "change");
    }
}

export function flatPickrTrigger(input: HTMLInputElement): HTMLElement {
    const button = document.createElement("button");
    button.type = "button";
    button.classList.add("ui-datepicker-trigger");
    const listener = () => {
        if (!input.classList.contains('readonly') && input.getAttribute('readonly') == null) {
            (input as any)._flatpickr?.open?.();
            (input as any)._flatpickr?.calendarContainer?.focus?.();
        }
    };
    button.addEventListener("click", listener);
    const removeListener = () => button.removeEventListener("click", listener);
    addDisposingListener(button, removeListener);
    addDisposingListener(input, removeListener);
    return button;
}

export function jQueryDatepickerZIndexWorkaround(input: HTMLInputElement) {
    const $ = getjQuery();
    if (!$)
        return;
    const dialog = input?.closest('.ui-dialog');
    if (!dialog)
        return;
    const dialogIndex = parseInt(getComputedStyle(dialog).zIndex, 10);
    if (isNaN(dialogIndex))
        return;
    setTimeout(() => {
        const widget = $(input).datepicker('widget');
        if (!widget || !widget.length)
            return;
        const zIndex = parseInt(widget.css('z-index'));
        if (!isNaN(zIndex) && zIndex <= dialogIndex)
            widget.css('z-index', dialogIndex + 1);
    }, 0);
}

export function jQueryDatepickerInitialization(): boolean {
    const $ = getjQuery();
    if (!$?.datepicker?.regional?.en)
        return false;

    const order = Culture.dateOrder;
    const s = Culture.dateSeparator;
    let culture = typeof document === "undefined" ? 'en' : (document.documentElement.lang || 'en').toLowerCase();
    if (!$.datepicker.regional[culture]) {
        culture = culture.split('-')[0];
        if (!$.datepicker.regional[culture]) {
            culture = 'en';
        }
    }
    $.datepicker.setDefaults($.datepicker.regional['en']);
    $.datepicker.setDefaults($.datepicker.regional[culture]);
    $.datepicker.setDefaults({
        dateFormat: (order == 'mdy' ? 'mm' + s + 'dd' + s + 'yy' :
            (order == 'ymd' ? 'yy' + s + 'mm' + s + 'dd' :
                'dd' + s + 'mm' + s + 'yy')),
        firstDay: Culture.firstDayOfWeek ?? 0,
        buttonText: "",
        buttonImage: null,
        buttonImageOnly: false,
        showOn: 'both',
        showButtonPanel: true,
        changeMonth: true,
        changeYear: true
    });

    return true;
}