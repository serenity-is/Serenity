// @ts-ignore
import { afterEach, beforeEach, describe, expect, it, type Mock, type MockInstance, vi } from "vitest";
import { mockJQuery, unmockBSAndJQuery } from "../test/mocks";
import { Dialog, alertDialog, cancelDialogButton, confirmDialog, iframeDialog, informationDialog, noDialogButton, okDialogButton, successDialog, uiAndBSButtonNoConflict, warningDialog, yesDialogButton, type DialogOptions, type MessageDialogOptions } from "./dialogs";

afterEach(function cleanup() {
    document.body.innerHTML = "";
    unmockBSAndJQuery();
    vi.restoreAllMocks();
});

function mockBS5Plus() {
    let modal = vi.fn(function (div: HTMLElement, opt: any) {
        return (div as any).modalInstance = {
            opt: opt,
            dispose: vi.fn(),
            show: vi.fn(),
            hide: vi.fn()
        }
    }) as any;

    modal.VERSION = "5.3.2";
    modal.getInstance = function (el: HTMLElement) {
        return (el as any).modalInstance;
    };

    return ((window as any)["bootstrap"] = {
        Modal: modal
    });
}

function mockJQueryWithBSModal(): any {
    let modal = vi.fn(function () {
        return this;
    }) as any;

    modal.Constructor = {
        VERSION: null
    };

    return mockJQuery({
        modal
    });
}

function mockJQueryWithUIDialog(): any {
    let dialog = vi.fn(function (op: any) {
        if (typeof op === "object" && this[0] instanceof HTMLElement && !this[0].parentElement) {
            this[0].classList.add("ui-dialog-content");
            const dlg = document.createElement("div");
            dlg.classList.add("ui-dialog");
            dlg.appendChild(this[0]);
        }
        return this;
    }) as any;

    let jQuery = mockJQuery({
        dialog
    });

    jQuery.ui = {
        dialog: dialog
    }

    return jQuery;
}

describe("Bootstrap version detection", () => {

    it('detects BS3 when modal version starts with 3', async function () {
        let jQuery = mockJQueryWithBSModal();
        jQuery.fn.modal.Constructor.VERSION = "3.3.1";
        alertDialog("hello");
        expect(jQuery.fn.modal).toHaveBeenCalledTimes(2);
        expect(jQuery.fn.modal).toHaveBeenNthCalledWith(1, { backdrop: false, keyboard: true });
        expect(jQuery.fn.modal).toHaveBeenNthCalledWith(2, 'show');
        let html = jQuery.fn.modal.mock?.contexts[0]?._selectorHtml;
        expect(html).toBeDefined();
        let idx1 = html.indexOf('class="close"');
        let idx2 = html.indexOf('<h5');
        expect(idx1).toBeGreaterThan(-1);
        expect(idx2).toBeGreaterThan(idx1);
    });


    it('detects BS4 when modal version does not exist', async function () {
        let $ = mockJQueryWithBSModal();
        delete $.fn.modal.Constructor;
        let opt = {
            onOpen: vi.fn(),
            onClose: vi.fn()
        };
        alertDialog("hello", opt);
        expect($.fn.modal).toHaveBeenCalledTimes(2);
        expect($.fn.modal).toHaveBeenNthCalledWith(1, { backdrop: false, keyboard: true });
        expect($.fn.modal).toHaveBeenNthCalledWith(2, 'show');
        let instance = $.fn.modal.mock?.contexts[0];
        let div = instance._selector;
        expect(div).toBeDefined();
        expect(div instanceof HTMLDivElement).toBe(true);
        let html = instance?._selectorHtml;
        let idx1 = html.indexOf('class="close"');
        let idx2 = html.indexOf('<h5');
        expect(idx1).toBeGreaterThan(-1);
        expect(idx2).toBeGreaterThan(-1);
        expect(idx1).toBeGreaterThan(idx2);
        const shownEvent = new Event("shown.bs.modal");
        div.dispatchEvent(shownEvent);
        expect(opt.onOpen).toHaveBeenCalledTimes(1);
        expect(opt.onClose).not.toHaveBeenCalled();
        expect(opt.onOpen.mock?.contexts?.[0]).toBeDefined();
        const hiddenEvent = new Event("hidden.bs.modal");
        div.dispatchEvent(hiddenEvent);
        expect(opt.onClose).toHaveBeenCalledTimes(1);
    });

    it('detects BS4 when modal version is something other than 3', async function () {

        let $ = mockJQueryWithBSModal();
        $.fn.modal.Constructor.VERSION = '4.1.0';
        alertDialog("hello");
        expect($.fn.modal).toHaveBeenCalledTimes(2);
        expect($.fn.modal).toHaveBeenNthCalledWith(1, { backdrop: false, keyboard: true });
        expect($.fn.modal).toHaveBeenNthCalledWith(2, 'show');
        let html = $.fn.modal.mock?.contexts[0]?._selectorHtml;
        expect(html).toBeDefined();
        let idx1 = html.indexOf('class="close"');
        expect(idx1).toBeGreaterThan(-1);
        let idx2 = html.indexOf('<h5');
        expect(idx2).toBeGreaterThan(-1);
        expect(idx1).toBeGreaterThan(idx2);
    });
});

describe("Bootstrap noConflict", function () {

    function setupDummyJQuery() {
        return (window as any)["jQuery"] = Object.assign(function () {
            return {
                html: function (): any {
                    return null;
                },
                on: function (): any {
                    return this;
                }
            }
        },
            {
                fn: {}
            }) as any
    }

    function uiButton() {
    }

    function bsButton() {
    }

    it('does not call noConflict if no jQuery ui button widget', async function () {
        let $ = setupDummyJQuery();
        let noConflictCalled = false;
        $.ui = {};
        $.fn.button = {
            noConflict: function () {
                noConflictCalled = true;
            }
        }
        uiAndBSButtonNoConflict();
        expect(noConflictCalled).toBe(false);
    });

    it('skips noConflict if button does not have noConflict method', async function () {
        let $ = setupDummyJQuery();
        $.ui = {
            button: function () {
            }
        };
        $.fn.button = {
        }
        uiAndBSButtonNoConflict();
    });

    it('noConflict called if jQuery ui button widget exists and $.fn.button has noConflict method', async function () {
        let $ = setupDummyJQuery();
        let noConflictCalled = false;
        (bsButton as any).noConflict = function () {
            noConflictCalled = true;
            ($ as any).fn.button = uiButton;
            return bsButton;
        };

        $.fn.button = bsButton;
        $.ui = {
            button: uiButton
        };
        uiAndBSButtonNoConflict();
        expect(noConflictCalled).toBe(true);
        expect(($.fn as any).button).toBe(uiButton);
        expect(($.fn as any).btn).toBe(bsButton);
    });

    it('ignores when no $.fn', async function () {
        let $ = setupDummyJQuery();
        let noConflictCalled = false;
        delete $.fn;
        $.ui = {
            button: uiButton
        };
        uiAndBSButtonNoConflict();
        expect(noConflictCalled).toBe(false);
    });

    it('ignores when no $.ui', async function () {
        let $ = setupDummyJQuery();
        let noConflictCalled = false;
        delete $.ui;
        uiAndBSButtonNoConflict();
        expect(noConflictCalled).toBe(false);
    });

    it('ignores when no $.ui.button', async function () {
        let $ = setupDummyJQuery();
        let noConflictCalled = false;
        $.ui = {};
        uiAndBSButtonNoConflict();
        expect(noConflictCalled).toBe(false);
    });

    it('ignores when no $.fn.button.noConflict', async function () {
        let $ = setupDummyJQuery();
        let noConflictCalled = false;
        $.fn.button = bsButton;
        $.ui = {
            button: uiButton
        };
        uiAndBSButtonNoConflict();
        expect(noConflictCalled).toBe(false);
    });
});

describe("Dialog constructor", () => {
    it("accepts ArrayLike element", () => {
        const body = document.createElement("div");

        const dlg = new Dialog({
            element: [body]
        })
        expect(dlg.getContentNode()).toBe(body);
        dlg.dispose();
    });

    it("removes hidden attribute from the element", () => {
        const body = document.createElement("div");
        body.hidden = true;

        const dlg = new Dialog({
            element: [body]
        })
        expect(dlg.getContentNode()).toBe(body);
        expect(body.hidden).toBe(false);
        dlg.dispose();
    });

    it("creates UI dialog if both jQuery UI and Bootstrap are available and preferBSModal is false", () => {
        mockJQueryWithUIDialog();
        mockBS5Plus();
        const dlg = new Dialog({
            preferBSModal: false,
            preferPanel: false
        });
        expect(dlg.getDialogNode().classList.contains("ui-dialog")).toBe(true);
    });
});


describe("Dialog Bootstrap modal classes", () => {
    function modalDialogOf(opt: DialogOptions) {
        mockBS5Plus();
        const dlg = new Dialog({ preferBSModal: true, preferPanel: false, autoOpen: false, ...opt });
        return dlg.getDialogNode().querySelector(".modal-dialog");
    }

    it.each(["md", "lg", "xl", "full"] as const)("adds the fixed height classes for height %s", height => {
        const modalDialog = modalDialogOf({ height });
        expect(modalDialog.classList.contains("s-modal-height")).toBe(true);
        expect(modalDialog.classList.contains("s-modal-height-" + height)).toBe(true);
    });

    it.each([undefined, "auto"] as const)("adds no fixed height class for height %s", height => {
        const modalDialog = modalDialogOf({ height });
        expect([...modalDialog.classList].some(x => x.startsWith("s-modal-height"))).toBe(false);
    });

    it("uses the scrollable class of Bootstrap for scrollable", () => {
        expect(modalDialogOf({ scrollable: true }).classList.contains("modal-dialog-scrollable")).toBe(true);
        expect(modalDialogOf({}).classList.contains("modal-dialog-scrollable")).toBe(false);
    });
});

describe("alertDialog", () => {
    it('alertDialog uses window.alert when no BS/jQuery UI loaded', async function () {
        let alertSpy = vi.spyOn(window, "alert");
        try {
            alertSpy.mockImplementation(() => { });
            alertDialog('test message');
            expect(alertSpy).toHaveBeenCalledTimes(1);
            expect(alertSpy).toHaveBeenCalledWith("test message");
        }
        finally {
            alertSpy.mockRestore();
        }
    });

    it('calls jQuery ui dialog with expected parameters', async function () {
        let $ = mockJQueryWithUIDialog();
        let opt = {
            onOpen: vi.fn(),
            onClose: vi.fn()
        };
        const dialog = alertDialog("hello", opt);
        expect($.fn.dialog).toHaveBeenCalledTimes(2);
        expect($.fn.dialog).toHaveBeenNthCalledWith(2, 'open');
        let x = $.fn.dialog.mock?.calls?.[0]?.[0] as any & MessageDialogOptions;
        expect(x).toBeDefined();
        expect(x.title).toBe("Alert");
        expect(x.modal).toBe(true);
        expect(x.buttons.length).toEqual(1);
        expect(x.buttons[0].text).toEqual("OK");
        expect(typeof x.buttons[0].click).toBe("function");
        expect(x.dialogClass).toBe("s-MessageDialog s-AlertDialog");
        expect(x.width).toBe("40%");
        expect(x.maxWidth).toBe(450);
        expect(x.minWidth).toBe(180);
        expect(x.modal).toBe(true);
        expect(x.resizable).toBe(false);
        expect(dialog.type).toBe("uidialog");
        opt.onOpen();
        expect(opt.onOpen).toHaveBeenCalledTimes(1);
        expect(opt.onOpen.mock?.contexts?.[0]).toBeDefined();
        expect(opt.onClose).not.toHaveBeenCalled();
        x.buttons[0].click();
        expect(opt.onOpen).toHaveBeenCalledTimes(1);
        expect(dialog.result).toBe("ok");
    });

    it('returns expected bootstrap.Modal markup', async function () {
        let bootstrap = mockBS5Plus();
        let opt = {
            onOpen: vi.fn(),
            onClose: vi.fn()
        };
        const dialog = alertDialog("hello", opt);
        let modal = document.querySelector<HTMLElement>(".modal");
        try {
            expect(modal).not.toBeNull();
            expect(modal.classList).toContain("modal");
            expect(modal.classList).toContain("s-MessageDialog");
            expect(modal.classList).toContain("s-AlertDialog");
            expect(modal.getAttribute("tabIndex")).toBe("-1");
            let modalDialog = modal.querySelector(".modal-dialog");
            expect(modalDialog).not.toBeNull();
            expect(modalDialog.parentElement).toBe(modal);
            let modalContent = modalDialog.querySelector(".modal-content");
            expect(modalContent).not.toBeNull();
            expect(modalContent.parentElement).toBe(modalDialog);
            let modalHeader = modalContent.querySelector(".modal-header");
            expect(modalHeader).not.toBeNull();
            expect(modalHeader.parentElement).toBe(modalContent);
            let modalTitle = modalContent.querySelector(".modal-title");
            expect(modalTitle.tagName).toBe("H5");
            let button = modalContent.querySelector(".modal-footer button");
            expect(button).not.toBeNull();
            expect(button.classList).toContain("btn");
            expect(button.classList).toContain("btn-danger");
            expect(button.textContent).toBe("OK");

            expect(bootstrap.Modal).toHaveBeenCalledTimes(1);
            let div = bootstrap.Modal.mock.calls?.[0]?.[0] as HTMLDivElement;
            expect(div).toBeDefined();
            expect((div as any).modalInstance).toBeDefined();
            expect((div as any).modalInstance?.show).toHaveBeenCalledTimes(1);
            const shownEvent = new Event("shown.bs.modal");
            div.dispatchEvent(shownEvent);
            expect(opt.onOpen).toHaveBeenCalledTimes(1);
            expect(opt.onClose).not.toHaveBeenCalled();
            expect(opt.onOpen.mock?.contexts?.[0]).toBeDefined();
            expect(dialog.type).toBe("bsmodal");
            const hiddenEvent = new Event("hidden.bs.modal");
            div.dispatchEvent(hiddenEvent);
            expect(opt.onClose).toHaveBeenCalledTimes(1);
            const clickEvent = new Event("click");
            button.dispatchEvent(clickEvent);
            expect(Dialog.getInstance(modal)?.getDialogNode()).toBe(modal);
            expect(dialog.result).toBe("ok");
        }
        finally {
            modal?.remove();
        }
    });

    it('calls localText for title', async function () {
        let $ = mockJQueryWithUIDialog();
        let opt = {
            onOpen: vi.fn(),
            onClose: vi.fn()
        };
        alertDialog("hello", opt);
        expect($.fn.dialog).toHaveBeenCalledTimes(2);
        expect($.fn.dialog).toHaveBeenNthCalledWith(2, 'open');
        let x = $.fn.dialog.mock?.calls?.[0]?.[0] as any & MessageDialogOptions;
        expect(x).toBeDefined();
        expect(x.title).toBe("Alert");
    });
});

describe("informationDialog", () => {

    it('uses window.alert when no BS/jQuery UI loaded', async function () {
        let alertSpy = vi.spyOn(window, "alert");
        try {
            alertSpy.mockImplementation(() => { });
            informationDialog('test message', () => { });
            expect(alertSpy).toHaveBeenCalledTimes(1);
            expect(alertSpy).toHaveBeenCalledWith("test message");
        }
        finally {
            alertSpy.mockRestore();
        }
    });

    it('calls jQuery ui dialog with expected parameters', async function () {
        let $ = mockJQueryWithUIDialog();
        let opt = {
            onOpen: vi.fn(),
            onClose: vi.fn()
        };
        let onOK = vi.fn(function () {
        });
        const dialog = informationDialog("hello", onOK, opt);
        expect($.fn.dialog).toHaveBeenCalledTimes(2);
        expect($.fn.dialog).toHaveBeenNthCalledWith(2, 'open');
        let x = $.fn.dialog.mock?.calls?.[0]?.[0] as any & MessageDialogOptions;
        expect(x).toBeDefined();
        expect(x.title).toBe("Information");
        expect(x.modal).toBe(true);

        expect(x.buttons.length).toEqual(1);
        expect(x.buttons[0].text).toEqual("OK");
        expect(typeof x.buttons[0].click).toBe("function");

        expect(x.dialogClass).toBe("s-MessageDialog s-InformationDialog");
        expect(x.width).toBe("40%");
        expect(x.maxWidth).toBe(450);
        expect(x.minWidth).toBe(180);
        expect(x.modal).toBe(true);
        expect(x.resizable).toBe(false);
        opt.onOpen();
        expect(opt.onOpen).toHaveBeenCalledTimes(1);
        expect(opt.onClose).not.toHaveBeenCalled();
        expect(opt.onOpen.mock?.contexts?.[0]).toBeDefined();
        opt.onClose();
        expect(opt.onClose).toHaveBeenCalledTimes(1);
        x.buttons[0].click();
        expect(onOK).toHaveBeenCalledTimes(1);
        expect(dialog.type).toBe("uidialog");
        expect(dialog.result).toBe("ok");
    });
});

describe("warningDialog", () => {

    it('uses window.alert when no BS/jQuery UI loaded', async function () {
        let alertSpy = vi.spyOn(window, "alert");
        try {
            alertSpy.mockImplementation(() => { });
            warningDialog('test message');
            expect(alertSpy).toHaveBeenCalledTimes(1);
            expect(alertSpy).toHaveBeenCalledWith("test message");
        }
        finally {
            alertSpy.mockRestore();
        }
    });
});

describe("confirmDialog", () => {

    it('uses window.confirm when no BS/jQuery UI loaded', async function () {
        let confirmSpy = vi.spyOn(window, "confirm");
        try {
            confirmSpy.mockImplementation(() => true);
            let onYesCalled;
            confirmDialog('test message', function () {
                onYesCalled = true;
            });
            expect(confirmSpy).toHaveBeenCalledTimes(1);
            expect(confirmSpy).toHaveBeenCalledWith("test message");
            expect(onYesCalled).toBe(true);
        }
        finally {
            confirmSpy.mockRestore();
        }
    });

    it('calls jQuery ui dialog with expected parameters', async function () {
        let $ = mockJQueryWithUIDialog();
        let opt = {
            onOpen: vi.fn(),
            onClose: vi.fn()
        };
        let onYes = vi.fn(function () {
        });
        confirmDialog("hello", onYes, opt);
        expect($.fn.dialog).toHaveBeenCalledTimes(2);
        expect($.fn.dialog).toHaveBeenNthCalledWith(2, 'open');
        let x = $.fn.dialog.mock?.calls?.[0]?.[0] as any & MessageDialogOptions;
        expect(x).toBeDefined();
        expect(x.title).toBe("Confirm");
        expect(x.modal).toBe(true);

        expect(x.buttons.length).toEqual(2);
        expect(x.buttons[0].text).toEqual("Yes");
        expect(typeof x.buttons[0].click).toBe("function");

        expect(x.buttons[1].text).toEqual("No");
        expect(typeof x.buttons[1].click).toBe("function");

        expect(x.dialogClass).toBe("s-MessageDialog s-ConfirmDialog");
        expect(x.width).toBe("40%");
        expect(x.maxWidth).toBe(450);
        expect(x.minWidth).toBe(180);
        expect(x.modal).toBe(true);
        expect(x.resizable).toBe(false);
        opt.onOpen();
        expect(opt.onOpen).toHaveBeenCalledTimes(1);
        expect(opt.onClose).not.toHaveBeenCalled();
        expect(opt.onOpen.mock?.contexts?.[0]).toBeDefined();
        opt.onClose();
        expect(opt.onClose).toHaveBeenCalledTimes(1);
        x.buttons[0].click();
        expect(onYes).toHaveBeenCalledTimes(1);
    });

    it('returns expected bootstrap.Modal markup with BS5+ and no JQuery', async function () {
        let bootstrap = mockBS5Plus();
        let opt = {
            onOpen: vi.fn(),
            onClose: vi.fn(),
            cancelButton: true
        };
        let onYes = vi.fn(function () {
        });
        confirmDialog("hello", onYes, opt);
        let modal = document.querySelector<HTMLElement>(".modal");
        try {
            expect(modal).not.toBeNull();
            expect(modal.classList).toContain("modal");
            expect(modal.classList).toContain("s-MessageDialog");
            expect(modal.classList).toContain("s-ConfirmDialog");
            expect(modal.getAttribute("tabIndex")).toBe("-1");
            let modalDialog = modal.querySelector(".modal-dialog");
            expect(modalDialog).not.toBeNull();
            expect(modalDialog.parentElement).toBe(modal);
            let modalContent = modalDialog.querySelector(".modal-content");
            expect(modalContent).not.toBeNull();
            expect(modalContent.parentElement).toBe(modalDialog);
            let modalHeader = modalContent.querySelector(".modal-header");
            expect(modalHeader).not.toBeNull();
            expect(modalHeader.parentElement).toBe(modalContent);
            let modalTitle = modalContent.querySelector(".modal-title");
            expect(modalTitle.tagName).toBe("H5");

            let buttons = modalContent.querySelectorAll(".modal-footer button");
            expect(buttons.length).toBe(3);

            let yesButton = buttons[0];
            expect(yesButton.classList).toContain("btn");
            expect(yesButton.classList).toContain("btn-primary");
            expect(yesButton.textContent).toBe("Yes");

            let noButton = buttons[1];
            expect(noButton.classList).toContain("btn");
            expect(noButton.classList).toContain("btn-danger");
            expect(noButton.textContent).toBe("No");

            expect(bootstrap.Modal).toHaveBeenCalledTimes(1);
            let div = bootstrap.Modal.mock.calls?.[0]?.[0] as HTMLDivElement;
            expect(div).toBeDefined();
            expect((div as any).modalInstance).toBeDefined();
            expect((div as any).modalInstance?.show).toHaveBeenCalledTimes(1);
            div.dispatchEvent(new Event("shown.bs.modal"));
            expect(opt.onOpen).toHaveBeenCalledTimes(1);
            expect(opt.onClose).not.toHaveBeenCalled();
            expect(opt.onOpen.mock?.contexts?.[0]).toBeDefined();
            div.dispatchEvent(new Event("hidden.bs.modal"));
            expect(opt.onClose).toHaveBeenCalledTimes(1);
            expect(opt.onClose.mock.calls[0][0]).toBe(void 0);
            const clickEvent = new Event("click");
            yesButton.dispatchEvent(clickEvent);
            expect(Dialog.getInstance(modal)?.getDialogNode()).toBe(modal);
        }
        finally {
            modal?.remove();
        }
    });
});

describe("successDialog", () => {

    it('uses window.alert when no BS/jQuery UI loaded', async function () {
        let alertSpy = vi.spyOn(window, "alert");
        try {
            alertSpy.mockImplementation(() => { });
            let onOKCalled;
            successDialog('test message', () => {
                onOKCalled = true;
            });
            expect(alertSpy).toHaveBeenCalledTimes(1);
            expect(alertSpy).toHaveBeenCalledWith("test message");
            expect(onOKCalled).toBe(true);
        }
        finally {
            alertSpy.mockRestore();
        }
    });

    it('calls jQuery ui dialog with expected parameters', async function () {
        let $ = mockJQueryWithUIDialog();
        let opt = {
            onOpen: vi.fn(),
            onClose: vi.fn()
        };
        let onOK = vi.fn(function () {
        });
        successDialog("hello", onOK, opt);
        expect($.fn.dialog).toHaveBeenCalledTimes(2);
        expect($.fn.dialog).toHaveBeenNthCalledWith(2, 'open');
        let x = $.fn.dialog.mock?.calls?.[0]?.[0] as any & MessageDialogOptions;
        expect(x).toBeDefined();
        expect(x.title).toBe("Success");
        expect(x.modal).toBe(true);

        expect(x.buttons.length).toEqual(1);
        expect(x.buttons[0].text).toEqual("OK");
        expect(typeof x.buttons[0].click).toBe("function");

        expect(x.dialogClass).toBe("s-MessageDialog s-SuccessDialog");
        expect(x.width).toBe("40%");
        expect(x.maxWidth).toBe(450);
        expect(x.minWidth).toBe(180);
        expect(x.modal).toBe(true);
        expect(x.resizable).toBe(false);
        opt.onOpen();
        expect(opt.onOpen).toHaveBeenCalledTimes(1);
        expect(opt.onClose).not.toHaveBeenCalled();
        expect(opt.onOpen.mock?.contexts?.[0]).toBeDefined();
        opt.onClose();
        expect(opt.onClose).toHaveBeenCalledTimes(1);
        expect(opt.onClose.mock?.contexts?.[0]).toBeDefined();
        x.buttons[0].click();
        expect(onOK).toHaveBeenCalledTimes(1);
    });
});

describe("iframeDialog", () => {

    it('uses window.alert when no BS/jQuery UI loaded', async function () {
        const alertSpy = vi.spyOn(window, "alert");
        try {
            alertSpy.mockImplementation(() => { });
            const testHtml = '<html><body>test message<body></html>';
            iframeDialog({
                html: testHtml
            });
            expect(alertSpy).toHaveBeenCalledTimes(1);
            expect(alertSpy).toHaveBeenCalledWith("test message");
        }
        finally {
            alertSpy.mockRestore();
        }
    });

    it('calls jQuery ui dialog with expected parameters', async function () {
        let $ = mockJQueryWithUIDialog();
        const dialogs = await import("./dialogs");
        const opt = {
            html: "<span>test</span>"
        };
        dialogs.iframeDialog(opt);
        expect($.fn.dialog).toHaveBeenCalledTimes(2);
        expect($.fn.dialog).toHaveBeenNthCalledWith(2, 'open');

        const x = $.fn.dialog.mock?.calls?.[0]?.[0] as any & MessageDialogOptions;
        expect(x).toBeDefined();
        expect(x.title).toBe("Alert");
        expect(x.modal).toBe(true);

        expect(x.buttons).toBeUndefined();

        expect(x.dialogClass).toBe("s-IFrameDialog");
        expect(x.width).toBe("60%");
        expect(x.height).toBe("400");
        expect(x.modal).toBe(true);
        expect(x.resizable).toBe(false);
    });

    it('returns expected bootstrap.Modal markup', async function () {
        let bootstrap = mockBS5Plus();
        const dialogs = await import("./dialogs");
        const opt = {
            html: "<span>test</span>",
        };
        dialogs.iframeDialog(opt);
        const modal = document.querySelector(".modal");
        try {
            expect(modal).not.toBeNull();
            expect(modal.classList).toContain("modal");
            expect(modal.getAttribute("tabIndex")).toBe("-1");
            const modalDialog = modal.querySelector(".modal-dialog");
            expect(modalDialog).not.toBeNull();
            expect(modalDialog.parentElement).toBe(modal);
            const modalContent = modalDialog.querySelector(".modal-content");
            expect(modalContent).not.toBeNull();
            expect(modalContent.parentElement).toBe(modalDialog);
            const modalHeader = modalContent.querySelector(".modal-header");
            expect(modalHeader).not.toBeNull();
            expect(modalHeader.parentElement).toBe(modalContent);
            const modalTitle = modalContent.querySelector(".modal-title");
            expect(modalTitle.tagName).toBe("H5");

            const buttons = modalContent.querySelectorAll(".modal-footer button");
            expect(buttons.length).toBe(0);
            expect(bootstrap.Modal).toHaveBeenCalledTimes(1);
            const div = bootstrap.Modal.mock.calls?.[0]?.[0] as HTMLDivElement;
            expect(div).toBeDefined();
            expect((div as any).modalInstance).toBeDefined();
            expect((div as any).modalInstance.show).toHaveBeenCalledTimes(1);
            const shownEvent = new Event("shown.bs.modal");
            div.dispatchEvent(shownEvent);
            const hiddenEvent = new Event("hidden.bs.modal");
            div.dispatchEvent(hiddenEvent);
        }
        finally {
            modal?.remove();
        }
    });
});

describe("dialog button icon handling", () => {

    it("auto prefixes icons with 'fa-' prefix with 'fa' with BS5+ and no JQuery", async function () {
        mockBS5Plus();
        alertDialog("test", {
            buttons: [{
                result: "ok",
                text: "ok",
                icon: "fa-test"
            }]
        });
        try {
            let i = document.querySelector(".modal-footer button i");
            expect(i != null).toBe(true);
            expect(i.classList.contains("fa-test")).toBe(true);
            expect(i.classList.contains("fa")).toBe(true);
        }
        finally {
            document.querySelector(".modal")?.remove();
        }
    });
});

describe("dialog button result handling", () => {

    let dlg: Dialog;
    let okButton: HTMLButtonElement;
    let okClickSpy: Mock;
    let closeSpy: MockInstance;

    beforeEach(() => {
        okClickSpy = vi.fn();
        dlg = new Dialog({
            buttons: [
                okDialogButton({
                    cssClass: 'ok-button',
                    click: okClickSpy,
                    result: 'ok'
                }),
                cancelDialogButton()
            ]
        });
        okButton = dlg.getFooterNode().querySelector<HTMLButtonElement>(".ok-button");
        closeSpy = vi.spyOn(Dialog.prototype, "close");
    });

    it("closes the dialog after calling the click handler returns void", async function () {
        okButton.click();

        expect(okClickSpy).toHaveBeenCalledTimes(1);
        expect(closeSpy).toHaveBeenCalledTimes(1);
        const okOrder = okClickSpy.mock.invocationCallOrder[0];
        const closeOrder = closeSpy.mock.invocationCallOrder[0];
        expect(okOrder).toBeLessThan(closeOrder);
    });

    it("stores the result after disposing the dialog", async function () {
        expect(dlg.result).toBeUndefined();
        okButton.click();
        expect(dlg.result).toBe("ok");
        dlg.dispose();
        expect(dlg.getEventsNode()).toBeNull();
        expect(dlg.result).toBe("ok");
    });

    it("closes the dialog after calling the click handler returns true", async function () {
        okClickSpy.mockImplementation(() => true);

        okButton.click();
        expect(okClickSpy).toHaveBeenCalledTimes(1);
        expect(closeSpy).toHaveBeenCalledTimes(1);
        const okOrder = okClickSpy.mock.invocationCallOrder[0];
        const closeOrder = closeSpy.mock.invocationCallOrder[0];
        expect(okOrder).toBeLessThan(closeOrder);
    });

    it("does not close the dialog if the click handler returns false", async function () {
        okClickSpy.mockImplementation(() => false);

        okButton.click();
        expect(okClickSpy).toHaveBeenCalledTimes(1);
        expect(closeSpy).not.toHaveBeenCalled();
    });

    it("closes the dialog when the promise is resolved if the click handler returns a promise", async function () {
        okClickSpy.mockImplementation(() => Promise.resolve());

        okButton.click();
        expect(okClickSpy).toHaveBeenCalledTimes(1);
        expect(closeSpy).not.toHaveBeenCalled();

        await Promise.resolve();

        expect(closeSpy).toHaveBeenCalledTimes(1);
        const okOrder = okClickSpy.mock.invocationCallOrder[0];
        const closeOrder = closeSpy.mock.invocationCallOrder[0];
        expect(okOrder).toBeLessThan(closeOrder);
    });

    it("does not close the dialog when the promise is rejected if the click handler returns a promise", () => new Promise(async done => {
        const unhandledRejection = () => {
            done(void 0);
            globalThis.process?.off ? globalThis.process.off("unhandledRejection", unhandledRejection) :
                window.removeEventListener("unhandledrejection", unhandledRejection);
        };
        globalThis.process?.on ? globalThis.process.on("unhandledRejection", unhandledRejection) :
            window.addEventListener("unhandledrejection", unhandledRejection);
        okClickSpy.mockImplementation(() => Promise.reject("test"));

        okButton.click();

        expect(okClickSpy).toHaveBeenCalledTimes(1);
        expect(closeSpy).not.toHaveBeenCalled();

        await Promise.resolve();

        expect(closeSpy).not.toHaveBeenCalled();
    }));

    it("does not close the dialog when the promise returns false if the click handler returns a promise", async function () {
        okClickSpy.mockImplementation(() => Promise.resolve(false));

        okButton.click();

        expect(okClickSpy).toHaveBeenCalledTimes(1);
        expect(closeSpy).not.toHaveBeenCalled();

        await Promise.resolve();

        expect(closeSpy).not.toHaveBeenCalled();
    });
});


//describe("dialogButtonToBS", () => {
//    it("converts dialog button to BS5+ button", async function () {
//        mockBS5PlusWithUndefinedJQuery();
//        const dialogs = await import("./dialogs");
//        let button = dialogs.Dialog(document.createElement("div")).dialogButtonToBS({
//            result: "ok",
//            cssClass: "btn-success",
//            text: "ok",
//            icon: "fa-test"
//        });
//        expect(button != null).toBe(true);
//        expect(button.className).toBe("btn btn-success");
//        let i = button.querySelector("i");
//        expect(i.classList.contains("fa-test")).toBe(true);
//        expect(i.classList.contains("fa")).toBe(true);
//    });
//
//    it("can work without icons", async function () {
//        mockBS5PlusWithUndefinedJQuery();
//        const dialogs = await import("./dialogs");
//        let button = dialogs.dialogButtonToBS({
//            result: "ok",
//            cssClass: "btn-success",
//            text: "ok"
//        });
//        expect(button != null).toBe(true);
//        expect(button.className).toBe("btn btn-success");
//        let i = button.querySelector("i");
//        expect(i).toBeNull();
//    });
//
//    it("returns other icon classes as is", async function () {
//        mockBS5PlusWithUndefinedJQuery();
//        const dialogs = await import("./dialogs");
//        let button = dialogs.dialogButtonToBS({
//            result: "ok",
//            icon: 'xy-some-icon',
//            text: "ok"
//        });
//        expect(button != null).toBe(true);
//        let i = button.querySelector("i");
//        expect(i.className).toBe("xy-some-icon");
//    });
//
//    it("html encodes by default", async function () {
//        const dialogs = (await import("./dialogs"));
//        let button = dialogs.dialogButtonToBS({ text: "<div>x</div>" });
//        expect(button.textContent).toBe("<div>x</div>");
//    });
//
//    it("html encodes when htmlEncode: undefined", async function () {
//        const dialogs = (await import("./dialogs"));
//        let button1 = dialogs.dialogButtonToBS({ text: "<div>x</div>", htmlEncode: undefined });
//        expect(button1.textContent).toBe("<div>x</div>");
//        let button2 = dialogs.dialogButtonToBS({ text: "<div>x</div>", htmlEncode: undefined });
//        expect(button2.textContent).toBe("<div>x</div>");
//    });
//
//    it("can skip htmlencode with htmlEncode: false", async function() {
//        const dialogs = (await import("./dialogs"));
//        let button = dialogs.dialogButtonToBS({ text: "<div>x</div>", htmlEncode: false });
//        expect(button.innerHTML).toBe("<div>x</div>");
//    });
//
//    it("can set button title to hint", async function() {
//        const dialogs = (await import("./dialogs"));
//        let button = dialogs.dialogButtonToBS({ text: "x", hint: "test" });
//        expect(button.getAttribute("title")).toBe("test");
//    });
//});
//
//describe("dialogButtonToUI", () => {
//    it("html encodes by default", async function () {
//        const dialogs = (await import("./dialogs"));
//        let button = dialogs.dialogButtonToUI({ text: "<div>x</div>" });
//        expect(button.text).toBe("&lt;div&gt;x&lt;/div&gt;");
//    });
//
//    it("does not html encode if htmlEncode is false", async function () {
//        const dialogs = (await import("./dialogs"));
//        let button = dialogs.dialogButtonToUI({ text: "<div>x</div>", htmlEncode: false });
//        expect(button.text).toBe("<div>x</div>");
//    });
//
//    it("sets css class", async function () {
//        const dialogs = (await import("./dialogs"));
//        let button = dialogs.dialogButtonToUI({ text: "<div>x</div>", cssClass: "x" });
//        expect(button.cssClass).toBe("x");
//    });
//
//    it("adds the icon", async function () {
//        const dialogs = (await import("./dialogs"));
//        let button = dialogs.dialogButtonToUI({ text: "test",  icon: "x" });
//        expect(button.text).toBe('<i class="x"></i> test');
//    });
//});

describe("Dialog.close", () => {

    it("ignores when element is null or undefined", async function () {
        new Dialog(null).close();
        expect(true).toBe(true);
        new Dialog(undefined).close();
        expect(true).toBe(true);
    });

    it("ignores when dialog element not found", async function () {
        const modal = document.createElement("div");
        modal.classList.add("modal");
        const body = document.createElement("div");
        body.classList.add("modal-body");
        modal.appendChild(body);
        const dlg = Dialog.getInstance(body);
        expect(dlg).toBeTruthy();
        try {
            document.body.appendChild(body);
            dlg.close();
            expect(body.parentElement).toBe(document.body);
        }
        finally {
            body.remove();
        }
    });

    it("ignores when element does not have s-Panel class", async function () {
        let div = document.createElement("div");
        div.className = "test";
        Dialog.getInstance(div)?.close();
        expect(div.classList.contains("test")).toBe(true);
        expect(div.hidden).toBe(false);
    });

    it("ignores when element already has hidden attribute", async function () {
        let div = document.createElement("div");
        div.className = "s-Panel test";
        div.hidden = true;
        Dialog.getInstance(div)?.close();
        expect(div.classList.contains("test")).toBe(true);
        expect(div.hidden).toBe(true);
    });

    it("can close panel via jQuery", async function () {
        const jQuery = mockJQuery({});
        const panel = document.body.appendChild(document.createElement('div'));
        panel.classList.add("s-Panel");
        const body = panel.appendChild(document.createElement("div"));
        body.classList.add("panel-body");
        let closingPanel: any;
        let closedPanel: any;
        const panelBeforeClose = (e: any) => closingPanel = e.target;
        const panelClose = (e: any) => closedPanel = e.target;
        window.addEventListener('panelbeforeclose', panelBeforeClose);
        window.addEventListener('panelclose', panelClose);
        try {
            Dialog.getInstance(jQuery(body)).close();
            expect(panel.hidden).toBe(true);
            expect(closingPanel).toBe(body);
            expect(closedPanel).toBe(body);
        }
        finally {
            window.removeEventListener('panelbeforeclose', panelBeforeClose);
            window.removeEventListener('panelclose', panelClose);
            panel.remove();
        }
    });

    it("can close panel with Undefined jQuery", async function () {
        const panel = document.body.appendChild(document.createElement('div'));
        panel.classList.add("s-Panel");
        const body = panel.appendChild(document.createElement("div"));
        body.classList.add("panel-body");
        let closingPanel: any;
        let closedPanel: any;
        const panelBeforeClose = (e: any) => closingPanel = e.target;
        const panelClose = (e: any) => closedPanel = e.target;
        window.addEventListener('panelbeforeclose', panelBeforeClose);
        window.addEventListener('panelclose', panelClose);
        try {
            Dialog.getInstance(body).close();
            expect(panel.hidden).toBe(true);
            expect(closingPanel).toBe(body);
            expect(closedPanel).toBe(body);
        }
        finally {
            window.removeEventListener('panelbeforeclose', panelBeforeClose);
            window.removeEventListener('panelclose', panelClose);
            panel.remove();
        }
    });

    it("can be cancelled with preventDefault", async function () {
        const panel = document.body.appendChild(document.createElement('div'));
        panel.classList.add("s-Panel");
        const body = panel.appendChild(document.createElement("div"));
        body.classList.add("panel-body");
        try {
            body.addEventListener("panelbeforeclose", e => {
                e.preventDefault();
            });
            Dialog.getInstance(body).close();
            expect(panel.dataset.hiddenby).toBeFalsy();
            expect(panel.hidden).toBe(false);
        }
        finally {
            panel.remove();
        }
    });

    //it("can be cancelled with preventDefault with jQuery", async function () {
    //    let jQuery = mockJQuery({});
    //    let div = document.body.appendChild(document.createElement("div"));
    //    try {
    //        div.classList.add("s-Panel");
    //        jQuery(div).on("panelbeforeclose", (e: Event) => {
    //            e.preventDefault();
    //        });
    //        let dialogs = (await import("./dialogs"));
    //        dialogs.Dialog.getInstance(jQuery(div)).close();
    //        expect(div.dataset.hiddenby).toBeFalsy();
    //        expect(div.hidden).toBe(false);
    //    }
    //    finally {
    //        div.remove();
    //    }
    //});
    //
    //it("removes [data-hiddenby] from other panels that were hidden by this one with jQuery", async function () {
    //    let jQuery = mockJQuery({});
    //    document.body.classList.add(".panels-container");
    //    let div1El = document.body.appendChild(document.createElement("div"));
    //    div1El.classList.add("s-Panel");
    //    div1El.setAttribute("data-hiddenby", "test"); 
    //    let div1 = jQuery(div1El);
    //    let div2El = document.body.appendChild(document.createElement("div"));
    //    div2El.classList.add("s-Panel");
    //    div2El.setAttribute("data-hiddenby", "test2");
    //    let div2 = jQuery(div2El);
    //    let div3El = document.body.appendChild(document.createElement("div"));
    //    div3El.classList.add("s-Panel");
    //    div3El.setAttribute('data-paneluniquename', 'test');
    //    let div3 = jQuery(div3El);
    //    try {
    //        let dialogs = (await import("./dialogs"));
    //        dialogs.Dialog.getInstance(div3).close();
    //        expect(div1.attr("data-hiddenby")).toBeFalsy();
    //        expect(div2.attr("data-hiddenby")).toBeTruthy();
    //        expect(div3.hidden).toBe(true);
    //        expect(div3.attr("data-hiddenby")).toBeFalsy();
    //    }
    //    finally {
    //        div1.remove();
    //        div2.remove();
    //        div3.remove();
    //        document.body.classList.remove("panels-container");
    //    }
    //
    //});
    //
    //it("removes [data-hiddenby] from other panels that were hidden by this one with undefined jQuery", async function () {
    //    mockUndefinedJQuery();
    //    document.body.classList.add(".panels-container");
    //    let div1 = document.body.appendChild(document.createElement("div"));
    //    div1.classList.add("s-Panel");
    //    div1.setAttribute("data-hiddenby", "test");
    //
    //    let div2 = document.body.appendChild(document.createElement("div"));
    //    div2.classList.add("s-Panel");
    //    div2.setAttribute("data-hiddenby", "test2");
    //
    //    let div3 = document.body.appendChild(document.createElement("div"));
    //    div3.classList.add("s-Panel");
    //    div3.setAttribute("data-paneluniquename", "test");
    //
    //    try {
    //        let dialogs = (await import("./dialogs"));
    //        dialogs.Dialog.getInstance(div3).close();
    //        expect(div1.dataset.hiddenby).toBeFalsy();
    //        expect(div2.dataset.hiddenby).toBeTruthy();
    //        expect(div3.hidden).toBe(true);
    //        expect(div3.dataset.hiddenby).toBeFalsy();
    //    }
    //    finally {
    //        div1.remove();
    //        div2.remove();
    //        div3.remove();
    //        document.body.classList.remove("panels-container");
    //    }
    //});
    //
    //it("triggers layout event for elements with .require-layout class where offsetWidth > 0 without jQuery", async function () {
    //    mockUndefinedJQuery();
    //    document.body.classList.add(".panels-container");
    //    let div = document.body.appendChild(document.createElement("div"));
    //    Object.defineProperty(div, "offsetWidth", { value: 1 });
    //    div.classList.add("require-layout");
    //    let layoutCalls = 0;
    //    div.addEventListener("layout", e => layoutCalls++);
    //
    //    let div2 = document.body.appendChild(document.createElement("div"));
    //    div2.classList.add("s-Panel");
    //    div2.setAttribute("data-paneluniquename", "test");
    //
    //    try {
    //        let dialogs = (await import("./dialogs"));
    //        dialogs.Dialog.getInstance(div2).close();
    //        expect(layoutCalls).toBe(1);
    //    }
    //    finally {
    //        div.remove();
    //    }
    //});

    //it("triggers layout event for elements with .require-layout class where offsetHeight > 0 without jQuery", async function () {
    //    mockUndefinedJQuery();
    //    document.body.classList.add(".panels-container");
    //    let div = document.body.appendChild(document.createElement("div"));
    //    Object.defineProperty(div, "offsetHeight", { value: 1 });
    //    div.classList.add("require-layout");
    //    let layoutCalls = 0;
    //    div.addEventListener("layout", e => layoutCalls++);
    //
    //    let div2 = document.body.appendChild(document.createElement("div"));
    //    div2.classList.add("s-Panel");
    //    div2.setAttribute("data-paneluniquename", "test");
    //
    //    try {
    //        let dialogs = (await import("./dialogs"));
    //        dialogs.Dialog.getInstance(div2).close();
    //        expect(layoutCalls).toBe(1);
    //    }
    //    finally {
    //        div.remove();
    //    }
    //});

});

describe("Dialog panels", () => {

    it("can open panel via jQuery", async function () {
        let jQuery = mockJQuery({});

        document.body.classList.add("panels-container");
        const panel1 = document.body.appendChild(<div class="s-Panel"><div class="panel-body 1" /></div>) as HTMLElement;
        const body2 = <div class="panel-body 2" />
        const panel2 = document.body.appendChild(<div class="s-Panel">{body2}</div>) as HTMLElement;

        let openingPanel, openedPanel;
        const panelBeforeOpen = function (e: any) {
            openingPanel = e?.target;
        }
        const panelOpen = function (e: any) {
            openedPanel = e?.target;
        }
        jQuery(window).on('panelbeforeopen', panelBeforeOpen);
        jQuery(window).on('panelopen', panelOpen);

        try {
            Dialog.getInstance(panel2).open();
            expect(openingPanel).toBe(body2);
            expect(openedPanel).toStrictEqual(body2);
            expect(panel1.dataset.hiddenby).toBeTruthy();
            expect(panel2.dataset.paneluniquename).toBe(panel1.dataset.hiddenby);
            expect(panel2.hidden).toBe(false);
            expect(panel2.dataset.hiddenby).toBeFalsy();
        }
        finally {
            jQuery(window).off('panelbeforeopen', panelBeforeOpen);
            jQuery(window).off('panelopen', panelOpen);
            panel1.remove();
            panel2.remove();
        }
    });

    it("can open panel without jQuery", async function () {
        document.body.classList.add("panels-container");
        const panel1 = document.body.appendChild(<div class="s-Panel"><div class="panel-body 1" /></div>) as HTMLElement;
        const body2 = <div class="panel-body 2" />;
        const panel2 = document.body.appendChild(<div class="s-Panel">{body2}</div>) as HTMLElement;

        let openingPanel, openedPanel;
        const panelOpening = function (e: any) {
            openingPanel = e?.target;
        }
        const panelOpened = function (e: any) {
            openedPanel = e?.target;
        }
        window.addEventListener('panelbeforeopen', panelOpening);
        window.addEventListener('panelopen', panelOpened);
        try {
            Dialog.getInstance(panel2).open();
            expect(openingPanel).toBe(body2);
            expect(openedPanel).toBe(body2);
            expect(panel1.dataset.hiddenby).toBeTruthy();
            expect(panel2.dataset.paneluniquename).toBe(panel1.dataset.hiddenby);
            expect(panel2.hidden).toBe(false);
            expect(panel2.dataset.hiddenby).toBeFalsy();
        }
        finally {
            window.removeEventListener('panelbeforeopen', panelOpening);
            window.removeEventListener('panelopen', panelOpened);
            panel1.remove();
            panel2.remove();
        }
    });

    it("hides the backdrop of a modal under it, and lets the page scroll until it closes", function () {
        document.body.classList.add("panels-container");
        const modal = document.body.appendChild(<div class="modal show"><div class="modal-body" /></div>) as HTMLElement;
        const backdrop = document.body.appendChild(<div class="modal-backdrop show" />) as HTMLElement;
        document.body.classList.add("modal-open");
        document.body.style.overflow = "hidden";
        document.body.style.paddingRight = "15px";
        const body2 = <div class="panel-body" /> as HTMLElement;
        const panel = document.body.appendChild(<div class="s-Panel" hidden>{body2}</div>) as HTMLElement;
        try {
            Dialog.getInstance(panel).open();
            expect(modal.dataset.hiddenby).toBeTruthy();
            expect(backdrop.dataset.hiddenby).toBe(panel.dataset.paneluniquename);
            expect(document.body.classList.contains("modal-open")).toBe(false);
            expect(document.body.style.overflow).toBe("");

            Dialog.getInstance(body2).close();
            expect(backdrop.dataset.hiddenby).toBeFalsy();
            expect(modal.dataset.hiddenby).toBeFalsy();
            expect(document.body.classList.contains("modal-open")).toBe(true);
            expect(document.body.style.overflow).toBe("hidden");
            expect(document.body.style.paddingRight).toBe("15px");
        }
        finally {
            modal.remove();
            backdrop.remove();
            panel.remove();
            document.body.classList.remove("modal-open");
            document.body.style.cssText = "";
        }
    });

    it("lets the page scroll over a modal that Bootstrap left without modal-open, e.g. after another modal over it closed", function () {
        document.body.classList.add("panels-container");
        const modal = document.body.appendChild(<div class="modal show"><div class="modal-body" /></div>) as HTMLElement;
        document.body.style.overflow = "hidden";
        const body2 = <div class="panel-body" /> as HTMLElement;
        const panel = document.body.appendChild(<div class="s-Panel" hidden>{body2}</div>) as HTMLElement;
        try {
            Dialog.getInstance(panel).open();
            expect(document.body.style.overflow).toBe("");

            Dialog.getInstance(body2).close();
            expect(document.body.style.overflow).toBe("hidden");
            expect(document.body.classList.contains("modal-open")).toBe(false);
        }
        finally {
            modal.remove();
            panel.remove();
            document.body.style.cssText = "";
        }
    });

    it("leaves the page scrolling when the modal under it closed meanwhile", function () {
        document.body.classList.add("panels-container");
        const modal = document.body.appendChild(<div class="modal show"><div class="modal-body" /></div>) as HTMLElement;
        document.body.classList.add("modal-open");
        const body2 = <div class="panel-body" /> as HTMLElement;
        const panel = document.body.appendChild(<div class="s-Panel" hidden>{body2}</div>) as HTMLElement;
        try {
            Dialog.getInstance(panel).open();
            modal.remove();
            Dialog.getInstance(body2).close();
            expect(document.body.classList.contains("modal-open")).toBe(false);
        }
        finally {
            panel.remove();
            document.body.classList.remove("modal-open");
        }
    });

    it("creates panels when preferPane is true even if jquery ui and bootstrap are both available", () => {
        mockBS5Plus();
        mockJQueryWithUIDialog();
        const dlg = new Dialog({ preferPanel: true });
        dlg.open();
        expect(dlg.getDialogNode().classList.contains("s-Panel")).toBe(true);
        expect(dlg.getContentNode().classList.contains("panel-body")).toBe(true);
    });

    it("creates panels when preferPane is true even if jquery ui is available", () => {
        mockJQueryWithUIDialog();
        const dlg = new Dialog({ preferPanel: true });
        dlg.open();
        expect(dlg.getDialogNode().classList.contains("s-Panel")).toBe(true);
        expect(dlg.getContentNode().classList.contains("panel-body")).toBe(true);
    });


    it("creates panels when preferPane is true even if bootstrap is available", () => {
        mockBS5Plus();
        const dlg = new Dialog({ preferPanel: true });
        dlg.open();
        expect(dlg.getDialogNode().classList.contains("s-Panel")).toBe(true);
        expect(dlg.getContentNode().classList.contains("panel-body")).toBe(true);
    });
});

describe("modal event propagation to modal-body", () => {

    it("installs an event propagation handler for show.bs.modal to modal body as modalbeforeopen event", () => {
        const spy = vi.fn();
        const body = <div class="modal-body" /> as HTMLElement;
        body.addEventListener("modalbeforeopen", spy);
        const modal = document.body.appendChild(<div class="modal">{body}</div>);
        modal.dispatchEvent(new Event("show.bs.modal", { bubbles: true }));
        expect(spy).toHaveBeenCalledTimes(1);
    });

    it("can prevent modal to be shown by calling original event's preventDefault if preventDefault is called on modalbeforeopen ", () => {
        const spy = vi.fn().mockImplementation(e => {
            e.preventDefault();
        });

        const body = <div class="modal-body" /> as HTMLElement;
        body.addEventListener("modalbeforeopen", spy);
        const modal = document.body.appendChild(<div class="modal">{body}</div>);

        const e = new Event("show.bs.modal", { bubbles: true, cancelable: true });
        modal.dispatchEvent(e);
        expect(spy).toHaveBeenCalledTimes(1);
        expect(e.defaultPrevented).toBeTruthy();
    });

    it("can prevent modal from closing by calling original event's preventDefault if preventDefault is called on modalbeforeclose ", () => {
        const spy = vi.fn().mockImplementation(e => {
            e.preventDefault();
        });

        const body = <div class="modal-body" /> as HTMLElement;
        body.addEventListener("modalbeforeclose", spy);
        const modal = document.body.appendChild(<div class="modal">{body}</div>) as HTMLElement;

        const e = new Event("hide.bs.modal", { bubbles: true, cancelable: true });
        modal.dispatchEvent(e);
        expect(spy).toHaveBeenCalledTimes(1);
        expect(e.defaultPrevented).toBeTruthy();
    });

    it("installs an event propagation handler for shown.bs.modal to modal body as modalopen event", () => {
        const spy = vi.fn();
        const body = <div class="modal-body" /> as HTMLElement;
        body.addEventListener("modalopen", spy);
        const modal = document.body.appendChild(<div class="modal">{body}</div>) as HTMLElement;
        modal.dispatchEvent(new Event("shown.bs.modal", { bubbles: true }));
        expect(spy).toHaveBeenCalledTimes(1);
    });

});


describe("Dialog.dispose", () => {
    let bodyEl: HTMLElement;

    beforeEach(() => {
        bodyEl = document.createElement("div");
    });

    afterEach(() => {
        bodyEl = null;
    });

    it("should do nothing if target is not found", () => {
        const dlg = new Dialog();
        (dlg as any).el = null;
        dlg.dispose();
    });

    it("should set private property el to null", () => {
        const dlg = new Dialog();
        dlg.dispose();
        expect(dlg.getDialogNode()).toBe(null);
        expect(dlg.getContentNode()).toBe(null);
        expect(dlg.getEventsNode()).toBe(null);
    });

    it("should use modal instance dispose method if Bootstrap 5+", () => {
        const bootstrap = mockBS5Plus();
        const dlg = new Dialog({ preferBSModal: true, preferPanel: false });
        const modal = bootstrap.Modal.getInstance(dlg.getEventsNode());
        expect(modal).toBeTruthy();
        expect(modal.dispose).not.toHaveBeenCalled();
        dlg.dispose();
        expect(modal.dispose).toHaveBeenCalledTimes(1);
        expect(dlg.getDialogNode()).toBe(null);
        expect(dlg.getContentNode()).toBe(null);
        expect(dlg.getEventsNode()).toBe(null);
    });


    it("should remove panel-body element if s-Panel element is not found", () => {
        const dlg = new Dialog();
        (dlg as any).el = bodyEl;;
        bodyEl.classList.add('panel-body');
        document.body.appendChild(bodyEl);
        dlg.dispose();
        expect(bodyEl.parentNode).toBe(null);
        expect(bodyEl.classList.contains('panel-body')).toBe(false);
        expect((dlg as any).el).toBe(null);
    });

    it("should destroy jQuery UI dialog if target has 'ui-dialog-content' class", () => {
        const dlg = new Dialog();
        (dlg as any).el = bodyEl;
        bodyEl.classList.add("ui-dialog-content");
        document.body.appendChild(bodyEl);
        const destroyMock = vi.fn();
        const dialogMock = vi.fn((method) => {
            if (method == 'destroy')
                destroyMock();
            return this;
        });
        const removeMock = vi.fn();
        const jQueryMock = (window as any).jQuery = vi.fn(() => ({
            dialog: dialogMock,
            remove: removeMock
        }));
        try {
            dlg.dispose();
            expect(jQueryMock).toHaveBeenCalled();
            expect(dialogMock).toHaveBeenCalled();
            expect(destroyMock).toHaveBeenCalled();
            expect(removeMock).toHaveBeenCalled();
            expect(bodyEl.classList.contains('ui-dialog-content')).toBe(false);
        }
        finally {
            delete (window as any).jQuery;
        }
    });

});

describe("Dialog.open", () => {
    it("ignores if panel is disposed", () => {
        const dlg = new Dialog({ preferBSModal: false, preferPanel: true, autoOpen: false });
        dlg.dispose();
        dlg.open();
    });

});

describe("Dialog.onOpen", () => {
    it("ignores if panel is disposed", () => {
        const dlg = new Dialog({ preferBSModal: false, preferPanel: true });
        dlg.dispose();
        const onOpen = vi.fn();
        dlg.onOpen(onOpen);
        expect(onOpen).not.toHaveBeenCalled();
    });

    it("attaches an event handler for panelopen event", () => {
        const dlg = new Dialog({ preferBSModal: false, preferPanel: true });
        try {
            const onOpen1 = vi.fn();
            const onOpen2 = vi.fn();
            dlg.onOpen(onOpen1);
            dlg.onOpen(onOpen2);
            expect(onOpen1).not.toHaveBeenCalled();
            expect(onOpen2).not.toHaveBeenCalled();
            dlg.open();
            expect(onOpen1).toHaveBeenCalledTimes(1);
            expect(onOpen2).toHaveBeenCalledTimes(1);
        }
        finally {
            dlg.dispose();
        }
    });

    it("attaches an event handler for panelbeforeopen event if second argument is true", () => {
        const dlg = new Dialog({ preferBSModal: false, preferPanel: true });
        try {
            const beforeOpen1 = vi.fn();
            const beforeOpen2 = vi.fn();
            dlg.onOpen(beforeOpen1, { before: true });
            dlg.onOpen(beforeOpen2, { before: true });
            expect(beforeOpen1).not.toHaveBeenCalled();
            expect(beforeOpen2).not.toHaveBeenCalled();
            dlg.open();
            expect(beforeOpen1).toHaveBeenCalledTimes(1);
            expect(beforeOpen2).toHaveBeenCalledTimes(1);
        }
        finally {
            dlg.dispose();
        }
    });

    it("can abort opening preventDefault is called in panelbeforeopen", () => {
        const dlg = new Dialog({ preferBSModal: false, preferPanel: true, autoOpen: false });
        try {
            const beforeOpen = vi.fn().mockImplementation((e) => e.preventDefault());
            const afterOpen = vi.fn();
            dlg.onOpen(beforeOpen, { before: true });
            dlg.open();
            expect(beforeOpen).toHaveBeenCalledTimes(1);
            expect(afterOpen).not.toHaveBeenCalled();
            expect(dlg.getDialogNode().hidden).toBe(true);
        }
        finally {
            dlg.dispose();
        }
    });

    it("has oneOff true by default", () => {
        const dlg = new Dialog({ preferBSModal: false, preferPanel: true, autoOpen: false, autoDispose: false });
        try {
            const afterOpen = vi.fn();
            dlg.onOpen(afterOpen);
            dlg.open();
            expect(afterOpen).toHaveBeenCalledTimes(1);
            dlg.close();
            expect(dlg.getDialogNode().hidden).toBe(true);
            expect(afterOpen).toHaveBeenCalledTimes(1);
            dlg.open();
            expect(afterOpen).toHaveBeenCalledTimes(1);
            expect(dlg.getDialogNode().hidden).toBe(false);
        }
        finally {
            dlg.dispose();
        }
    });

    it("is possible to set oneOff to false for after open", () => {
        const dlg = new Dialog({ preferBSModal: false, preferPanel: true, autoOpen: false, autoDispose: false });
        try {
            const afterOpen = vi.fn();
            dlg.onOpen(afterOpen, { oneOff: false });
            dlg.open();
            expect(afterOpen).toHaveBeenCalledTimes(1);
            dlg.close();
            expect(dlg.getDialogNode().hidden).toBe(true);
            expect(afterOpen).toHaveBeenCalledTimes(1);
            dlg.open();
            expect(afterOpen).toHaveBeenCalledTimes(2);
            expect(dlg.getDialogNode().hidden).toBe(false);
        }
        finally {
            dlg.dispose();
        }
    });

    it("has oneOff false by default for beforeOpen", () => {
        const dlg = new Dialog({ preferBSModal: false, preferPanel: true, autoOpen: false, autoDispose: false });
        try {
            const beforeOpen = vi.fn();
            dlg.onOpen(beforeOpen, { before: true });
            dlg.open();
            expect(beforeOpen).toHaveBeenCalledTimes(1);
            dlg.close();
            expect(dlg.getDialogNode().hidden).toBe(true);
            expect(beforeOpen).toHaveBeenCalledTimes(1);
            dlg.open();
            expect(beforeOpen).toHaveBeenCalledTimes(2);
            expect(dlg.getDialogNode().hidden).toBe(false);
        }
        finally {
            dlg.dispose();
        }
    });

    it("is possible to set oneOff to true for beforeOpen", () => {
        const dlg = new Dialog({ preferBSModal: false, preferPanel: true, autoOpen: false, autoDispose: false });
        try {
            const beforeOpen = vi.fn();
            dlg.onOpen(beforeOpen, { before: true, oneOff: true });
            dlg.open();
            expect(beforeOpen).toHaveBeenCalledTimes(1);
            dlg.close();
            expect(dlg.getDialogNode().hidden).toBe(true);
            expect(beforeOpen).toHaveBeenCalledTimes(1);
            dlg.open();
            expect(beforeOpen).toHaveBeenCalledTimes(1);
            expect(dlg.getDialogNode().hidden).toBe(false);
        }
        finally {
            dlg.dispose();
        }
    });
});

describe("Dialog.onClose", () => {
    it("ignores if panel is disposed", () => {
        const dlg = new Dialog({ preferBSModal: false, preferPanel: true });
        dlg.dispose();
        const onClose = vi.fn();
        dlg.onClose(onClose);
        expect(onClose).not.toHaveBeenCalled();
    });

    it("attaches an event handler for panelclose event", () => {
        const dlg = new Dialog({ preferBSModal: false, preferPanel: true });
        try {
            const onClose1 = vi.fn();
            const onClose2 = vi.fn();
            dlg.onClose(onClose1);
            dlg.onClose(onClose2);
            dlg.open();
            expect(onClose1).not.toHaveBeenCalled();
            expect(onClose2).not.toHaveBeenCalled();
            dlg.close();
            expect(onClose1).toHaveBeenCalledTimes(1);
            expect(onClose2).toHaveBeenCalledTimes(1);
        }
        finally {
            dlg.dispose();
        }
    });

    it("attaches an event handler for panelbeforeclose event if second argument.before is true", () => {
        const dlg = new Dialog({ preferBSModal: false, preferPanel: true });
        try {
            const beforeClose1 = vi.fn();
            const beforeClose2 = vi.fn();
            dlg.onClose(beforeClose1, { before: true });
            dlg.onClose(beforeClose2, { before: true });
            dlg.open();
            expect(beforeClose1).not.toHaveBeenCalled();
            expect(beforeClose2).not.toHaveBeenCalled();
            dlg.close();
            expect(beforeClose1).toHaveBeenCalledTimes(1);
            expect(beforeClose2).toHaveBeenCalledTimes(1);
        }
        finally {
            dlg.dispose();
        }
    });

    it("can abort closing preventDefault is called in panelbeforeclose", () => {
        const dlg = new Dialog({ preferBSModal: false, preferPanel: true, autoOpen: false });
        try {
            const beforeClose = vi.fn().mockImplementation((_, e) => e.preventDefault());
            const afterClose = vi.fn();
            dlg.open();
            dlg.onClose(beforeClose, { before: true });
            dlg.close();
            expect(beforeClose).toHaveBeenCalledTimes(1);
            expect(afterClose).not.toHaveBeenCalled();
            expect(dlg.getDialogNode().hidden).toBe(false);
        }
        finally {
            dlg.dispose();
        }
    });

    it("has oneOff true by default", () => {
        const dlg = new Dialog({ preferBSModal: false, preferPanel: true, autoOpen: false, autoDispose: false });
        try {
            const afterClose = vi.fn();
            dlg.onClose(afterClose);
            dlg.open();
            dlg.close();
            expect(afterClose).toHaveBeenCalledTimes(1);
            expect(dlg.getDialogNode().hidden).toBe(true);
            expect(afterClose).toHaveBeenCalledTimes(1);
            dlg.open();
            dlg.close();
            expect(afterClose).toHaveBeenCalledTimes(1);
            expect(dlg.getDialogNode().hidden).toBe(true);
        }
        finally {
            dlg.dispose();
        }
    });

    it("is possible to set oneOff to false for after open", () => {
        const dlg = new Dialog({ preferBSModal: false, preferPanel: true, autoOpen: false, autoDispose: false });
        try {
            const afterClose = vi.fn();
            dlg.onOpen(afterClose, { oneOff: false });
            dlg.open();
            expect(afterClose).toHaveBeenCalledTimes(1);
            dlg.close();
            expect(dlg.getDialogNode().hidden).toBe(true);
            expect(afterClose).toHaveBeenCalledTimes(1);
            dlg.open();
            expect(afterClose).toHaveBeenCalledTimes(2);
            expect(dlg.getDialogNode().hidden).toBe(false);
        }
        finally {
            dlg.dispose();
        }
    });

    it("has oneOff false by default for beforeClose", () => {
        const dlg = new Dialog({ preferBSModal: false, preferPanel: true, autoOpen: false, autoDispose: false });
        try {
            const beforeClose = vi.fn();
            dlg.onOpen(beforeClose, { before: true });
            dlg.open();
            expect(beforeClose).toHaveBeenCalledTimes(1);
            dlg.close();
            expect(dlg.getDialogNode().hidden).toBe(true);
            expect(beforeClose).toHaveBeenCalledTimes(1);
            dlg.open();
            expect(beforeClose).toHaveBeenCalledTimes(2);
            expect(dlg.getDialogNode().hidden).toBe(false);
        }
        finally {
            dlg.dispose();
        }
    });

    it("is possible to set oneOff to true for beforeClose", () => {
        const dlg = new Dialog({ preferBSModal: false, preferPanel: true, autoOpen: false, autoDispose: false });
        try {
            const beforeClose = vi.fn();
            dlg.onOpen(beforeClose, { before: true, oneOff: true });
            dlg.open();
            dlg.close();
            expect(beforeClose).toHaveBeenCalledTimes(1);
            expect(dlg.getDialogNode().hidden).toBe(true);
            dlg.open();
            dlg.close();
            expect(beforeClose).toHaveBeenCalledTimes(1);
            expect(dlg.getDialogNode().hidden).toBe(true);
        }
        finally {
            dlg.dispose();
        }
    });
});


describe("Static Dialog.onClose", () => {
    let el: HTMLElement;

    beforeEach(() => {
        el = document.createElement("div");
        document.body.append(el);
    });

    afterEach(() => {
        el.remove();
    });

    it("attaches an event handler for panelclose event", () => {
        const onClose1 = vi.fn();
        const onClose2 = vi.fn();
        Dialog.onClose(el, onClose1);
        Dialog.onClose(el, onClose2);
        expect(onClose1).not.toHaveBeenCalled();
        expect(onClose2).not.toHaveBeenCalled();
        el.dispatchEvent(new Event("panelclose"));
        expect(onClose1).toHaveBeenCalledTimes(1);
        expect(onClose2).toHaveBeenCalledTimes(1);
        el.dispatchEvent(new Event("panelclose"));
        expect(onClose1).toHaveBeenCalledTimes(1);
        expect(onClose2).toHaveBeenCalledTimes(1);
    });

    it("attaches an event handler for dialogclose event", () => {
        const onClose1 = vi.fn();
        const onClose2 = vi.fn();
        Dialog.onClose(el, onClose1);
        Dialog.onClose(el, onClose2);
        expect(onClose1).not.toHaveBeenCalled();
        expect(onClose2).not.toHaveBeenCalled();
        el.dispatchEvent(new Event("dialogclose"));
        expect(onClose1).toHaveBeenCalledTimes(1);
        expect(onClose2).toHaveBeenCalledTimes(1);
        el.dispatchEvent(new Event("dialogclose"));
        expect(onClose1).toHaveBeenCalledTimes(1);
        expect(onClose2).toHaveBeenCalledTimes(1);
    });

    it("attaches an event handler for modalclose event", () => {
        const onClose1 = vi.fn();
        const onClose2 = vi.fn();
        Dialog.onClose(el, onClose1);
        Dialog.onClose(el, onClose2);
        expect(onClose1).not.toHaveBeenCalled();
        expect(onClose2).not.toHaveBeenCalled();
        // there is no modalclose event in bootstrap, we simulate it on modal body
        el.dispatchEvent(new Event("modalclose"));
        expect(onClose1).toHaveBeenCalledTimes(1);
        expect(onClose2).toHaveBeenCalledTimes(1);
        el.dispatchEvent(new Event("modalclose"));
        expect(onClose1).toHaveBeenCalledTimes(1);
        expect(onClose2).toHaveBeenCalledTimes(1);
    });

    it("calls onClose method of the dialog instance if available", () => {
        const onClose = vi.fn();
        const dlg = new Dialog({ element: el, autoOpen: true });
        Dialog.onClose(el, onClose);
        expect(onClose).not.toHaveBeenCalled();
        dlg.close();
        expect(onClose).toHaveBeenCalledTimes(1);
        el.dispatchEvent(new Event("dialogclose"));
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});

describe("Dialog.title", () => {
    it("sets the title of the dialog", () => {
        const dlg = new Dialog({ preferPanel: true });
        dlg.title("test");
        expect(dlg.getHeaderNode().querySelector(".panel-titlebar-text")?.textContent).toBe("test");
    });
});

describe("okDialogButton", () => {
    it("should return a dialog button with 'OK' text", () => {
        const button = okDialogButton();
        expect(button.result).toBe("ok");
        expect(button.text).toBe("OK");
        expect(button.cssClass).toBe("btn-info");
    });

    it("should return a dialog button with the specified options", () => {
        const click = vi.fn();
        const button = okDialogButton({ text: "Confirm", cssClass: "btn-primary", result: "test", click });
        expect(button.text).toBe("Confirm");
        expect(button.cssClass).toBe("btn-primary");
        expect(button.result).toBe("test");
        expect(button.click).toBe(click);
    });
});

describe("yesDialogButton", () => {
    it("should return a dialog button with 'Yes' text", () => {
        const button = yesDialogButton();
        expect(button.result).toBe("yes");
        expect(button.text).toBe("Yes");
        expect(button.cssClass).toBe("btn-primary");
    });

    it("should return a dialog button with the specified options", () => {
        const click = vi.fn();
        const button = yesDialogButton({ text: "Agree", cssClass: "btn-success", result: "test", click });
        expect(button.text).toBe("Agree");
        expect(button.cssClass).toBe("btn-success");
        expect(button.result).toBe("test");
        expect(button.click).toBe(click);
    });
});

describe("noDialogButton", () => {
    it("should return a dialog button with 'No' text", () => {
        const button = noDialogButton();
        expect(button.result).toBe("no");
        expect(button.text).toBe("No");
        expect(button.cssClass).toBe("btn-default");
    });

    it("should return a dialog button with the specified options", () => {
        const click = vi.fn();
        const button = noDialogButton({ text: "Disagree", cssClass: "btn-danger", result: "test", click });
        expect(button.text).toBe("Disagree");
        expect(button.cssClass).toBe("btn-danger");
        expect(button.result).toBe("test");
        expect(button.click).toBe(click);
    });
});

describe("cancelDialogButton", () => {
    it("should return a dialog button with 'Cancel' text", () => {
        const button = cancelDialogButton();
        expect(button.result).toBe("cancel");
        expect(button.text).toBe("Cancel");
        expect(button.cssClass).toBe("btn-default");
    });

    it("should return a dialog button with the specified options", () => {
        const click = vi.fn();
        const button = cancelDialogButton({ text: "Abort", cssClass: "btn-secondary", result: "test", click });
        expect(button.text).toBe("Abort");
        expect(button.cssClass).toBe("btn-secondary");
        expect(button.result).toBe("test");
        expect(button.click).toBe(click);
    });
});

describe("focus after a message is closed", () => {
    const shown = (dialog: Partial<Dialog>) =>
        dialog.getEventsNode().dispatchEvent(new Event("shown.bs.modal", { bubbles: true }));
    const closed = (dialog: Partial<Dialog>) =>
        dialog.getEventsNode().dispatchEvent(new Event("hidden.bs.modal", { bubbles: true }));
    let panel: HTMLElement, input: HTMLInputElement;

    beforeEach(() => {
        mockBS5Plus();
        panel = document.body.appendChild(<div class="s-Panel" tabindex={-1}><input /></div> as HTMLElement);
        input = panel.querySelector("input");
        input.focus();
    });

    afterEach(() => {
        panel.remove();
    });

    it("returns to the element that had it", () => {
        for (const show of [alertDialog, informationDialog, successDialog, warningDialog,
            (msg: string) => confirmDialog(msg, vi.fn()), (msg: string) => iframeDialog({ html: msg })]) {
            const dialog = (show as any)("hello") as Dialog;
            shown(dialog);
            (dialog.getDialogNode().querySelector("button") as HTMLElement).focus();
            expect(document.activeElement).not.toBe(input);
            closed(dialog);
            expect(document.activeElement).toBe(input);
            dialog.dispose();
        }
    });

    it("returns to the dialog of the element when the element can't have it any more", () => {
        for (const change of [() => { input.disabled = true; }, () => { input.remove(); }]) {
            input.focus();
            const dialog = alertDialog("hello");
            shown(dialog);
            change();
            closed(dialog);
            expect(document.activeElement).toBe(panel);
            dialog.dispose();
            input.disabled = false;
        }
    });

    it("stays where the handlers of the message put it", () => {
        const other = panel.appendChild(<input /> as HTMLInputElement);
        const dialog = alertDialog("hello", { onClose: () => other.focus() });
        shown(dialog);
        closed(dialog);
        expect(document.activeElement).toBe(other);
        dialog.dispose();
    });

    it("returns after the last one of the messages that open each other", () => {
        let second: Partial<Dialog>;
        const first = alertDialog("first", { onClose: () => { second = alertDialog("second"); second.getDialogNode().classList.add("show"); } });
        shown(first);
        closed(first);
        expect(document.activeElement).not.toBe(input);
        shown(second);
        closed(second);
        expect(document.activeElement).toBe(input);
        first.dispose();
        second.dispose();
    });

    it("goes to the dialog below when nothing had it, e.g. after an item of a menu is clicked", () => {
        const below = new Dialog({ element: el => el.append(<input />), autoDispose: false });
        below.getDialogNode().classList.add("show");
        // there is no layout in the test environment, which tells what is visible
        vi.spyOn(below.getDialogNode(), "offsetWidth", "get").mockReturnValue(100);
        input.blur();
        expect(document.activeElement).toBe(document.body);
        const dialog = alertDialog("hello");
        shown(dialog);
        closed(dialog);
        expect(document.activeElement).toBe(below.getDialogNode());
        dialog.dispose();
        below.dispose();
    });

    it("is left alone when nothing had it and no dialog is open", () => {
        input.blur();
        const dialog = alertDialog("hello");
        shown(dialog);
        closed(dialog);
        expect(document.activeElement).toBe(document.body);
        dialog.dispose();
    });
});

describe("default button of a dialog", () => {
    const footerButtons = (dialog: Partial<Dialog>) =>
        Array.from(dialog.getFooterNode().querySelectorAll<HTMLButtonElement>("button"));
    const defaults = (dialog: Partial<Dialog>) => footerButtons(dialog).filter(x => x.dataset.dialogDefault === "true").map(x => x.textContent);
    const shown = (dialog: Partial<Dialog>) =>
        dialog.getEventsNode().dispatchEvent(new Event("shown.bs.modal", { bubbles: true }));

    beforeEach(() => {
        mockBS5Plus();
    });

    it("is the only button of a message, which has the focus when it is shown", () => {
        for (const show of [alertDialog, informationDialog, successDialog, warningDialog]) {
            const dialog = (show as any)("hello");
            const [ok] = footerButtons(dialog);
            expect(ok.dataset.dialogDefault).toBe("true");
            expect(document.activeElement).not.toBe(ok);
            shown(dialog);
            expect(document.activeElement).toBe(ok);
            dialog.dispose();
        }
    });

    it("is Yes for a confirmation, so that Enter confirms", () => {
        const dialog = confirmDialog("Continue?", vi.fn(), { cancelButton: true });
        expect(footerButtons(dialog).length).toBe(3);
        expect(defaults(dialog).length).toBe(1);
        shown(dialog);
        expect(document.activeElement).toBe(footerButtons(dialog)[0]);
        expect((document.activeElement as HTMLElement).classList.contains("btn-primary")).toBe(true);
    });

    it("is the one a confirmation of something that can't be undone asks for", () => {
        const no = confirmDialog("Delete?", vi.fn(), { defaultButton: "no" });
        shown(no);
        expect(document.activeElement).toBe(footerButtons(no)[1]);
        expect(defaults(no).length).toBe(1);
        no.dispose();

        const cancel = confirmDialog("Delete?", vi.fn(), { defaultButton: "cancel", cancelButton: true });
        shown(cancel);
        expect(document.activeElement).toBe(footerButtons(cancel)[2]);
        cancel.dispose();

        // there is no cancel button to have it
        const fallback = confirmDialog("Delete?", vi.fn(), { defaultButton: "cancel" });
        shown(fallback);
        expect(document.activeElement).toBe(footerButtons(fallback)[1]);
    });

    it("is the one the buttons of a message tell, or none when they tell so", () => {
        const second = alertDialog("hello", { buttons: [okDialogButton(), cancelDialogButton({ default: true })] });
        shown(second);
        expect(document.activeElement).toBe(footerButtons(second)[1]);
        second.dispose();

        const none = alertDialog("hello", { buttons: [okDialogButton({ default: false }), cancelDialogButton()] });
        expect(defaults(none)).toEqual([]);
        const before = document.activeElement;
        shown(none);
        expect(document.activeElement).toBe(before);
    });

    it("is not set for the buttons of other dialogs unless they tell it", () => {
        const plain = new Dialog({ buttons: [okDialogButton(), cancelDialogButton()] });
        expect(defaults(plain)).toEqual([]);
        plain.dispose();

        const told = new Dialog({ buttons: [okDialogButton({ default: true }), cancelDialogButton()] });
        shown(told);
        expect(document.activeElement).toBe(footerButtons(told)[0]);
    });

    it("leaves the focus in something of the dialog that is typed in", () => {
        const input = document.createElement("input");
        const dialog = new Dialog({
            buttons: [okDialogButton({ default: true })],
            element: el => el.append(input)
        });
        input.focus();
        expect(document.activeElement).toBe(input);
        shown(dialog);
        expect(document.activeElement).toBe(input);
    });
});
