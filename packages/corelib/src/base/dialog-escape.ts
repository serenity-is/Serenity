import { Fluent } from "./fluent";

/** What is open over the page and closes with Escape itself, or goes on being used, so a dialog does not close with it. */
const popupSelector = ".flatpickr-calendar.open:not(.inline), .select2-drop-active, .ui-datepicker:not(.ui-datepicker-inline), " +
    ".ui-autocomplete, .dropdown-menu.show, .s-dropdown-menu.show, .cke_dialog, .tox-dialog, " +
    ".glightbox-container:not(.glightbox-closing)";

/** The elements for which Bootstrap prevents the default action of Escape even when there is no open menu to close. */
const preventsAlways = "[data-bs-toggle=dropdown], .dropdown-menu";

/** What closes a dialog by its root element, or null for a dialog that Escape must not close. */
const closers = new WeakMap<Element, (() => void) | null>();

let installed = false;
let popupWasOpen = false;
let escaping = false;

/**
 * Closes a dialog, which is a panel or a Bootstrap modal, with Escape, when nothing else on the page uses the key, e.g. an
 * open list, calendar or menu, or a cell that is edited.
 * @param root - The root element of the dialog.
 * @param closeOnEscape - False for a dialog that is not closed, and undefined for one that can't be closed itself, e.g.
 * a static panel, whose outer dialog is closed instead.
 * @param close - Closes the dialog.
 */
export function closeDialogOnEscape(root: HTMLElement, closeOnEscape: boolean | undefined, close: () => void) {
    if (closeOnEscape == null)
        return;
    closers.set(root, closeOnEscape ? close : null);
    if (!installed && typeof window !== "undefined") {
        installed = true;
        // the first and the last to see the key: what is open is known before it closes, and what used the key after
        window.addEventListener("keydown", beforeEscape, true);
        window.addEventListener("keydown", afterEscape);
    }
}

/** Whether the key that is being handled is Escape. */
export function isEscapePressed() {
    return escaping;
}

function beforeEscape(e: KeyboardEvent) {
    if (e.key !== "Escape")
        return;
    popupWasOpen = Array.from(document.querySelectorAll(popupSelector)).some(Fluent.isVisibleLike);
    escaping = true;
    setTimeout(() => escaping = false, 0);
}

function afterEscape(e: KeyboardEvent) {
    // flatpickr leaves its calendar open when the key is pressed in its input, if the input can be typed in
    const calendar = e.key === "Escape" && (e.target as any)?._flatpickr;
    if (calendar?.isOpen && !calendar.config?.inline)
        calendar.close();

    if (e.key !== "Escape" || popupWasOpen || e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.shiftKey || e.metaKey)
        return;

    const target = e.target as HTMLElement;
    // an element that is gone was closed by the key, e.g. the editor of a cell
    if (!target?.isConnected || (e.defaultPrevented && !target.matches?.(preventsAlways)))
        return;

    const root = dialogOf(target);
    const close = closers.get(root);
    if (!close)
        return;

    e.preventDefault();

    // a cell that is still edited lost the focus, e.g. to the error message of its value, so the next one is for the cell
    const editor = !root.contains(target) && root.querySelector<HTMLElement>(".slick-cell.editable :is(input, select, textarea):not([type=hidden])");
    if (editor) {
        editor.focus();
        return;
    }

    // also not for another copy of this handler, which would find the dialog below this one
    e.stopImmediatePropagation();
    close();
}

/** The dialog that a key pressed in an element is for. */
function dialogOf(target: HTMLElement): Element | null {
    let root = target.closest?.(".modal, .ui-dialog, .s-Panel");
    if (root) {
        while (root && !closers.has(root) && root.matches(".s-Panel"))
            root = root.parentElement?.closest(".modal, .ui-dialog, .s-Panel");
        return root ?? null;
    }

    // nothing has the focus, e.g. after a message is closed, so it is for the dialog on top, if there is one
    return target === document.body || target === document.documentElement ? topDialog() : null;
}

/** The root element of the dialog on top, or null when no dialog is open. */
export function topDialog(): HTMLElement | null {
    const visible = Array.from(document.querySelectorAll<HTMLElement>(".modal.show, .ui-dialog"))
        .filter(x => !x.dataset.hiddenby && Fluent.isVisibleLike(x));
    if (visible.length)
        return visible[visible.length - 1];

    // a panel that is a part of a page, e.g. beside a list, is not on top of it
    return Array.from(document.querySelectorAll<HTMLElement>(".s-Panel:not([hidden], [data-hiddenby])")).reverse().find(x =>
        closers.has(x) && x.dataset.paneluniquename &&
        Array.from(document.querySelectorAll<HTMLElement>("[data-hiddenby]")).some(y => y.dataset.hiddenby === x.dataset.paneluniquename)) ?? null;
}
