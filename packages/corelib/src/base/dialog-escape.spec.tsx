import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Dialog, type DialogOptions } from "./dialogs";

/** Elements have no size in jsdom, so the ones that are shown are the ones that are not hidden. */
beforeEach(() => {
    vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (this: HTMLElement) {
        return (this.closest("[hidden], [data-hiddenby]") ? [] : [{}]) as any;
    });
});

afterEach(() => {
    document.body.replaceChildren();
    delete (window as any).bootstrap;
    vi.restoreAllMocks();
});

const press = (target: Element, init?: KeyboardEventInit) => {
    const e = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(e);
    return e;
};

function panel(opt?: Partial<DialogOptions>) {
    const input = document.createElement("input");
    const onClose = vi.fn();
    const dlg = new Dialog({ preferPanel: true, autoDispose: false, element: el => el.append(input), onClose, ...opt });
    return { dlg, input, onClose, root: dlg.getDialogNode() };
}

function modal(opt?: Partial<DialogOptions>) {
    const hide = vi.fn();
    const Modal: any = vi.fn(function (this: any, el: HTMLElement) { (el as any).modal = this; this.hide = hide; this.show = () => el.classList.add("show"); });
    Modal.VERSION = "5.3.2";
    Modal.getInstance = (el: any) => el.modal;
    (window as any).bootstrap = { Modal };
    const input = document.createElement("input");
    const dlg = new Dialog({ element: el => el.append(input), ...opt });
    return { dlg, input, hide, Modal, root: dlg.getDialogNode() };
}

describe("Escape in a panel", () => {
    it("closes it", () => {
        const { input, onClose, root } = panel();
        const e = press(input);
        expect(root.hidden).toBe(true);
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(e.defaultPrevented).toBe(true);
    });

    it("does nothing with closeOnEscape false, or without a close button", () => {
        for (const opt of [{ closeOnEscape: false }, { closeButton: false }]) {
            const { input, root } = panel(opt);
            press(input);
            press(document.body);
            expect(root.hidden).toBe(false);
            root.remove();
        }
        const previous = Dialog.defaults.closeOnEscape;
        try {
            Dialog.defaults.closeOnEscape = false;
            const { input, root } = panel();
            press(input);
            expect(root.hidden).toBe(false);
        }
        finally {
            Dialog.defaults.closeOnEscape = previous;
        }
    });

    it("asks the handlers that can keep it open", () => {
        const { dlg, input, onClose, root } = panel();
        dlg.onClose((_, e) => e.preventDefault(), { before: true });
        press(input);
        expect(root.hidden).toBe(false);
        expect(onClose).not.toHaveBeenCalled();
    });

    it("does not close it when an element in it used the key, or is closed by it", () => {
        const { input, root } = panel();
        const use = (e: Event) => e.preventDefault();
        input.addEventListener("keydown", use);
        press(input);
        input.removeEventListener("keydown", use);
        const editor = root.querySelector(".panel-body").appendChild(document.createElement("input"));
        editor.addEventListener("keydown", () => editor.remove());
        press(editor);
        expect(root.hidden).toBe(false);
        press(input);
        expect(root.hidden).toBe(true);
    });

    it("does not close it while a calendar or a menu is open, also when it closes with the key", () => {
        for (const className of ["flatpickr-calendar open", "select2-drop-active", "dropdown-menu show"]) {
            const { input, root } = panel();
            const popup = document.body.appendChild(document.createElement("div"));
            popup.className = className;
            input.addEventListener("keydown", () => popup.remove());
            press(input);
            expect(root.hidden).toBe(false);
            press(input);
            expect(root.hidden).toBe(true);
        }
    });

    it("does not close it while an image is open in a lightbox over it, unless the lightbox is closing", () => {
        const { input, root } = panel();
        const lightbox = document.body.appendChild(document.createElement("div"));
        lightbox.className = "glightbox-container";
        const onKey = vi.fn();
        window.addEventListener("keydown", onKey);
        try {
            press(input);
            press(document.body);
        }
        finally {
            window.removeEventListener("keydown", onKey);
        }
        expect(root.hidden).toBe(false);
        // the lightbox listens to the window, so it has to get the key
        expect(onKey).toHaveBeenCalledTimes(2);

        lightbox.classList.add("glightbox-closing");
        press(input);
        expect(root.hidden).toBe(true);
    });

    it("closes a calendar that its input leaves open, and then the panel", () => {
        const { input, root } = panel();
        const popup = document.body.appendChild(document.createElement("div"));
        popup.className = "flatpickr-calendar open";
        const picker = (input as any)._flatpickr = { isOpen: true, close: vi.fn(() => { picker.isOpen = false; popup.remove(); }) };
        press(input);
        expect(picker.close).toHaveBeenCalledTimes(1);
        expect(root.hidden).toBe(false);
        press(input);
        expect(picker.close).toHaveBeenCalledTimes(1);
        expect(root.hidden).toBe(true);
    });

    it("closes it with the key on the button of a menu that is closed", () => {
        const { root } = panel();
        const toggle = root.querySelector(".panel-body").appendChild(document.createElement("button"));
        toggle.dataset.bsToggle = "dropdown";
        toggle.addEventListener("keydown", e => e.preventDefault());
        press(toggle);
        expect(root.hidden).toBe(true);
    });

    it("ignores a key that is held down or pressed with another one", () => {
        const { input, root } = panel();
        for (const init of [{ repeat: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { key: "Enter" }])
            press(input, init);
        expect(root.hidden).toBe(false);
    });

    it("closes the last one of two, one at a time", () => {
        const first = panel();
        const second = panel();
        expect(first.root.dataset.hiddenby).toBeTruthy();
        press(second.input);
        expect([first.root.hidden, second.root.hidden]).toEqual([false, true]);
        press(first.input);
        expect(first.root.hidden).toBe(true);
    });

    it("closes the dialog around a static panel", () => {
        const outer = panel();
        const body = outer.root.querySelector(".panel-body");
        const inner = document.createElement("div");
        body.appendChild(document.createElement("div")).appendChild(inner);
        const { root } = panel({ element: inner, closeButton: false });
        expect(outer.root.contains(root)).toBe(true);
        press(inner);
        expect([outer.root.hidden, root.hidden]).toEqual([true, false]);
    });

    it("closes it when nothing has the focus, only if it covers the page", () => {
        const { root } = panel();
        const other = document.body.appendChild(document.createElement("input"));
        // beside other content, e.g. next to a list
        press(document.body);
        expect(root.hidden).toBe(false);

        const content = document.body.appendChild(document.createElement("div"));
        content.dataset.hiddenby = root.dataset.paneluniquename;
        press(other);
        expect(root.hidden).toBe(false);
        press(document.body);
        expect(root.hidden).toBe(true);
    });
});

describe("Escape while a cell is edited, but nothing has the focus", () => {
    it("goes back to the cell", () => {
        const { root } = panel();
        document.body.appendChild(document.createElement("div")).dataset.hiddenby = root.dataset.paneluniquename;
        const cell = root.querySelector(".panel-body").appendChild(document.createElement("div"));
        cell.className = "slick-cell editable";
        const editor = cell.appendChild(document.createElement("input"));
        press(document.body);
        expect(root.hidden).toBe(false);
        expect(document.activeElement).toBe(editor);
        cell.remove();
        press(document.body);
        expect(root.hidden).toBe(true);
    });
});

describe("Escape in a modal", () => {
    it("closes it like a panel, and not Bootstrap itself", () => {
        const { input, hide, Modal, root } = modal();
        expect(Modal.mock.calls[0][1].keyboard).toBe(false);
        const calendar = root.appendChild(document.createElement("div"));
        calendar.className = "flatpickr-calendar open";
        press(input);
        expect(hide).not.toHaveBeenCalled();
        calendar.remove();
        press(input);
        expect(hide).toHaveBeenCalledTimes(1);
    });

    it("does nothing with closeOnEscape false, or the keyboard option of Bootstrap", () => {
        for (const opt of [{ closeOnEscape: false }, { providerOptions: () => ({ keyboard: false }) }]) {
            const { input, hide, root } = modal(opt);
            press(input);
            expect(hide).not.toHaveBeenCalled();
            root.remove();
        }
    });

    it("does not shake a modal with a static backdrop, unless Escape is not allowed", () => {
        const prevented = (root: HTMLElement) => {
            const e = new Event("hidePrevented.bs.modal", { cancelable: true, bubbles: true });
            root.dispatchEvent(e);
            return e.defaultPrevented;
        };
        for (const closeOnEscape of [true, false]) {
            const { input, root } = modal({ backdrop: "static", closeOnEscape });
            const results: boolean[] = [];
            // Bootstrap does it as it handles the key, and also as the backdrop is clicked
            root.addEventListener("keydown", () => results.push(prevented(root)));
            press(input);
            expect(results).toEqual([closeOnEscape]);
            root.remove();
        }
    });

    it("closes it, and not the panel below, when nothing has the focus", () => {
        const below = panel();
        const { hide, root } = modal();
        root.classList.add("show");
        press(document.body);
        expect(hide).toHaveBeenCalledTimes(1);
        expect(below.root.hidden).toBe(false);
    });
});
