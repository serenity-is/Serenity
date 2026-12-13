import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Fluent, type PropertyItemsData } from "../../base";
import { Widget } from "../widgets/widget";
import { DialogAddons, type DialogAddon } from "./dialogaddons";
import { EntityDialog } from "./entitydialog";

class TextEditor extends Widget<any> {
    static override[Symbol.typeInfo] = this.registerClass("DialogAddonsTest.TextEditor");
    static override createDefaultElement() { return document.createElement("input"); }
    get value() { return (this.domNode as HTMLInputElement).value; }
    set value(v: string) { (this.domNode as HTMLInputElement).value = v ?? ""; }
}

function items(withTabs: boolean): PropertyItemsData {
    return {
        items: [
            { name: "OrderID", editorType: TextEditor, tab: withTabs ? "General" : undefined },
            { name: "CustomerID", editorType: TextEditor, tab: withTabs ? "General" : undefined }
        ],
        additionalItems: []
    };
}

// the entity types are "Tabbed.Order" and "Plain.Order", as the root namespace is left out
class TabbedDialog extends EntityDialog<any, any> {
    static override[Symbol.typeInfo] = this.registerClass("DialogAddonsTest.Tabbed.OrderDialog");
    protected override getIdProperty() { return "OrderID"; }
    protected override getPropertyItemsData() { return items(true); }
}

class PlainDialog extends EntityDialog<any, any> {
    static override[Symbol.typeInfo] = this.registerClass("DialogAddonsTest.Plain.OrderDialog");
    protected override getIdProperty() { return "OrderID"; }
    protected override getPropertyItemsData() { return items(false); }
}

/** A dialog with tabs in its template, whose form is in one of them. */
class TemplateTabsDialog extends EntityDialog<any, any> {
    static override[Symbol.typeInfo] = this.registerClass("DialogAddonsTest.Template.OrderDialog");
    protected override getIdProperty() { return "OrderID"; }
    protected override getPropertyItemsData() { return items(false); }
    protected override renderContents(): any {
        const id = this.useIdPrefix();
        return <div id={id.Tabs}>
            <ul>
                <li><a href={"#" + id.TabInfo}>Info</a></li>
                <li><a href={"#" + id.TabLines}>Lines</a></li>
            </ul>
            <div id={id.TabInfo} class="tab-pane">
                <div id={id.Toolbar} />
                <form id={id.Form}><div id={id.PropertyGrid} /></form>
            </div>
            <div id={id.TabLines} class="tab-pane" />
        </div>;
    }
}

let addons: Record<string, DialogAddon[]>;
let extra: Record<string, DialogAddon[]>;
const factory = vi.fn();
const update = vi.fn();
const destroy = vi.fn();

beforeAll(() => {
    DialogAddons.registerComponent("Test.History", (host, context) => {
        factory(host, context);
        host.append(<div class="test-history">{String(context.entityId)}</div>);
        return { update, destroy };
    });
    DialogAddons.addSource(entityType => Promise.resolve(addons[entityType] ?? []));
    DialogAddons.addSource(entityType => extra[entityType] ?? []);
    DialogAddons.enableAutoRegister(args => {
        if (args.addon.Key === "Cancelled")
            args.cancel = true;
        if (args.addon.Key === "Renamed")
            args.addon.Title = "Changed";
    });
});

beforeEach(() => {
    addons = {};
    extra = {};
    DialogAddons.reset();
    factory.mockReset();
    update.mockReset();
    destroy.mockReset();
});

afterEach(() => {
    document.body.innerHTML = "";
});

const historyTab: DialogAddon = {
    Key: "History",
    Placement: "tab",
    Title: "History",
    Component: "Test.History",
    Options: { Service: "Test/History", Entity: "{OrderID}" }
};

function tabLink(dialog: EntityDialog<any, any>, key: string) {
    return dialog.domNode.querySelector<HTMLElement>(`ul.property-tabs a[data-tabkey="${key}"]`);
}

async function ready(dialog: EntityDialog<any, any>, selector: string) {
    await vi.waitFor(() => expect(dialog.domNode.querySelector(selector)).toBeTruthy());
}

/** Whether an element or its item in a menu is hidden, by its attribute, class or style. */
function isHidden(el: HTMLElement): boolean {
    for (const x of [el, el.closest("li") as HTMLElement]) {
        if (x && (x.hidden || x.classList.contains("hidden") || x.style.display === "none"))
            return true;
    }
    return false;
}

describe("DialogAddons.fillTemplate", () => {
    it("fills the placeholders of the fields", () => {
        expect(DialogAddons.fillTemplate("~/Customer?id={CustomerID}&o={OrderID}", { CustomerID: "ALFKI", OrderID: 5 }))
            .toBe("~/Customer?id=ALFKI&o=5");
    });

    it("reads nested fields and encodes when asked", () => {
        expect(DialogAddons.fillTemplate("?q={Customer.Name}", { Customer: { Name: "A&B C" } }, true)).toBe("?q=A%26B%20C");
    });

    it("returns null when a placeholder has no value", () => {
        expect(DialogAddons.fillTemplate("?id={CustomerID}", { CustomerID: "" })).toBeNull();
        expect(DialogAddons.fillTemplate("?id={CustomerID}", {})).toBeNull();
        expect(DialogAddons.fillTemplate(null, {})).toBeNull();
    });

    it("leaves a text without placeholders as it is", () => {
        expect(DialogAddons.fillTemplate("~/Reports", {})).toBe("~/Reports");
    });
});

describe("DialogAddons tabs", () => {
    it("adds a tab and creates its component when the tab is shown", async () => {
        addons["Tabbed.Order"] = [historyTab];
        const dialog = new TabbedDialog({});
        dialog["loadResponse"]({ Entity: { OrderID: 7, CustomerID: "ALFKI" } });
        await vi.waitFor(() => expect(tabLink(dialog, "History")).toBeTruthy());

        expect(factory).not.toHaveBeenCalled();
        Fluent.trigger(tabLink(dialog, "History"), "shown.bs.tab");
        expect(factory).toHaveBeenCalledTimes(1);
        const [host, context] = factory.mock.calls[0];
        expect(host.classList.contains("s-dialog-addon-pane")).toBe(true);
        expect(context.entityType).toBe("Tabbed.Order");
        expect(context.entityId).toBe(7);
        expect(context.options).toEqual({ Service: "Test/History", Entity: "7" });
        expect(dialog.domNode.querySelector(".test-history").textContent).toBe("7");

        Fluent.trigger(tabLink(dialog, "History"), "shown.bs.tab");
        expect(factory).toHaveBeenCalledTimes(1);
        dialog.destroy();
    });

    it("updates the component when another record is loaded", async () => {
        addons["Tabbed.Order"] = [historyTab];
        const dialog = new TabbedDialog({});
        dialog["loadResponse"]({ Entity: { OrderID: 7 } });
        await vi.waitFor(() => expect(tabLink(dialog, "History")).toBeTruthy());
        Fluent.trigger(tabLink(dialog, "History"), "shown.bs.tab");

        dialog["loadResponse"]({ Entity: { OrderID: 8 } });
        expect(update).toHaveBeenCalled();
        expect(update.mock.calls.at(-1)[0].entityId).toBe(8);
        dialog.destroy();
    });

    it("hides the tab for a new record unless ShowForNew", async () => {
        addons["Tabbed.Order"] = [historyTab, { ...historyTab, Key: "Notes", ShowForNew: true }];
        const dialog = new TabbedDialog({});
        dialog["loadResponse"]({ Entity: {} });
        await vi.waitFor(() => expect(tabLink(dialog, "Notes")).toBeTruthy());
        const shown = (key: string) => !tabLink(dialog, key).closest("li").hidden;
        expect(shown("History")).toBe(false);
        expect(shown("Notes")).toBe(true);

        dialog["loadResponse"]({ Entity: { OrderID: 3 } });
        expect(shown("History")).toBe(true);
        dialog.destroy();
    });

    it("lets the handler leave out or change an addon", async () => {
        addons["Tabbed.Order"] = [{ ...historyTab, Key: "Cancelled" }, { ...historyTab, Key: "Renamed" }, historyTab];
        const dialog = new TabbedDialog({});
        await vi.waitFor(() => expect(tabLink(dialog, "History")).toBeTruthy());
        expect(tabLink(dialog, "Cancelled")).toBeNull();
        expect(tabLink(dialog, "Renamed").textContent).toBe("Changed");
        dialog.destroy();
    });

    it("merges the sources in their order, the first one winning a key", async () => {
        addons["Tabbed.Order"] = [{ ...historyTab, Order: 2 }];
        extra["Tabbed.Order"] = [{ ...historyTab, Title: "Other" }, { ...historyTab, Key: "First", Title: "First", Order: 1 }];
        const dialog = new TabbedDialog({});
        await vi.waitFor(() => expect(tabLink(dialog, "History")).toBeTruthy());
        const keys = Array.from(dialog.domNode.querySelectorAll<HTMLElement>("ul.property-tabs a")).map(a => a.dataset.tabkey);
        expect(keys).toEqual(["General", "First", "History"]);
        expect(tabLink(dialog, "History").textContent).toBe("History");
        dialog.destroy();
    });

    it("uses the key of the row of a dialog whose class has another name", async () => {
        class SampleDialog extends EntityDialog<any, any> {
            static override[Symbol.typeInfo] = this.registerClass("DialogAddonsTest.Samples.ProOrderDialog");
            protected override getIdProperty() { return "OrderID"; }
            protected override getPropertyItemsData() { return items(true); }
            protected override getRowDefinition() { return { localTextPrefix: "Tabbed.Order" } as any; }
        }
        addons["Tabbed.Order"] = [historyTab];
        const dialog = new SampleDialog({});
        dialog["loadResponse"]({ Entity: { OrderID: 7 } });
        await vi.waitFor(() => expect(tabLink(dialog, "History")).toBeTruthy());
        Fluent.trigger(tabLink(dialog, "History"), "shown.bs.tab");
        expect(factory.mock.calls[0][1].entityType).toBe("Tabbed.Order");
        dialog.destroy();
    });

    it("adds nothing for an entity without addons", async () => {
        const dialog = await new TabbedDialog({}).initAsync();
        // after the initialization, reading the addons of these test sources takes only microtasks, which a
        // macrotask lets run, and DialogAddons doesn't expose that promise, so there is nothing else to wait for
        await new Promise(r => setTimeout(r, 0));
        expect(dialog.domNode.querySelectorAll("ul.property-tabs a").length).toBe(1);
        expect(dialog.domNode.querySelector(".s-dialog-addons")).toBeNull();
        dialog.destroy();
    });

    it("destroys the components when the dialog is closed", async () => {
        addons["Tabbed.Order"] = [historyTab];
        const dialog = new TabbedDialog({});
        dialog["loadResponse"]({ Entity: { OrderID: 7 } });
        await vi.waitFor(() => expect(tabLink(dialog, "History")).toBeTruthy());
        Fluent.trigger(tabLink(dialog, "History"), "shown.bs.tab");
        dialog.dialogOpen();
        dialog.dialogClose();
        expect(destroy).toHaveBeenCalled();
    });
});

describe("DialogAddons in a dialog with the tabs of its template", () => {
    it("adds the tab after them, and creates its component when it is shown", async () => {
        addons["Template.Order"] = [historyTab, { ...historyTab, Key: "OnLines", Placement: "button", VisibleOnTab: "Lines" }];
        const dialog = new TemplateTabsDialog({});
        dialog["loadResponse"]({ Entity: { OrderID: 7 } });
        await ready(dialog, "a[data-tabkey=History]");

        const links = Array.from(dialog.domNode.querySelectorAll<HTMLElement>("ul.nav-tabs > li > a"));
        expect(links.map(x => x.textContent)).toEqual(["Info", "Lines", "History"]);
        expect(dialog.domNode.querySelector("[data-addon=History]")).toBeNull();
        expect(factory).not.toHaveBeenCalled();

        Fluent.trigger(links[2], "shown.bs.tab");
        expect(factory).toHaveBeenCalledTimes(1);
        const pane = dialog.domNode.querySelector(links[2].getAttribute("href"));
        expect(pane.parentElement.classList.contains("tab-content")).toBe(true);
        expect(pane.querySelector(".test-history").textContent).toBe("7");

        const button = dialog.domNode.querySelector<HTMLElement>("[data-addon=OnLines]");
        expect(isHidden(button)).toBe(true);
        links[0].classList.remove("active");
        links[1].classList.add("active");
        Fluent.trigger(links[1], "shown.bs.tab");
        expect(isHidden(button)).toBe(false);

        // the tab of a record is not there for a new one, so another one is selected
        links[1].classList.remove("active");
        links[2].classList.add("active");
        const click = vi.spyOn(links[0], "click");
        dialog["loadResponse"]({ Entity: {} });
        expect(isHidden(links[2])).toBe(true);
        expect(click).toHaveBeenCalled();
        dialog.destroy();
    });
});

describe("DialogAddons buttons and menus", () => {
    it("adds a toolbar button instead of a tab to a dialog without tabs", async () => {
        addons["Plain.Order"] = [historyTab];
        const dialog = new PlainDialog({});
        dialog["loadResponse"]({ Entity: { OrderID: 7 } });
        await ready(dialog, ".s-dialog-addon-button");
        const button = dialog.domNode.querySelector<HTMLElement>(".s-dialog-addon-button");
        expect(button.dataset.addon).toBe("History");
        expect(isHidden(button)).toBe(false);
        dialog.destroy();
    });

    it("shows a link button only when its placeholders have values, taken from the edits", async () => {
        addons["Plain.Order"] = [{
            Key: "Customer", Placement: "button", Title: "Customer", Url: "~/Customers?id={CustomerID}", Target: "_blank"
        }];
        const open = vi.spyOn(window, "open").mockImplementation(() => null);
        const dialog = new PlainDialog({});
        dialog["loadResponse"]({ Entity: { OrderID: 7 } });
        await ready(dialog, ".s-dialog-addon-button");
        const button = dialog.domNode.querySelector<HTMLElement>(".s-dialog-addon-button");
        expect(isHidden(button)).toBe(true);

        const input = dialog.domNode.querySelector<HTMLInputElement>(`#${dialog.idPrefix}CustomerID`);
        input.value = "A B";
        Fluent.trigger(input, "change");
        expect(isHidden(button)).toBe(false);

        button.click();
        expect(open).toHaveBeenCalledWith(expect.stringContaining("Customers?id=A%20B"), "_blank");
        open.mockRestore();
        dialog.destroy();
    });

    it("puts menu items in the actions menu of the toolbar, shown on their tab", async () => {
        addons["Tabbed.Order"] = [
            { Key: "Print", Placement: "menu", Title: "Print", Url: "~/Print/{OrderID}", VisibleOnTab: "General" },
            { Key: "Other", Placement: "menu", Title: "Other", Url: "~/Other", VisibleOnTab: "Elsewhere" }
        ];
        const dialog = new TabbedDialog({});
        dialog["loadResponse"]({ Entity: { OrderID: 7 } });
        await ready(dialog, ".actions-menu-button .s-dialog-addon-button");
        const menu = dialog.domNode.querySelector<HTMLElement>(".actions-menu-button");
        const items = Array.from(menu.querySelectorAll<HTMLElement>(".s-dialog-addon-button"));
        expect(items.map(x => x.textContent.trim())).toEqual(["Print", "Other"]);
        expect(isHidden(items[0])).toBe(false);
        expect(isHidden(items[1])).toBe(true);
        expect(isHidden(menu)).toBe(false);
        expect(dialog.domNode.querySelectorAll(".actions-menu-button").length).toBe(1);
        dialog.destroy();
    });

    it("keeps the actions menu after the buttons of the addons", async () => {
        addons["Plain.Order"] = [
            { Key: "Print", Placement: "menu", Title: "Print", Url: "~/Print", ShowForNew: true },
            { Key: "Link", Placement: "button", Title: "Link", Url: "~/Link", ShowForNew: true }
        ];
        const dialog = new PlainDialog({});
        dialog["loadResponse"]({ Entity: { OrderID: 7 } });
        await ready(dialog, ".tool-button.s-dialog-addon-button");
        const button = dialog.domNode.querySelector<HTMLElement>(".tool-button.s-dialog-addon-button");
        const menu = dialog.domNode.querySelector<HTMLElement>(".actions-menu-button");
        expect(button.parentElement).toBe(menu.parentElement);
        expect(menu.parentElement.lastElementChild).toBe(menu);
        dialog.destroy();
    });
});

describe("DialogAddons tab counts", () => {
    const counted: DialogAddon = { Key: "Notes", Placement: "tab", Title: "Notes", Component: "Test.Counted" };
    const count = vi.fn();

    function countOf(dialog: EntityDialog<any, any>) {
        return tabLink(dialog, "Notes")?.querySelector(".s-tab-count")?.textContent ?? null;
    }

    beforeAll(() => {
        DialogAddons.registerComponent("Test.Counted", (_host, context) => {
            context.setCount(42);
            return { update: ctx => ctx.setCount(ctx.entityId === 9 ? 0 : 5) };
        }, { count });
    });

    beforeEach(() => { count.mockReset(); });

    it("shows the count of a tab before it is opened, for each record", async () => {
        addons["Tabbed.Order"] = [counted];
        count.mockImplementation(context => Promise.resolve(context.entityId === 7 ? 3 : 0));
        const dialog = new TabbedDialog({});
        dialog["loadResponse"]({ Entity: { OrderID: 7 } });
        await vi.waitFor(() => expect(countOf(dialog)).toBe("3"));

        // no count element for a record without any
        dialog["loadResponse"]({ Entity: { OrderID: 8 } });
        await vi.waitFor(() => expect(countOf(dialog)).toBeNull());
        expect(count).toHaveBeenCalledTimes(2);
        dialog.destroy();
    });

    it("leaves the count to the component once the tab is opened", async () => {
        addons["Tabbed.Order"] = [counted];
        count.mockResolvedValue(3);
        const dialog = new TabbedDialog({});
        dialog["loadResponse"]({ Entity: { OrderID: 7 } });
        await vi.waitFor(() => expect(countOf(dialog)).toBe("3"));

        Fluent.trigger(tabLink(dialog, "Notes"), "shown.bs.tab");
        expect(countOf(dialog)).toBe("42");

        count.mockClear();
        dialog["loadResponse"]({ Entity: { OrderID: 8 } });
        expect(countOf(dialog)).toBe("5");
        dialog["loadResponse"]({ Entity: { OrderID: 9 } });
        expect(countOf(dialog)).toBeNull();
        expect(count).not.toHaveBeenCalled();
        dialog.destroy();
    });

    it("does not show a count that arrives after the tab is opened", async () => {
        addons["Tabbed.Order"] = [counted];
        let resolve: (value: number) => void;
        count.mockReturnValue(new Promise<number>(r => resolve = r));
        const dialog = new TabbedDialog({});
        dialog["loadResponse"]({ Entity: { OrderID: 7 } });
        await vi.waitFor(() => expect(count).toHaveBeenCalled());

        Fluent.trigger(tabLink(dialog, "Notes"), "shown.bs.tab");
        resolve(3);
        await Promise.resolve();
        await Promise.resolve();
        expect(countOf(dialog)).toBe("42");
        dialog.destroy();
    });

    it("does not keep the count of the record before when the one of the next can't be had", async () => {
        addons["Tabbed.Order"] = [counted];
        count.mockImplementation(context => context.entityId === 7 ? Promise.resolve(3) : Promise.reject(new Error("failed")));
        const dialog = new TabbedDialog({});
        dialog["loadResponse"]({ Entity: { OrderID: 7 } });
        await vi.waitFor(() => expect(countOf(dialog)).toBe("3"));

        // the same record again keeps it while it is asked again
        dialog["loadResponse"]({ Entity: { OrderID: 7 } });
        expect(countOf(dialog)).toBe("3");

        dialog["loadResponse"]({ Entity: { OrderID: 8 } });
        expect(countOf(dialog)).toBeNull();
        await Promise.resolve();
        await Promise.resolve();
        expect(countOf(dialog)).toBeNull();
        dialog.destroy();
    });

    it("tells the dialog about the unsaved work of an opened component", async () => {
        let draft = false;
        DialogAddons.registerComponent("Test.Draft", () => ({ hasUnsavedChanges: () => draft }));
        addons["Tabbed.Order"] = [{ Key: "Notes", Placement: "tab", Title: "Notes", Component: "Test.Draft" }];
        EntityDialog.defaultOptions.unsavedChangesGuard = true;
        try {
            const dialog = new TabbedDialog({});
            dialog["loadResponse"]({ Entity: { OrderID: 7 } });
            await vi.waitFor(() => expect(tabLink(dialog, "Notes")).toBeTruthy());
            draft = true;
            // not created yet
            expect(dialog.hasUnsavedChanges()).toBe(false);
            Fluent.trigger(tabLink(dialog, "Notes"), "shown.bs.tab");
            expect(dialog.hasUnsavedChanges()).toBe(true);
            draft = false;
            expect(dialog.hasUnsavedChanges()).toBe(false);
            dialog.destroy();
        }
        finally {
            EntityDialog.defaultOptions.unsavedChangesGuard = null;
        }
    });

    it("gives the addons and their components to a page without a dialog", async () => {
        DialogAddons.registerComponent("Test.Page", (host, context) => {
            host.append(context.options.name);
            context.setCount(5);
        }, { count: context => context.entityId === 3 ? 2 : Promise.reject(new Error("failed")), pages: true });
        DialogAddons.registerComponent("Test.DialogOnly", () => { });
        addons["Page.User"] = [{ Key: "Tab", Component: "Test.Page", Options: { name: "{Name}" } }, { Key: "Other", Component: "Test.None" }];

        const [tab, other] = await DialogAddons.getAddons("Page.User");
        expect(tab).not.toBe(addons["Page.User"][0]);
        expect(DialogAddons.hasComponent(tab)).toBe(true);
        expect(DialogAddons.hasComponent(other)).toBe(false);
        expect(DialogAddons.supportsPages(tab)).toBe(true);
        expect(DialogAddons.supportsPages(other)).toBe(false);
        expect(DialogAddons.supportsPages({ Key: "DialogOnly", Component: "Test.DialogOnly" })).toBe(false);
        expect(DialogAddons.getTitle(tab)).toBe("Tab");

        const setCount = vi.fn();
        const context = DialogAddons.createContext(tab, { entityType: "Page.User", entityId: 3, entity: { Name: "Nancy" } }, setCount);
        expect(context).toMatchObject({ dialog: null, entityType: "Page.User", entityId: 3, options: { name: "Nancy" } });
        expect(await DialogAddons.getCount(context)).toBe(2);
        expect(await DialogAddons.getCount({ ...context, entityId: 4 })).toBeUndefined();

        const host = document.createElement("div");
        expect(DialogAddons.createComponent(host, context)).toEqual({});
        expect(host.textContent).toBe("Nancy");
        expect(setCount).toHaveBeenCalledWith(5);
        expect(DialogAddons.createComponent(host, { ...context, addon: other })).toBeNull();
        expect(await DialogAddons.getAddons("")).toEqual([]);
    });
});
