import { Dialog, Fluent, confirmDialog, isArrayLike } from "@serenity-is/corelib";
import { DialogUtilsTexts } from "../ServerTypes/Extensions/DialogUtilsTexts";

export namespace DialogUtils {

    export function pendingChangesConfirmation(element: ArrayLike<HTMLElement> | HTMLElement, hasPendingChanges: () => boolean) {

        const el = isArrayLike(element) ? element[0] : element;
        if (!el)
            return;

        // the dialog doesn't ask again while it closes after an answer
        const acknowledge = () => { el.dataset.ackuntil = (new Date().getTime() + 1000).toString(); };

        Dialog.onClose(el, (result, e: Event) => {

            if (result === "save-and-close" || result === "save" || result === "delete" || result === "done" ||
                (el.dataset.ackuntil &&
                    new Date().getTime() < parseInt(el.dataset.ackuntil, 10)) ||
                !hasPendingChanges()) {
                return;
            }

            e.preventDefault();
            e.stopImmediatePropagation();
            confirmDialog(DialogUtilsTexts.PendingChangesConfirmation,
                () => {
                    acknowledge();
                    // the save button can be in the footer of the dialog, which is outside of its content
                    const selector = '.save-and-close-button';
                    (el.querySelector<HTMLElement>(selector) ??
                        Dialog.getInstance(el)?.getDialogNode?.()?.querySelector<HTMLElement>(selector))?.click();
                },
                {
                    onNo: function () {
                        acknowledge();
                        Dialog.getInstance(el)?.close(result);
                    }
                });
        }, { before: true });

        function beforeUnload(e: BeforeUnloadEvent) {
            if (!Fluent.isVisibleLike(el) || !hasPendingChanges())
                return;

            e.preventDefault();
            (e as any).returnValue = DialogUtilsTexts.PendingChangesUnloadWarning;
            return DialogUtilsTexts.PendingChangesUnloadWarning;
        }

        Fluent.on(window, "beforeunload", beforeUnload);
        Dialog.onClose(el, (() => Fluent.off(window, "beforeunload", beforeUnload)), { oneOff: true });
    }
}
