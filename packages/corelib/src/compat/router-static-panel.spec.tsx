import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Fluent, getWindowHistory, getWindowLocation } from "../base";
import { Attributes } from "../types/attributes";
import { BaseDialog } from "../ui/dialogs/basedialog";
import { Router } from "./router";

class PageDialog extends BaseDialog<{}> {
    static override[Symbol.typeInfo] = this.registerClass("Test.RouterStaticPanel.PageDialog", [Attributes.staticPanel]);
    protected override renderContents() { return <div id={this.idPrefix + "List"}><input type="text" /></div>; }
}

class PanelDialog extends BaseDialog<{}> {
    static override[Symbol.typeInfo] = this.registerClass("Test.RouterStaticPanel.PanelDialog", [Attributes.panel]);
}

const hash = () => getWindowLocation().hash;
const isOpen = (dlg: BaseDialog<any>) => !dlg.domNode.closest<HTMLElement>(".s-Panel").hidden;

function open<TDialog extends BaseDialog<any>>(type: new (props: {}) => TDialog): TDialog {
    const dlg = new type({});
    dialogs.push(dlg);
    dlg.dialogOpen();
    return dlg;
}

const dialogs: BaseDialog<any>[] = [];

beforeEach(() => {
    // the router looks for the dialogs that are visible, and nothing has a size in jsdom
    const size = function (this: HTMLElement) { return this.closest("[hidden]") ? 0 : 10; };
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(size);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(size);
    getWindowHistory().replaceState(null, "", getWindowLocation().pathname);
});

afterEach(() => {
    dialogs.splice(0).forEach(x => x.domNode && x.destroy());
    getWindowHistory().replaceState(null, "", getWindowLocation().pathname);
    document.body.replaceChildren();
    vi.restoreAllMocks();
});

describe("ClassicRouter with static panels", () => {
    it("is not a step of the history when the page opens it, and stays open when the route changes", () => {
        const push = vi.spyOn(getWindowHistory(), "pushState");
        const page = open(PageDialog);
        expect(isOpen(page)).toBe(true);
        expect(hash()).toBe("");
        expect(push).not.toHaveBeenCalled();

        Router.resolve("");
        expect(isOpen(page)).toBe(true);
    });

    it("leaves the panels that can be closed as they were", () => {
        const panel = open(PanelDialog);
        expect(hash()).toMatch(/^#!/);
        Router.resolve("");
        expect(isOpen(panel)).toBe(false);
    });

    it("closes only the dialog over it when the user goes back", () => {
        const page = open(PageDialog);
        const panel = open(PanelDialog);
        expect(hash()).toMatch(/^#![0-9a-z]+$/);
        Router.resolve("");
        expect(isOpen(panel)).toBe(false);
        expect(isOpen(page)).toBe(true);
    });

    it("is still a step when it is opened with a route, e.g. for a record of a grid", () => {
        const grid = document.body.appendChild(<div id="TestGrid" /> as HTMLElement);
        const dlg = new PageDialog({});
        dialogs.push(dlg);
        Router.dialog(grid, dlg.domNode, () => "edit/5");
        dlg.dialogOpen();
        expect(hash()).toBe("#TestGrid@edit/5");
        Router.resolve("");
        expect(isOpen(dlg)).toBe(false);
    });

    it("gives the full id of what is in it to the route of a dialog that it opens, which finds it after a refresh", () => {
        const page = open(PageDialog);
        const list = document.getElementById(page["idPrefix"] + "List");
        const dlg = new PanelDialog({});
        dialogs.push(dlg);
        Router.dialog(list, dlg.domNode, () => "new");
        dlg.dialogOpen();
        const route = hash().substring(1);
        expect(route).toBe(list.id + "@new");

        Router.resolve("");
        expect(isOpen(dlg)).toBe(false);

        const handler = vi.fn();
        Fluent.on(list, "handleroute", handler);
        expect(Router.resolve(route)).toBe("calledhandler");
        expect(handler).toHaveBeenCalledTimes(1);
    });
});
