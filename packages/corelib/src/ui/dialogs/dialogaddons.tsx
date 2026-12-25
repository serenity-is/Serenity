import { Dialog, Fluent, getWindowLocation, localText, resolveUrl } from "../../base";
import { TabsExtensions } from "../helpers/tabsextensions";
import { activePropertyTabKey, addPropertyTab } from "../widgets/propertygrid";
import { BaseDialog, type DialogEvent } from "./basedialog";
import { EntityDialog } from "./entitydialog";

/** Where an addon is placed in an entity dialog. */
export type DialogAddonPlacement =
    /** A tab after the tabs of the form, or of the template of the dialog, e.g. the history of the record. In a dialog
     * without tabs, it is a toolbar button that opens it in a dialog. */
    "tab" |
    /** A button of the toolbar, e.g. a link to a page. */
    "button" |
    /** An item of a menu of the toolbar, which collects the menu items of a dialog. */
    "menu";

/**
 * Something that a feature adds to the dialogs of an entity type: a tab, e.g. the history of the record or a dashboard,
 * or a toolbar button or menu item, e.g. a link to a page with the record in its address. The addons of an entity type
 * come from the sources (see {@link DialogAddons.addSource}), e.g. the providers of the server, and the components of
 * the tabs from {@link DialogAddons.registerComponent}.
 *
 * The texts of `Title`, `Url` and `Options` may have placeholders of the fields of the record, e.g.
 * "~/Dashboards/customer?f.Customer={CustomerID}", which are filled from the record as it is edited, URL-encoded in the
 * address. An addon whose placeholder has no value, e.g. as no customer is chosen yet, is not shown until it has one.
 */
export interface DialogAddon {
    /** The key of the addon, unique in a dialog, e.g. "History", which is the key of its tab. */
    Key: string;
    /** Where it is placed, a tab by default. */
    Placement?: DialogAddonPlacement | string;
    /** The title of the tab, the button or the menu item, which may be a local text key. */
    Title?: string;
    /** The icon, e.g. "fa fa-history". */
    Icon?: string;
    /** The hint of a button or a menu item. */
    Hint?: string;
    /** The order of the addon among the others, lower first. */
    Order?: number;
    /** The key of the component that a tab shows, or that a button or a menu item opens in a dialog. */
    Component?: string;
    /** The address that a button or a menu item opens, instead of a component. */
    Url?: string;
    /** The target of the address, e.g. "_blank". */
    Target?: string;
    /** The key of the tab of the form that a button or a menu item is shown on only. */
    VisibleOnTab?: string;
    /** Whether it is shown for a new record too, false by default. */
    ShowForNew?: boolean;
    /** The options of the component. */
    Options?: Record<string, any>;
}

/** What a component of an addon gets: the dialog, the addon, and the record of the dialog. */
export interface DialogAddonContext {
    /** The entity dialog, or null when a page shows the addon, see {@link DialogAddons.createContext}. */
    dialog: EntityDialog<any, any> | null;
    /** The addon, as its source gave it. */
    addon: DialogAddon;
    /** The entity type of the dialog, e.g. "Northwind.Order". */
    entityType: string;
    /** The ID of the record of the dialog, or null for a new one. */
    entityId: any;
    /** The record of the dialog, with the values that are being edited. */
    entity: any;
    /** The options of the addon, with the placeholders of the fields of the record filled. */
    options: Record<string, any>;
    /**
     * Shows a count beside the title of the tab of the addon, e.g. how many notes the record has, or removes it with
     * null or zero. It does nothing for an addon that is not a tab.
     */
    setCount(count: number | null): void;
}

/** The record that addons are for, see {@link DialogAddons.createContext}. */
export interface DialogAddonRecord {
    /** The entity type, e.g. "Northwind.Order". */
    entityType: string;
    /** The ID of the record, or null for a new one. */
    entityId: any;
    /** The values of the record, which the placeholders of the texts of the addons are filled from. */
    entity: any;
    /** The entity dialog of the record, if it is in one. */
    dialog?: EntityDialog<any, any> | null;
}

/** A component that an addon shows in a tab or a dialog. */
export interface DialogAddonComponent {
    /** Called when the dialog loads another record, e.g. the next one, to show it. */
    update?(context: DialogAddonContext): void;
    /**
     * Whether it has something that is written but not saved, e.g. a note that is not added yet. The dialog then asks
     * before it is closed or another record is loaded, as it does for the unsaved changes of its form, when it uses
     * the unsaved changes guard.
     */
    hasUnsavedChanges?(): boolean;
    /** Called when the dialog is closed. */
    destroy?(): void;
}

/** Creates a component in its host element, e.g. the pane of a tab. */
export type DialogAddonFactory = (host: HTMLElement, context: DialogAddonContext) => DialogAddonComponent | void;

/** More about a component of an addon, see {@link DialogAddons.registerComponent}. */
export interface DialogAddonComponentOptions {
    /**
     * Gives the count that is shown beside the title of the tab of the addon before the tab is opened, e.g. how many
     * notes the record has. It is asked for every record that the dialog loads, until the tab is opened and its
     * component is created, which then sets the count itself, see {@link DialogAddonContext.setCount}.
     */
    count?: (context: DialogAddonContext) => number | null | PromiseLike<number | null>;
    /**
     * Whether a page that shows a record without an entity dialog, e.g. the one of the users or the roles, shows the
     * component too. The `dialog` of its context is null there. It is false by default, so a component that needs the
     * dialog is shown in the dialogs only.
     */
    pages?: boolean;
}

/** Gives the addons of the dialogs of an entity type, e.g. by asking the server. */
export type DialogAddonSource = (entityType: string) => DialogAddon[] | PromiseLike<DialogAddon[]>;

/** The arguments of the handler of {@link DialogAddons.enableAutoRegister}, which can change or cancel an addon. */
export interface DialogAddonRegisterArgs {
    dialog: EntityDialog<any, any>;
    /** A copy of the addon, which the handler may change for the dialog. */
    addon: DialogAddon;
    /** Set to true to leave the addon out of the dialog. */
    cancel: boolean;
}

const components = new Map<string, DialogAddonFactory>();
const componentOptions = new Map<string, DialogAddonComponentOptions>();
const sources: DialogAddonSource[] = [];
const requests = new Map<string, Promise<DialogAddon[]>>();
let handler: ((args: DialogAddonRegisterArgs) => void) | null = null;
let enabled = false;

/** A placeholder of a field of the record, e.g. "{CustomerID}". */
const placeholder = /\{([A-Za-z_][A-Za-z0-9_.]*)\}/g;

function fillOptions(options: Record<string, any> | null | undefined, data: any): Record<string, any> {
    const result: Record<string, any> = {};
    for (const key of Object.keys(options ?? {})) {
        const value = options[key];
        result[key] = typeof value === "string" ? (DialogAddons.fillTemplate(value, data) ?? value) : value;
    }
    return result;
}

/** The action of the button or the menu item of an addon in the toolbar of its dialog, e.g. "addon:History". */
function addonAction(addon: DialogAddon): string {
    return "addon:" + addon.Key;
}

function placementOf(addon: DialogAddon): string {
    return (addon.Placement || "tab").toLowerCase();
}

/**
 * The entity type of a dialog for its addons: the key of its row, which is the local text prefix of its row definition,
 * e.g. "Northwind.Order" for a ProOrderDialog of a sample too, else the entity type of the dialog.
 */
function entityTypeOf(dialog: EntityDialog<any, any>): string {
    return (dialog as any).getRowDefinition?.()?.localTextPrefix || dialog.entityType;
}

/** The addons of the dialogs of an entity type from all the sources, read once per page, in their order. */
function addonsOf(entityType: string): Promise<DialogAddon[]> {
    let request = requests.get(entityType);
    if (!request) {
        let failed = false;
        request = Promise.all(sources.map(source => Promise.resolve()
            .then(() => source(entityType))
            .then(list => list ?? [], () => { failed = true; return [] as DialogAddon[]; })))
            .then(lists => {
                // the next dialog asks again
                if (failed && requests.get(entityType) === request)
                    requests.delete(entityType);
                const keys = new Set<string>();
                return lists.flat()
                    .filter(addon => addon?.Key && !keys.has(addon.Key) && !!keys.add(addon.Key))
                    .sort((a, b) => (a.Order ?? 0) - (b.Order ?? 0));
            });
        requests.set(entityType, request);
    }
    return request;
}

/** The addons of one dialog, with their elements. */
class DialogAddonHost {
    private readonly dialog: EntityDialog<any, any>;
    private readonly addons: DialogAddon[];
    private readonly created = new Map<string, DialogAddonComponent>();
    private readonly tabLinks = new Map<string, HTMLElement>();
    private readonly buttons: { addon: DialogAddon, action: string }[] = [];
    private readonly countRequests = new Map<string, number>();
    private readonly countRecords = new Map<string, string>();

    constructor(dialog: EntityDialog<any, any>, addons: DialogAddon[]) {
        this.dialog = dialog;
        this.addons = addons;
        this.render();
        dialog.onAfterLoadEntity.subscribe(() => this.update());
        dialog.addUnsavedChangesCheck?.(() => Array.from(this.created.values()).some(x => !!x.hasUnsavedChanges?.()));
        this.propertyGrid?.change?.(() => this.updateLinks());
        Fluent.on(this.dialog.domNode, "shown.bs.tab", () => this.updateLinks());
        this.update();
    }

    private get propertyGrid(): any { return (this.dialog as any).propertyGrid; }
    private get toolbar(): any { return (this.dialog as any).toolbar; }
    /** The tabs of the template of the dialog, e.g. the ones of a div with the "Tabs" ID, if it has some. */
    private get tabs(): ArrayLike<HTMLElement> { return (this.dialog as any).tabs; }
    private get isNew(): boolean { return !!(this.dialog as any).isNew?.(); }

    /** The record with the values that are being edited, for the placeholders. */
    private data(): any {
        const edited: any = {};
        try {
            this.propertyGrid?.save?.(edited);
        }
        catch {
            // a value that is not valid yet
        }
        return { ...(this.dialog.entity ?? {}), ...edited };
    }

    private context(addon: DialogAddon): DialogAddonContext {
        return DialogAddons.createContext(addon, {
            dialog: this.dialog,
            entityType: entityTypeOf(this.dialog),
            entityId: this.dialog.entityId,
            entity: this.data()
        }, count => this.setCount(addon, count));
    }

    /** Shows a count beside the title of the tab of an addon, or removes it. */
    private setCount(addon: DialogAddon, count: number | null) {
        // a count that was asked for before, e.g. of the record before this one, is not shown after it
        this.countRequests.set(addon.Key, (this.countRequests.get(addon.Key) ?? 0) + 1);
        const link = this.tabLinks.get(addon.Key);
        if (!link)
            return;
        let element = link.querySelector<HTMLElement>(":scope > .s-tab-count");
        if (!count || count < 0) {
            element?.remove();
            return;
        }
        if (!element)
            element = link.appendChild(<span class="s-tab-count" /> as HTMLElement);
        element.textContent = String(count);
    }

    /** Asks the count of a tab whose component is not created yet, see {@link DialogAddonComponentOptions.count}. */
    private requestCount(addon: DialogAddon) {
        if (!componentOptions.get(addon.Component ?? "")?.count)
            return;
        const request = (this.countRequests.get(addon.Key) ?? 0) + 1;
        this.countRequests.set(addon.Key, request);
        DialogAddons.getCount(this.context(addon)).then(value => {
            // the count before stays when it can't be read again
            if (value !== undefined && this.dialog.domNode && this.countRequests.get(addon.Key) === request && !this.created.has(addon.Key))
                this.setCount(addon, value);
        });
    }

    private render() {
        const grid: HTMLElement = this.propertyGrid?.domNode ?? this.dialog.domNode;
        for (const addon of this.addons) {
            if (placementOf(addon) === "tab") {
                const tab = {
                    key: addon.Key,
                    title: DialogAddons.getTitle(addon),
                    paneId: this.dialog.idPrefix + "Addon_" + addon.Key
                };
                // the tabs of the template, which the form may be in one of, else the ones of the form
                const pane = TabsExtensions.addTab(this.tabs, tab) ?? addPropertyTab(grid, tab);

                if (pane) {
                    pane.classList.add("s-dialog-addon-pane");
                    const link = Array.from(this.dialog.domNode.querySelectorAll<HTMLElement>("ul.nav a[data-tabkey], ul.property-tabs a[data-tabkey]"))
                        .find(a => a.getAttribute("href") === "#" + pane.id);
                    this.tabLinks.set(addon.Key, link);
                    Fluent.on(link, "shown.bs.tab", () => {
                        if (!this.created.has(addon.Key)) {
                            const component = DialogAddons.createComponent(pane, this.context(addon));
                            if (component)
                                this.created.set(addon.Key, component);
                        }
                    });
                    continue;
                }
                // a dialog without tabs: a button that opens it in a dialog
            }

            this.addButton(addon);
        }

        this.dialog.onClose(() => this.destroy());
    }

    /**
     * Adds an addon as a button of the toolbar of the dialog, or as an item of its actions menu: one whose placement
     * is "menu", and the one of a tab in a dialog without tabs when the toolbar is in the header of the dialog, which
     * has less room. The buttons go into the group of the actions menu if there is one, before it.
     */
    private addButton(addon: DialogAddon) {
        const toolbar = this.toolbar;
        if (!toolbar?.domNode)
            return;

        const placement = placementOf(addon);
        const inMenu = placement === "menu" || (placement === "tab" && !!(this.dialog as any).useButtonPlacement?.());
        const container = toolbar.domNode.querySelector(".actions-menu-button")?.parentElement ??
            toolbar.domNode.querySelector(".s-dialog-addons") ??
            toolbar.domNode.appendChild(<div class="tool-group s-dialog-addons" />);
        const action = addonAction(addon);
        const element = toolbar.createButton(container, {
            action,
            title: DialogAddons.getTitle(addon),
            hint: addon.Hint ?? (inMenu ? undefined : DialogAddons.getTitle(addon)),
            icon: addon.Icon as any,
            cssClass: "s-dialog-addon-button",
            inActionsMenu: inMenu || undefined,
            onClick: (e: Event) => {
                e.preventDefault();
                DialogAddons.open(this.context(addon));
            }
        });
        element.dataset.addon = addon.Key;
        this.buttons.push({ addon, action });
    }

    /** Shows the addons for the record, e.g. after it is loaded. */
    private update() {
        const isNew = this.isNew;
        for (const addon of this.addons) {
            const link = this.tabLinks.get(addon.Key);
            if (!link)
                continue;

            // a tab of a record, e.g. its history, is hidden while the record is new, unless it says otherwise
            const disabled = isNew && !addon.ShowForNew;
            const item = (link.closest("li") ?? link) as HTMLElement;
            item.hidden = disabled;
            if (disabled && link.classList.contains("active"))
                item.parentElement?.querySelector<HTMLElement>(":scope > li:not([hidden]) > a:not([hidden], .disabled)")?.click();

            // the count of the record before is not the one of this record, also when its own can't be had
            const record = this.isNew ? null : String(this.dialog.entityId);
            if (this.countRecords.get(addon.Key) !== record) {
                this.countRecords.set(addon.Key, record);
                this.setCount(addon, null);
            }

            const component = this.created.get(addon.Key);
            if (disabled)
                this.setCount(addon, null);
            else if (component)
                component.update?.(this.context(addon));
            else
                this.requestCount(addon);
        }
        this.updateLinks();
    }

    /** Shows the buttons and the menu items whose placeholders have values, on their tabs. */
    private updateLinks() {
        const isNew = this.isNew;
        const data = this.data();
        const tab = activePropertyTabKey(this.propertyGrid?.domNode ?? this.dialog.domNode) ??
            TabsExtensions.activeTabKey(this.tabs);
        for (const { addon, action } of this.buttons) {
            const visible = (!isNew || addon.ShowForNew) &&
                (!addon.VisibleOnTab || addon.VisibleOnTab === tab) &&
                (!addon.Url || DialogAddons.fillTemplate(addon.Url, data) != null);
            this.toolbar?.setActionHidden(action, !visible);
        }
    }

    private destroy() {
        for (const component of this.created.values())
            component.destroy?.();
        this.created.clear();
    }
}

/**
 * Adds what the features give to the dialogs of the entities: tabs, e.g. the history of a record, and toolbar buttons or
 * menu items, e.g. links to pages with the record in their addresses. The addons of an entity type come from the
 * sources ({@link DialogAddons.addSource}), e.g. the one of Serenity.Extensions that asks the providers of the server,
 * and the components of the tabs from {@link DialogAddons.registerComponent}.
 */
export namespace DialogAddons {

    /**
     * Registers a component that an addon shows, by the key that the addon gives in `Component`.
     * @param key - The key, e.g. "Serenity.Pro.Extensions.AuditHistory".
     * @param factory - Creates the component in its host element.
     * @param options - More about the component, e.g. the count that its tab shows before it is opened.
     */
    export function registerComponent(key: string, factory: DialogAddonFactory, options?: DialogAddonComponentOptions) {
        components.set(key, factory);
        if (options)
            componentOptions.set(key, options);
        else
            componentOptions.delete(key);
    }

    /**
     * Adds a source of the addons of the dialogs, e.g. one that asks the server. A key that two sources give is taken
     * from the first one.
     */
    export function addSource(source: DialogAddonSource) {
        if (source && !sources.includes(source)) {
            sources.push(source);
            requests.clear();
        }
    }

    /**
     * Adds the addons to every entity dialog that is created from then on. A handler can change an addon for a dialog,
     * or leave it out with `cancel`. It is not called for the pages that show addons, see {@link getAddons}, which have
     * options of their own for that.
     */
    export function enableAutoRegister(registerHandler?: (args: DialogAddonRegisterArgs) => void) {
        if (registerHandler) {
            const prev = handler;
            handler = prev ? (args => { prev(args); if (!args.cancel) registerHandler(args); }) : registerHandler;
        }

        if (enabled)
            return;
        enabled = true;

        BaseDialog.onAfterInit.subscribe(async ({ dialog: baseDialog }: DialogEvent) => {
            // only the entity dialogs have addons for now, by their entity types
            if (!(baseDialog instanceof EntityDialog))
                return;
            const dialog = baseDialog as EntityDialog<any, any>;
            const entityType = entityTypeOf(dialog);
            if (!entityType || !sources.length)
                return;

            const all = await addonsOf(entityType);
            if (!dialog.domNode)
                return;

            const addons = all.map(addon => {
                const args: DialogAddonRegisterArgs = { dialog, addon: { ...addon }, cancel: false };
                handler?.(args);
                return args.cancel ? null : args.addon;
            }).filter(Boolean);

            if (addons.length)
                new DialogAddonHost(dialog, addons);
        });
    }

    /**
     * Gets the addons of an entity type from the sources, in their order, for a page that shows a record without an
     * entity dialog and places the addons itself. It should show the components that {@link supportsPages} only. The
     * entity dialogs take theirs by {@link enableAutoRegister}.
     * @param entityType - The entity type, e.g. "Administration.User".
     * @returns Copies of the addons, which the caller may change; none when they can't be read.
     */
    export async function getAddons(entityType: string): Promise<DialogAddon[]> {
        return !entityType || !sources.length ? [] : (await addonsOf(entityType)).map(addon => ({ ...addon }));
    }

    /**
     * Creates the context of an addon for a record, which {@link createComponent}, {@link getCount} and {@link open} take.
     * @param addon - The addon.
     * @param record - The record that it is for.
     * @param setCount - Shows the count of the addon, e.g. beside the title of its tab.
     */
    export function createContext(addon: DialogAddon, record: DialogAddonRecord, setCount?: (count: number | null) => void): DialogAddonContext {
        return {
            dialog: record.dialog ?? null,
            addon,
            entityType: record.entityType,
            entityId: record.entityId,
            entity: record.entity,
            options: fillOptions(addon.Options, record.entity),
            setCount: setCount ?? (() => { })
        };
    }

    /** Gets the title of an addon in the current language, or its key if it has none. */
    export function getTitle(addon: DialogAddon): string {
        return addon.Title ? localText(addon.Title, addon.Title) : addon.Key;
    }

    /** Whether the component that an addon shows is registered, see {@link registerComponent}. */
    export function hasComponent(addon: DialogAddon): boolean {
        return components.has(addon.Component ?? "");
    }

    /** Whether the component that an addon shows is registered for pages too, see {@link DialogAddonComponentOptions.pages}. */
    export function supportsPages(addon: DialogAddon): boolean {
        return hasComponent(addon) && !!componentOptions.get(addon.Component ?? "")?.pages;
    }

    /**
     * Creates the component of an addon in a host element.
     * @returns The component, or null when it is not registered.
     */
    export function createComponent(host: HTMLElement, context: DialogAddonContext): DialogAddonComponent | null {
        const factory = components.get(context.addon.Component ?? "");
        return factory ? (factory(host, context) || {}) : null;
    }

    /**
     * Gets the count of an addon whose component is not created yet, see {@link DialogAddonComponentOptions.count}.
     * @returns The count, null when it has none, or undefined when it can't be read.
     */
    export async function getCount(context: DialogAddonContext): Promise<number | null | undefined> {
        try {
            return (await componentOptions.get(context.addon.Component ?? "")?.count?.(context)) ?? null;
        }
        catch {
            return undefined;
        }
    }

    /** Opens an addon of a button or a menu item: its address, or its component in a dialog. */
    export function open(context: DialogAddonContext) {
        const addon = context.addon;
        if (addon.Url) {
            const url = fillTemplate(addon.Url, context.entity, true);
            if (!url)
                return;
            const href = resolveUrl(url);
            if (addon.Target)
                window.open(href, addon.Target);
            else
                getWindowLocation().href = href;
            return;
        }

        let component: DialogAddonComponent | null = null;
        new Dialog({
            title: getTitle(addon),
            size: "lg",
            element: el => {
                el.classList.add("s-dialog-addon-pane");
                component = createComponent(el, context);
            },
            onClose: () => component?.destroy?.()
        });
    }

    /**
     * Fills the placeholders of the fields of a record in a text, e.g. "~/Customer?id={CustomerID}", URL-encoded when it
     * is an address.
     * @returns The text, or null when a placeholder has no value, so that what it is for is not shown until it has one.
     */
    export function fillTemplate(template: string | null | undefined, data: any, encode = false): string | null {
        if (template == null)
            return null;

        let missing = false;
        const result = template.replace(placeholder, (_, name: string) => {
            const value = name.split(".").reduce((v, part) => v?.[part], data);
            if (value == null || value === "") {
                missing = true;
                return "";
            }
            const text = value instanceof Date ? value.toISOString() : String(value);
            return encode ? encodeURIComponent(text) : text;
        });

        return missing ? null : result;
    }

    /** Forgets the addons that were read, e.g. after the permissions of the user change. */
    export function reset() {
        requests.clear();
    }
}
