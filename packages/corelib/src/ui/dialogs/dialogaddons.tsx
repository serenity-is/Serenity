import { commonIcons, Dialog, Fluent, getWindowLocation, localText, resolveUrl } from "../../base";
import { activePropertyTabKey, addPropertyTab } from "../widgets/propertygrid";
import { ToolbarButton } from "../widgets/toolbar";
import { BaseDialog, type DialogEvent } from "./basedialog";
import { EntityDialog } from "./entitydialog";

/** Where an addon is placed in an entity dialog. */
export type DialogAddonPlacement =
    /** A tab after the tabs of the form, e.g. the history of the record. In a dialog without tabs, it is a toolbar button
     * that opens it in a dialog. */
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
    /** The entity dialog. */
    dialog: EntityDialog<any, any>;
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
}

/** A component that an addon shows in a tab or a dialog. */
export interface DialogAddonComponent {
    /** Called when the dialog loads another record, e.g. the next one, to show it. */
    update?(context: DialogAddonContext): void;
    /** Called when the dialog is closed. */
    destroy?(): void;
}

/** Creates a component in its host element, e.g. the pane of a tab. */
export type DialogAddonFactory = (host: HTMLElement, context: DialogAddonContext) => DialogAddonComponent | void;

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

function titleOf(addon: DialogAddon): string {
    return addon.Title ? localText(addon.Title, addon.Title) : addon.Key;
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
        request = Promise.all(sources.map(source => Promise.resolve()
            .then(() => source(entityType))
            .then(list => list ?? [], () => [] as DialogAddon[])))
            .then(lists => {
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
    private readonly buttons: { addon: DialogAddon, element: HTMLElement }[] = [];
    private menu: HTMLElement | null = null;
    private menuList: HTMLElement | null = null;

    constructor(dialog: EntityDialog<any, any>, addons: DialogAddon[]) {
        this.dialog = dialog;
        this.addons = addons;
        this.render();
        dialog.onAfterLoadEntity.subscribe(() => this.update());
        this.propertyGrid?.change?.(() => this.updateLinks());
        Fluent.on(this.dialog.domNode, "shown.bs.tab", () => this.updateLinks());
        this.update();
    }

    private get propertyGrid(): any { return (this.dialog as any).propertyGrid; }
    private get toolbar(): any { return (this.dialog as any).toolbar; }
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
        const data = this.data();
        return {
            dialog: this.dialog,
            addon,
            entityType: entityTypeOf(this.dialog),
            entityId: this.dialog.entityId,
            entity: data,
            options: fillOptions(addon.Options, data)
        };
    }

    private create(addon: DialogAddon, host: HTMLElement): DialogAddonComponent | null {
        const factory = components.get(addon.Component ?? "");
        if (!factory)
            return null;
        return factory(host, this.context(addon)) || {};
    }

    private render() {
        const grid: HTMLElement = this.propertyGrid?.domNode ?? this.dialog.domNode;
        for (const addon of this.addons) {
            if (placementOf(addon) === "tab") {
                const pane = addPropertyTab(grid, {
                    key: addon.Key,
                    title: titleOf(addon),
                    paneId: this.dialog.idPrefix + "Addon_" + addon.Key
                });

                if (pane) {
                    pane.classList.add("s-dialog-addon-pane");
                    const link = Array.from(grid.querySelectorAll<HTMLElement>("ul.property-tabs a[data-tabkey]"))
                        .find(a => a.dataset.tabkey === addon.Key);
                    this.tabLinks.set(addon.Key, link);
                    Fluent.on(link, "shown.bs.tab", () => {
                        if (!this.created.has(addon.Key)) {
                            const component = this.create(addon, pane);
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

    private addButton(addon: DialogAddon) {
        const onClick = (e: Event) => {
            e.preventDefault();
            this.open(addon);
        };

        if (placementOf(addon) === "menu") {
            this.ensureMenu();
            const item = <li><a class="dropdown-item" href="#" title={addon.Hint ?? undefined} onClick={onClick}>
                {addon.Icon ? <i class={addon.Icon} /> : null} {titleOf(addon)}</a></li> as HTMLElement;
            this.menuList.append(item);
            this.buttons.push({ addon, element: item });
            return;
        }

        const toolbar = this.toolbar;
        if (!toolbar?.domNode)
            return;

        const group = toolbar.domNode.querySelector(".s-dialog-addons") ??
            toolbar.domNode.appendChild(<div class="tool-group s-dialog-addons" />);
        const button = ToolbarButton({
            title: titleOf(addon),
            hint: addon.Hint ?? titleOf(addon),
            icon: addon.Icon as any,
            cssClass: "s-dialog-addon-button",
            onClick
        });
        button.dataset.addon = addon.Key;
        group.append(button);
        this.buttons.push({ addon, element: button });
    }

    private ensureMenu() {
        if (this.menu)
            return;
        this.menuList = <ul class="dropdown-menu dropdown-menu-end" /> as HTMLElement;
        this.menu = <div class="tool-group s-dialog-addon-menu dropdown">
            <button type="button" class="tool-button icon-tool-button no-text" data-bs-toggle="dropdown" aria-expanded="false"
                aria-label={localText("Controls.DialogAddons.More", "More")}>
                <i class={commonIcons.moreActions} />
            </button>
            {this.menuList}
        </div> as HTMLElement;
        this.toolbar?.domNode?.append(this.menu);
    }

    /** Opens an addon of a button or a menu item: its address, or its component in a dialog. */
    private open(addon: DialogAddon) {
        if (addon.Url) {
            const url = DialogAddons.fillTemplate(addon.Url, this.data(), true);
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
            title: titleOf(addon),
            size: "lg",
            element: el => {
                el.classList.add("s-dialog-addon-pane");
                component = this.create(addon, el);
            },
            onClose: () => component?.destroy?.()
        });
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
                (this.propertyGrid?.domNode?.querySelector("ul.property-tabs li:not([hidden]) a.nav-link") as HTMLElement)?.click();

            const component = this.created.get(addon.Key);
            if (component?.update && !disabled)
                component.update(this.context(addon));
        }
        this.updateLinks();
    }

    /** Shows the buttons and the menu items whose placeholders have values, on their tabs. */
    private updateLinks() {
        const isNew = this.isNew;
        const data = this.data();
        const tab = activePropertyTabKey(this.propertyGrid?.domNode ?? this.dialog.domNode);
        for (const { addon, element } of this.buttons) {
            const visible = (!isNew || addon.ShowForNew) &&
                (!addon.VisibleOnTab || addon.VisibleOnTab === tab) &&
                (!addon.Url || DialogAddons.fillTemplate(addon.Url, data) != null);
            element.hidden = !visible;
        }

        if (this.menu)
            this.menu.hidden = this.buttons.every(x => placementOf(x.addon) !== "menu" || x.element.hidden);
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
     */
    export function registerComponent(key: string, factory: DialogAddonFactory) {
        components.set(key, factory);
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
     * or leave it out with `cancel`.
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
