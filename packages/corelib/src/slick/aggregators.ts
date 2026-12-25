import { IGroupTotals } from "@serenity-is/sleekgrid";
import { localText, SummaryType } from "../base";

/** Contract for group/total aggregators (avg/min/max/sum etc.). */
export interface IAggregator {
    /** Initializes state before a new group is processed. */
    init(): void;
    /** Accumulates a single item into the aggregator state. @param item - Row item. */
    accumulate(item: any): void;
    /** Writes computed totals into the group totals object. @param totals - Totals container keyed by aggregateKey. */
    storeResult(totals: IGroupTotals): void;
}

/** The number of a value for a sum, or null for the ones that are not a number, e.g. a boolean, a date or a blank text. */
function toNumber(val: any): number | null {
    const num = typeof val === "number" ? val :
        typeof val === "bigint" ? Number(val) :
            typeof val === "string" && val.trim() && !isNaN(val as any) ? parseFloat(val) : NaN;
    return isNaN(num) ? null : num;
}

/** The text of a date of the server that is in the order of the dates: in UTC when it has an offset, with all the digits of a fraction. */
function toComparableDate(text: string): string {
    const match = /^(\d{4}-\d\d-\d\d)(?:T(\d\d:\d\d)(?::(\d\d)(?:\.(\d+))?)?(Z|[+-]\d\d:?\d\d)?)?$/i.exec(text);
    if (!match)
        return text;
    const [, day, time = "00:00", seconds = "00", fraction = "", offset] = match;
    let date = `${day}T${time}:${seconds}`;
    if (offset) {
        const moment = new Date(date + offset.toUpperCase().replace(/(\d\d)(\d\d)$/, "$1:$2"));
        if (!isNaN(moment.valueOf()))
            date = moment.toISOString().substring(0, 19);
    }
    return date + "." + fraction.padEnd(7, "0");
}

/** What a value is compared by for the minimum and maximum, or null for the ones that are not compared. */
function toComparable(val: any): number | bigint | string | null {
    if (typeof val === "bigint")
        return val;
    if (typeof val === "boolean" || val instanceof Date)
        return isNaN(+val) ? null : +val;
    if (typeof val === "string") {
        const text = val.trim();
        // e.g. a 64 bit integer that a number can't hold
        if (/^-?\d{16,}$/.test(text))
            return BigInt(text);
        if (/^\d{4}-\d\d-\d\d(T|$)/.test(text))
            return toComparableDate(text);
    }
    return toNumber(val);
}

/** Built-in aggregator implementations. */
export namespace Aggregators {
    /** Average of a numeric field (ignores non-numeric / empty values). */
    export class Avg implements IAggregator {
        /** Number of items processed. */
        public count: number;
        /** Number of non-null numeric values. */
        public nonNullCount: number;
        /** Running sum of valid values. */
        public sum: number;

        /**
         * Creates a new average aggregator.
         * @param field - The field to average.
         */
        constructor(public readonly field: string) {
        }

        /** Initializes the aggregator state for a new group by resetting the item count, non-null count, and running sum to zero so the next group starts from a clean state. @inheritdoc */
        init() {
            this.count = 0;
            this.nonNullCount = 0;
            this.sum = 0;
        };

        /** Accumulates a single row item into the running average state for the configured field. @param item - Row item to accumulate; the configured field value is parsed as a number when valid. @inheritdoc */
        accumulate(item: any) {
            const val = item[this.field];
            this.count++;
            const num = toNumber(val);
            if (num != null) {
                this.nonNullCount++;
                this.sum += num;
            }
        }

        /** Stores the computed average into the group totals container for the configured field. @param groupTotals - Totals container to write the computed average into, keyed by field name. @inheritdoc */
        storeResult(groupTotals: IGroupTotals) {
            if (!groupTotals.avg) {
                groupTotals.avg = {};
            }
            groupTotals.avg[this.field] = this.nonNullCount != 0 ? this.sum / this.nonNullCount : null;
        }

        /** Summary type for this aggregator. */
        static readonly summaryType = SummaryType.Avg;
        /** Key used to store/lookup this aggregator in totals. */
        static readonly aggregateKey = "avg";
        /** Localized display name for this aggregator. */
        static get displayName() {
            return localText("Enums.Serenity.SummaryType.Avg", "Avg")
        }
    }

    /** Weighted average given a value field and a weight field. */
    export class WeightedAvg implements IAggregator {
        /** Weighted sum of values. */
        public sum: number;
        /** Sum of weights. */
        public weightedSum: number;

        /**
         * Creates a new weighted average aggregator.
         * @param field - The value field name.
         * @param weightedField - The weight field name.
         */
        constructor(public readonly field: string,
            public readonly weightedField: string) {
        }

        /** Initializes the weighted average aggregator state for a new group by resetting the weighted value sum and total weight to zero for the next group's calculation. @inheritdoc */
        init() {
            this.sum = 0;
            this.weightedSum = 0;
        }

        /** Accumulates a single row item into the weighted average state using the value and weight fields. @param item - Row item to accumulate; both value and weight fields must contain valid numeric values. @inheritdoc */
        accumulate(item: any) {
            const val = toNumber(item[this.field]);
            const weight = toNumber(item[this.weightedField]);
            if (val != null && weight != null) {
                this.weightedSum += weight;
                this.sum += weight * val;
            }
        }

        /** Stores the computed weighted average into the group totals container for the configured field. @param groupTotals - Totals container to write the computed weighted average into, keyed by field name. @inheritdoc */
        storeResult(groupTotals: any) {
            // it is also stored as the average, which it was only stored as before
            const weightedAvg = groupTotals.weightedAvg ??= {};
            const avg = groupTotals.avg ??= {};
            if (this.weightedSum) {
                weightedAvg[this.field] = avg[this.field] = this.sum / this.weightedSum;
            }
        }

        /**
         * Checks if a value is valid for aggregation.
         * @param val - The value to check.
         * @returns True if valid.
         */
        static isValid(val: any): boolean {
            return val !== null && val !== "" && !isNaN(val);
        }

        /** Key used to store/lookup this aggregator in totals. */
        static readonly aggregateKey = "weightedAvg";
        /** Localized display name for this aggregator. */
        static get displayName() {
            return localText("Enums.Serenity.SummaryType.WeightedAvg", "Weighted Avg");
        }
    }

    /** Minimum of a field. */
    export class Min implements IAggregator {
        /** The field to aggregate. */
        public readonly field: string;
        /** Current minimum value. */
        public min: any;
        /** What the current value is compared by. */
        private key: number | bigint | string;

        /**
         * Creates a new minimum aggregator.
         * @param field - The field to aggregate.
         */
        constructor(field: string) {
            this.field = field;
        }

        /** Initializes the minimum aggregator state for a new group by resetting the tracked minimum value to null so the next group can determine its own minimum. @inheritdoc */
        init() {
            this.min = null;
            this.key = null;
        }

        /** Accumulates a single row item by updating the tracked minimum when the field value is smaller. @param item - Row item to accumulate; numeric field values are compared against the current minimum. @inheritdoc */
        accumulate(item: any) {
            const val = item[this.field];
            const key = toComparable(val);
            if (key != null && (this.key == null || key < this.key)) {
                this.key = key;
                this.min = val;
            }
        }

        /** Stores the computed minimum value into the group totals container for the configured field. @param groupTotals - Totals container to write the computed minimum into, keyed by field name. @inheritdoc */
        storeResult(groupTotals: any) {
            if (!groupTotals.min) {
                groupTotals.min = {};
            }
            groupTotals.min[this.field] = this.min;
        }

        /** Summary type for this aggregator. */
        static readonly summaryType = SummaryType.Min;
        /** Key used to store/lookup this aggregator in totals. */
        static readonly aggregateKey = "min";
        /** Localized display name for this aggregator. */
        static get displayName() {
            return localText("Enums.Serenity.SummaryType.Min", "Min");
        }
    }

    /** Maximum of a field. */
    export class Max implements IAggregator {
        /** Current maximum value. */
        public max: any;
        /** What the current value is compared by. */
        private key: number | bigint | string;

        /**
         * Creates a new maximum aggregator.
         * @param field - The field to aggregate.
         */
        constructor(public readonly field: string) {
        }

        /** Initializes the maximum aggregator state for a new group by resetting the tracked maximum value to null so the next group can determine its own maximum. @inheritdoc */
        init() {
            this.max = null;
            this.key = null;
        }

        /** Accumulates a single row item by updating the tracked maximum when the field value is larger. @param item - Row item to accumulate; numeric field values are compared against the current maximum. @inheritdoc */
        accumulate(item: any) {
            const val = item[this.field];
            const key = toComparable(val);
            if (key != null && (this.key == null || key > this.key)) {
                this.key = key;
                this.max = val;
            }
        }

        /** Stores the computed maximum value into the group totals container for the configured field. @param groupTotals - Totals container to write the computed maximum into, keyed by field name. @inheritdoc */
        storeResult(groupTotals: any) {
            if (!groupTotals.max) {
                groupTotals.max = {};
            }
            groupTotals.max[this.field] = this.max;
        }

        /** Summary type for this aggregator. */
        static readonly summaryType = SummaryType.Max;
        /** Key used to store/lookup this aggregator in totals. */
        static readonly aggregateKey = "max";
        /** Localized display name for this aggregator. */
        static get displayName() {
            return localText("Enums.Serenity.SummaryType.Max", "Max");
        }
    }

    /** Sum of a numeric field. */
    export class Sum implements IAggregator {
        /** The field to aggregate. */
        public readonly field: string;
        /** Running sum of valid values. */
        public sum: number;

        /**
         * Creates a new sum aggregator.
         * @param field - The field to aggregate.
         */
        constructor(field: string) {
            this.field = field;
        }

        /** Initializes the sum aggregator state for a new group by resetting the running sum to zero so aggregation starts fresh for the next group. @inheritdoc */
        init() {
            this.sum = 0;
        }

        /** Accumulates a single row item into the running sum for the configured field. @param item - Row item to accumulate; the configured field value is parsed as a number when valid. @inheritdoc */
        accumulate(item: any) {
            const num = toNumber(item[this.field]);
            if (num != null) {
                this.sum += num;
            }
        }

        /** Stores the computed sum into the group totals container for the configured field. @param groupTotals - Totals container to write the computed sum into, keyed by field name. @inheritdoc */
        storeResult(groupTotals: any) {
            if (!groupTotals.sum) {
                groupTotals.sum = {};
            }
            groupTotals.sum[this.field] = this.sum;
        }

        /** Summary type for this aggregator. */
        static readonly summaryType = SummaryType.Sum;
        /** Key used to store/lookup this aggregator in totals. */
        static readonly aggregateKey = "sum";
        /** Localized display name for this aggregator. */
        static get displayName() {
            return localText("Enums.Serenity.SummaryType.Sum", "Sum");
        }
    }
}