import { DialogTypeRegistry } from "@serenity-is/corelib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openEntityLink, selectDialogTab } from "../../Modules/EntityLinks/EntityLinks";

const tab = (key: string, active = false) => `<li><a class="nav-link${active ? " active" : ""}" data-tabkey="${key}" href="#${key}">${key}</a></li>`;
let dialog: { domNode: HTMLElement, loadByIdAndOpenDialog: (id: any, asPanel: boolean, callback: () => void) => void };
let clicked: string[];

const activate = (link: Element) => link.closest("ul").querySelectorAll("a").forEach(x => x.classList.toggle("active", x === link));

beforeEach(() => {
    vi.useFakeTimers();
    clicked = [];
    const domNode = document.body.appendChild(document.createElement("div"));
    domNode.innerHTML = `<form><div class="s-PropertyGrid"><ul class="nav nav-underline property-tabs">${tab("General", true)}</ul></div></form>`;
    domNode.addEventListener("click", e => {
        const link = e.target as HTMLElement;
        clicked.push(link.dataset.tabkey);
        activate(link);
    });
    dialog = { domNode, loadByIdAndOpenDialog: vi.fn() };
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

describe("selectDialogTab", () => {
    it("selects a tab that is there", () => {
        dialog.domNode.querySelector("ul").insertAdjacentHTML("beforeend", tab("Notes"));
        selectDialogTab(dialog, "Notes");
        vi.advanceTimersByTime(1000);
        expect(clicked).toEqual(["Notes"]);
        selectDialogTab(dialog, "Notes");
        expect(clicked).toEqual(["Notes"]);
    });

    it("keeps the tab when the dialog selects its first one as it opens", () => {
        dialog.domNode.querySelector("ul").insertAdjacentHTML("beforeend", tab("Notes"));
        let opened: () => void;
        (dialog as any).onOpen = (handler: () => void) => { opened = handler; };
        const open = () => activate(dialog.domNode.querySelector("a"));

        selectDialogTab(dialog, "Notes");
        open();
        vi.advanceTimersByTime(1);
        expect(dialog.domNode.querySelector("a.active").textContent).toBe("Notes");

        // one that opens with an animation
        open();
        opened();
        expect(dialog.domNode.querySelector("a.active").textContent).toBe("Notes");
    });

    it("waits for a tab that is added later", () => {
        selectDialogTab(dialog, "Notes");
        vi.advanceTimersByTime(300);
        expect(clicked).toEqual([]);
        dialog.domNode.querySelector("ul").insertAdjacentHTML("beforeend", tab("Notes"));
        vi.advanceTimersByTime(1000);
        expect(clicked).toEqual(["Notes"]);
    });

    it("gives up when there is no such tab, or the dialog is destroyed", () => {
        selectDialogTab(dialog, "None");
        vi.advanceTimersByTime(10000);
        expect(vi.getTimerCount()).toBe(0);
        selectDialogTab(dialog, "None");
        dialog.domNode = null;
        vi.advanceTimersByTime(100);
        expect(vi.getTimerCount()).toBe(0);
        expect(clicked).toEqual([]);
    });
});

describe("openEntityLink", () => {
    it("selects the tab of the link after the record is loaded", async () => {
        dialog.domNode.querySelector("ul").insertAdjacentHTML("beforeend", tab("Notes"));
        vi.spyOn(DialogTypeRegistry, "isAvailable").mockReturnValue(true);
        vi.spyOn(DialogTypeRegistry, "tryGetOrLoad").mockReturnValue(Promise.resolve(function () { return dialog; }) as any);
        expect(await openEntityLink({ DialogType: "Order", DialogId: "5", DialogTab: "Notes" })).toBe(dialog);
        const [id, , callback] = vi.mocked(dialog.loadByIdAndOpenDialog).mock.calls[0];
        expect(id).toBe("5");
        expect(clicked).toEqual([]);
        callback();
        expect(clicked).toEqual(["Notes"]);
    });
});
