import { getWindowLocation, type BaseDialog, type DialogOptions, type EntityGrid } from "@serenity-is/corelib";
import "./sample-dialogs.css";

export interface SampleRecordOptions<TDialog> {
    /** Opens the dialog of a new record, as the add button of the grid does, instead of the first one. */
    isNew?: boolean;
    /** Called after the dialog opens, e.g. to select the tab that the sample is about. Not for the ones the user opens. */
    onOpen?: (dialog: TDialog) => void;
}

/**
 * Opens a record of the grid of a sample as soon as its page opens, for the samples that are about the dialog of the
 * records. It is not for use in applications, where the user opens the records.
 * @param grid - The grid of the page.
 * @param opt - Options for which record is opened, and what is done with its dialog.
 */
export function openSampleRecord<TDialog extends BaseDialog<any> = BaseDialog<any>>(grid: EntityGrid<any, any>,
    opt?: SampleRecordOptions<TDialog>): void {
    // small dialogs are modal by default, which would cover the explanation of the sample
    grid.openDialogsAsPanel = true;

    // the address may already have a record to open, e.g. after the page is refreshed
    if (getWindowLocation().hash.length > 1)
        return;

    const open = (action: () => void) => {
        const initEntityDialog = grid["initEntityDialog"];
        grid["initEntityDialog"] = (itemType, dialog) => {
            grid["initEntityDialog"] = initEntityDialog;
            initEntityDialog.call(grid, itemType, dialog);
            // the user didn't open it, so leaving the page doesn't ask about the changes in it
            (dialog as any).hasUnsavedChanges = () => false;
            // after the dialog has done its own part, e.g. it selects its first tab
            opt?.onOpen && (dialog as TDialog).onOpen(() =>
                setTimeout(() => dialog.domNode && opt.onOpen(dialog as TDialog)), { oneOff: true });
        };
        action();
    };

    if (opt?.isNew) {
        open(() => grid["addButtonClick"]());
        return;
    }

    const view = grid.getView();
    const openFirst = () => {
        const item = view.getItems()[0];
        if (!item)
            return false;
        open(() => grid["editItem"](grid.itemId(item)));
        return true;
    };

    if (openFirst())
        return;

    const onLoaded = () => {
        view.onDataLoaded.unsubscribe(onLoaded);
        grid.domNode && openFirst();
    };
    view.onDataLoaded.subscribe(onLoaded);
}

/** Lets the style sheet place the dialogs of nonModalDialog right under the text that explains the sample */
function placeUnderSampleInfo() {
    const info = document.querySelector<HTMLElement>(".s-sample-info");
    const bottom = info ? Math.max(info.getBoundingClientRect().bottom, 0) : 0;
    document.documentElement.style.setProperty("--s-sample-dialog-top", `${Math.ceil(bottom) + 12}px`);
}

/** Returns the first position in the stack of the open dialogs that none has, so that a new one doesn't hide another */
function getFreeStep() {
    const steps = 5;
    const open = document.querySelectorAll(".modal.s-non-modal");
    const used = Array.from(open, el => Number(/s-non-modal-step-(\d)/.exec(el.className)?.[1] ?? 0));
    for (let step = 0; step < steps; step++)
        if (!used.includes(step))
            return step;
    return open.length % steps;
}

/** Shows the dialog that is clicked over the others, by giving it the highest z-index of them */
function bringToFront(e: Event) {
    const clicked = (e.target as HTMLElement).closest?.<HTMLElement>(".modal.s-non-modal");
    if (!clicked)
        return;
    const zIndex = (el: HTMLElement) => Number(el.style.zIndex);
    const dialogs = Array.from(document.querySelectorAll<HTMLElement>(".modal.s-non-modal")).sort((x, y) => zIndex(x) - zIndex(y));
    const zIndexes = dialogs.map(zIndex);
    [...dialogs.filter(x => x !== clicked), clicked].forEach((x, i) => x.style.zIndex = String(zIndexes[i]));
}

/**
 * Changes the options of a dialog so that the page under it can be used while it is open, e.g. to go to another page
 * from the menu. Call it from the `getDialogOptions` method of the dialog. It is for a dialog that opens by itself, as
 * the user didn't ask for it. The ones that are open at the same time are stacked.
 * @param opt - The options of the dialog.
 * @returns The same options.
 */
export function nonModalDialog(opt: DialogOptions): DialogOptions {
    const providerOptions = opt.providerOptions;
    const step = getFreeStep();
    opt.modal = false;
    // the text may be added after the dialog opens, and wraps into another number of lines when the window is resized
    requestAnimationFrame(placeUnderSampleInfo);
    window.addEventListener("resize", placeUnderSampleInfo);
    document.addEventListener("pointerdown", bringToFront, true);
    opt.dialogClass = [opt.dialogClass, "s-non-modal", step && `s-non-modal-step-${step}`].filter(Boolean).join(" ");
    opt.providerOptions = (type, o) => {
        const result = providerOptions?.(type, o);
        // focus: false lets the inputs of the page get the focus
        return type === "bsmodal" ? { ...result, backdrop: false, focus: false } : result;
    };
    return opt;
}
