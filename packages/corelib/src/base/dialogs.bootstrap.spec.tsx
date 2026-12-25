// these run with the real Bootstrap, as they are about what it does while a modal opens and closes. It is a dependency of the
// assets package, whose own copy is only there after a build.
import bootstrapLib from "../../../assets/node_modules/bootstrap/dist/js/bootstrap.bundle.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { alertDialog, confirmDialog, Dialog, informationDialog, okDialogButton } from "./dialogs";
import { serviceCall } from "./services";

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** Bootstrap reads how long the animations take from the CSS, which there is none of here. */
let fadeStyle: HTMLStyleElement;

beforeEach(() => {
    (globalThis as any).bootstrap = bootstrapLib;
    fadeStyle = document.head.appendChild(document.createElement("style"));
    fadeStyle.textContent = ".fade, .fade .modal-dialog { transition-duration: 0.05s; }";
});

afterEach(() => {
    document.querySelectorAll<HTMLElement>(".modal").forEach(x => Dialog.getInstance(x)?.dispose());
    delete (globalThis as any).bootstrap;
    fadeStyle.remove();
    document.body.replaceChildren();
    vi.unstubAllGlobals();
});

const button = (text = ".modal-footer .btn") => document.querySelector<HTMLElement>(text);

describe("Dialog with Bootstrap", () => {
    it("runs a button of a message once when it is clicked twice", async () => {
        const onYes = vi.fn();
        const onClose = vi.fn();
        confirmDialog("Delete?", onYes, { onClose });
        await wait(100);
        button().click();
        button().click();
        await wait(150);
        expect(onYes).toHaveBeenCalledOnce();
        expect(onClose).toHaveBeenCalledOnce();
        expect(onClose.mock.calls[0][0]).toBe("yes");
        expect(document.querySelector(".modal")).toBeNull();
    });

    it("doesn't run the other button of a message that is closing", async () => {
        const onYes = vi.fn();
        const onNo = vi.fn();
        confirmDialog("Delete?", onYes, { onNo });
        await wait(100);
        button(".modal-footer .btn-danger").click();
        button().click();
        await wait(150);
        expect(onNo).toHaveBeenCalledOnce();
        expect(onYes).not.toHaveBeenCalled();
    });

    it("closes a message that is closed while it opens", async () => {
        const onClose = vi.fn();
        const dialog = informationDialog("Saved", null, { onClose });
        dialog.close("mine");
        await vi.waitFor(() => expect(document.querySelector(".modal")).toBeNull(), 3000);
        expect(onClose).toHaveBeenCalledOnce();
        expect(onClose.mock.calls[0][0]).toBe("mine");
        expect(document.querySelector(".modal")).toBeNull();
    });

    it("runs a button once when it is clicked twice while the message opens", async () => {
        const onYes = vi.fn();
        confirmDialog("Delete?", onYes);
        button().click();
        button().click();
        await vi.waitFor(() => expect(document.querySelector(".modal")).toBeNull(), 3000);
        expect(onYes).toHaveBeenCalledOnce();
        expect(document.querySelector(".modal")).toBeNull();
    });

    it("has no result when the close button closes it after a button was refused", async () => {
        const onClose = vi.fn();
        let refuse = true;
        const dialog = new Dialog({ buttons: [okDialogButton()], onClose });
        dialog.onClose((_, e) => refuse && e.preventDefault(), { before: true });
        button().click();
        expect(document.querySelector(".modal.show")).not.toBeNull();
        expect(dialog.result ?? null).toBeNull();
        refuse = false;
        button(".btn-close").click();
        await wait(20);
        expect(onClose).toHaveBeenCalledOnce();
        expect(onClose.mock.calls[0][0] ?? null).toBeNull();
    });

    it("doesn't have the result of the last time when it is opened again", async () => {
        const results: string[] = [];
        const dialog = new Dialog({ autoDispose: false, buttons: [okDialogButton()] });
        dialog.onClose(x => { results.push(x ?? null); }, { oneOff: false });
        button().click();
        await wait(20);
        dialog.open();
        button(".btn-close").click();
        await wait(20);
        expect(results).toEqual(["ok", null]);

        // its buttons work again, too
        dialog.open();
        button().click();
        expect(results).toEqual(["ok", null, "ok"]);
        dialog.dispose();
    });

    it("lets the page scroll again when an open one is disposed", () => {
        const first = new Dialog({});
        const second = new Dialog({});
        expect(document.body.style.overflow).toBe("hidden");
        second.dispose();
        expect(document.body.style.overflow).toBe("hidden");
        first.dispose();
        expect(document.body.style.overflow).toBe("");
        expect(document.body.classList.contains("modal-open")).toBe(false);
    });

    it("sends one request when Enter is pressed twice", async () => {
        const fetchSpy = vi.fn(() => new Promise(() => { }));
        vi.stubGlobal("fetch", fetchSpy);
        confirmDialog("Delete?", () => { serviceCall({ url: "/delete", request: {}, blockUI: false }); });
        await wait(100);
        // the browser clicks the focused button for each Enter
        expect(document.activeElement).toBe(button());
        (document.activeElement as HTMLElement).click();
        await wait(20);
        button()?.click();
        expect(fetchSpy).toHaveBeenCalledOnce();
    });
});

describe("Dialog button with a promise", () => {
    it("ignores a double click while it waits, but not a later click", async () => {
        let time = 1000;
        const now = vi.spyOn(Date, "now").mockImplementation(() => time);
        try {
            // this one never ends, e.g. as a question that it asks is closed without an answer
            const click = vi.fn(() => new Promise<void>(() => { }));
            new Dialog({ buttons: [okDialogButton({ click })] });
            button().click();
            button().click();
            expect(click).toHaveBeenCalledOnce();
            time += 600;
            button().click();
            expect(click).toHaveBeenCalledTimes(2);
        }
        finally {
            now.mockRestore();
        }
    });
});

describe("Dialog panels", () => {
    it("tells the result only once, and no result as empty", () => {
        const results: string[] = [];
        const dialog = new Dialog({ preferPanel: true, autoDispose: false });
        dialog.onClose(x => { results.push(x ?? null); }, { oneOff: false });
        dialog.close();
        dialog.open();
        dialog.close("yes");
        dialog.open();
        document.querySelector<HTMLElement>(".panel-titlebar-close").click();
        expect(results).toEqual([null, "yes", null]);
        dialog.dispose();
    });

    it("doesn't close the outer one with a panel inside it", () => {
        const events: string[] = [];
        const outer = document.createElement("div");
        const inner = outer.appendChild(document.createElement("div"));
        Dialog.onClose(outer, () => events.push("static"));
        const outerDialog = new Dialog({ preferPanel: true, element: outer, autoDispose: false, onClose: () => events.push("outer") });
        const innerDialog = new Dialog({ preferPanel: true, element: inner, autoDispose: false, onClose: () => events.push("inner") });
        innerDialog.close();
        expect(events).toEqual(["inner"]);
        outerDialog.close();
        expect(events.sort()).toEqual(["inner", "outer", "static"]);
        outerDialog.dispose();
    });
});

describe("alertDialog", () => {
    it("shows an apostrophe of a translation as it is", async () => {
        const { addLocalText } = await import("./localtext");
        addLocalText({ "Dialogs.AlertTitle": "L'alerte & co", "Dialogs.OkButton": "D'accord" });
        try {
            alertDialog("x");
            expect(document.querySelector(".modal-title").textContent).toBe("L'alerte & co");
            expect(button().textContent).toBe("D'accord");
        }
        finally {
            addLocalText({ "Dialogs.AlertTitle": "Alert", "Dialogs.OkButton": "OK" });
        }
    });

    it("ignores a double click also for a button without a result", async () => {
        const click = vi.fn(() => new Promise<void>(() => { }));
        new Dialog({ buttons: [{ text: "Run", click }] });
        button().click();
        button().click();
        expect(click).toHaveBeenCalledOnce();
    });

    it("doesn't let the late answer of an earlier click end the wait for the last one", async () => {
        let time = 1000;
        const now = vi.spyOn(Date, "now").mockImplementation(() => time);
        try {
            const answers: ((x: any) => void)[] = [];
            const click = vi.fn(() => new Promise<any>(resolve => answers.push(resolve)));
            new Dialog({ buttons: [okDialogButton({ click })] });
            button().click();
            time += 600;
            button().click();
            answers[0](false);
            await Promise.resolve();
            await Promise.resolve();
            button().click();
            expect(click).toHaveBeenCalledTimes(2);
        }
        finally {
            now.mockRestore();
        }
    });

    it("keeps its result when it is opened again while it still closes", async () => {
        const onClose = vi.fn();
        const dialog = new Dialog({ autoDispose: false, fade: true, buttons: [okDialogButton()], onClose });
        await wait(100);
        button().click();
        dialog.open();
        await wait(150);
        expect(onClose).toHaveBeenCalledOnce();
        expect(onClose.mock.calls[0][0]).toBe("ok");
        dialog.dispose();
    });
});
