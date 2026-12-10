/** Where a record is in a list that can be stepped through, see {@link RecordNavigationSource}. */
export interface RecordPosition {
    /** The index of the record among all the records of the list, the first one being 0, also when the list has pages. */
    index: number;
    /** The number of records in the list, in all its pages; null when it is not known. */
    total: number | null;
    /** Whether there is a record before it. */
    hasPrevious: boolean;
    /** Whether there is a record after it. */
    hasNext: boolean;
}

/**
 * A list of records that a dialog can step through with its previous and next record buttons, e.g. the grid or the
 * view the dialog was opened from, see `EntityDialog.navigationSource`. `DataGrid` is one.
 */
export interface RecordNavigationSource {
    /**
     * Returns where the record with the ID is in the list, or null when it is not in the list, or the list can't be
     * stepped through now.
     * @param entityId - The ID of the record.
     */
    getRecordPosition(entityId: any): RecordPosition | null;
    /**
     * Returns the ID of the record before or after the one with the ID; null when there is none. It can be a promise,
     * e.g. when the record is in another page of the list that has to be loaded first.
     * @param entityId - The ID of the record.
     * @param direction - -1 for the record before it, 1 for the one after it.
     * @param lastIndex - The index the record had when it was last in the list, see `RecordPosition.index`, to step
     * from when it is not in the list any more, e.g. as it was deleted, or does not match the filters after a save.
     */
    getAdjacentRecordId(entityId: any, direction: -1 | 1, lastIndex?: number): any | PromiseLike<any>;
    /**
     * Calls the handler whenever the records of the list change, e.g. when it is loaded again, so that the dialog
     * shows where its record is now. Optional.
     * @param handler - The handler.
     * @returns A function that stops calling it.
     */
    subscribeRecordsChanged?(handler: () => void): () => void;
}

/** Whether an object is a {@link RecordNavigationSource}. */
export function isRecordNavigationSource(obj: any): obj is RecordNavigationSource {
    return obj != null && typeof obj.getRecordPosition === "function" && typeof obj.getAdjacentRecordId === "function";
}
