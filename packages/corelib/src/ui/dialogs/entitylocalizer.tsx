import { cssEscape, EntityDialogTexts, commonIcons, Fluent, LanguageList, localText, PropertyItem, SaveRequest, TranslationConfig } from "../../base";
import { PropertyGrid, PropertyGridMode, PropertyGridOptions } from "../widgets/propertygrid";

/**
 * Options for the {@link EntityLocalizer}.
 */
export interface EntityLocalizerOptions {
    /** Resolves an element by id within the dialog. */
    byId: (id: string) => Fluent,
    /** Id prefix used for generated elements. */
    idPrefix: string,
    /** Whether the entity is new (no id). */
    isNew: () => boolean,
    /**
     * Maps a source property item to the item used in the localization grid. The default
     * returns the item as is. Return an item with `localizable: false` to skip it, or a copy
     * with modified permissions / insertable / updatable flags to customize editability
     * (e.g. require a translation specific permission).
     */
    mapSourceItem?: (item: PropertyItem) => PropertyItem,
    /** Returns the localization toggle button. */
    getButton: () => Fluent;
    /** Returns the current entity. */
    getEntity: () => any;
    /** Returns the list of available languages. */
    getLanguages: () => LanguageList,
    /** Returns the property grid element. */
    getPropertyGrid: () => Fluent,
    /** Returns the toolbar button elements. */
    getToolButtons: () => HTMLElement[]
    /** Options for the localization property grid. */
    pgOptions: PropertyGridOptions,
    /** Retrieves existing localizations for the entity. */
    retrieveLocalizations: () => PromiseLike<{ [languageId: string]: any }>,
    /** Validates the main form before switching modes. */
    validateForm: () => boolean,
}

/**
 * Manages the localization grid for an entity dialog, letting users edit
 * translations of localizable fields for each language.
 */
export class EntityLocalizer {

    declare protected grid: PropertyGrid;
    declare protected pendingValue: any;
    declare protected lastValue: any;
    declare protected targetLanguage: HTMLSelectElement;

    private options: EntityLocalizerOptions;
    /** The request for the translations that is not answered yet, for the record that is loaded. */
    declare private loadRequest: object;

    /**
     * Creates a localizer and builds the localization grid.
     * @param opt - Options for the localizer.
     */
    constructor(opt: EntityLocalizerOptions) {
        this.options = opt;
        const { pgOptions, idPrefix } = opt;
        const pgDiv = this.options.getPropertyGrid();

        if (!pgDiv?.getNode() ||
            !pgOptions.items.some(x => this.mapSourceItem(x)?.localizable === true))
            return;

        const localGridDiv = <div id={idPrefix + 'LocalizationGrid'} hidden /> as HTMLDivElement;
        pgDiv.after(localGridDiv);
        const langs = this.options.getLanguages() || [];

        this.targetLanguage = <select class="target-language ms-2" hidden>
            <option value="">--{localText("Site.Translation.TargetLanguage")}--</option>
            {langs.map(x => <option value={x.id}>{x.text}</option>)}
        </select> as HTMLSelectElement;
        this.options.getButton()?.after(this.targetLanguage);

        const targetLang = localStorage.getItem("EntityLocalizer.TargetLanguage");
        if (langs.some(x => x.id == targetLang)) {
            this.targetLanguage.value = targetLang;
        }

        pgOptions.idPrefix = idPrefix + 'Localization_';

        const items: PropertyItem[] = [];
        for (const item of pgOptions.items) {

            const sourceItem = this.mapSourceItem(item);
            if (sourceItem?.localizable !== true)
                continue;

            items.push(Object.assign({} as PropertyItem, sourceItem, {
                skipOnSave: true,
                readOnly: true,
                required: false,
                defaultValue: null
            }));

            for (const lang of langs) {
                items.push(Object.assign({} as PropertyItem, sourceItem, {
                    name: lang.id + '$' + sourceItem.name,
                    title: lang.text,
                    cssClass: Fluent.toClassName([sourceItem.cssClass, 'translation', 'language-' + lang.id]),
                    skipOnSave: false,
                    required: false,
                    localizable: false,
                    defaultValue: null
                }));
            }
        }

        pgOptions.items = items;

        this.grid = (new PropertyGrid({ element: localGridDiv, ...pgOptions })).init();
        localGridDiv.classList.add('s-LocalizationGrid');

        if (TranslationConfig.translateTexts) {
            this.grid.element.findAll<HTMLInputElement>("input[type=text].editor").forEach(input => {
                if (!input.name || input.name.indexOf('$') < 0)
                    return;
                const div = <div class="input-group w-100" /> as HTMLElement;
                Fluent(div).insertBefore(input);
                input.classList.add("form-control");
                div.append(input);
                div.append(
                    <button type="button" class="btn btn-primary btn-sm" title={localText("Site.Translation.TranslateText")} onClick={() => {
                        TranslationConfig.translateTexts({
                            Inputs: [{
                                SourceText: this.grid.element.findFirst("[name=" + cssEscape(input.name.split('$')[1]) + "]").val() || input.placeholder,
                                TargetLanguageID: input.name.split('$')[0],
                            }]
                        }).then(result => {
                            if (result.Translations && result.Translations.length > 0) {
                                input.value = result.Translations[0].TranslatedText;
                                Fluent.trigger(input, "change");
                            }
                        });
                    }}>
                        <span class={commonIcons.localization} />
                    </button>);
            });
        }

        const targetLanguageUpdate = () => {
            const val = this.targetLanguage?.value;
            this.grid.element.findAll('.translation').forEach(x => Fluent.toggle(x.closest(".field"), !val || x.classList.contains('language-' + val)));
        }
        targetLanguageUpdate();

        Fluent.on(this.targetLanguage, "change", () => {
            targetLanguageUpdate();
            localStorage.setItem("EntityLocalizer.TargetLanguage", this.targetLanguage?.value);
        });
    }

    /**
     * Destroys the localization grid.
     */
    destroy() {
        if (this.grid) {
            this.grid.destroy();
            this.grid = null;
        }
    }

    /**
     * Clears pending and last localization values.
     */
    public clearValue(): void {
        this.pendingValue = null;
        this.lastValue = null;
        this.loadRequest = null;
    }

    /**
     * Loads the translations of the record that is just loaded, when they are what is shown.
     */
    public recordLoaded(): void {
        if (!this.isLocalizationMode())
            return;
        // not the ones of the last record until they come
        this.grid.load({});
        this.loadLocalization();
    }

    /**
     * Whether the localization grid is enabled (there are localizable fields).
     * @returns True when enabled.
     */
    public isEnabled(): boolean {
        return !!this.grid;
    }

    /**
     * Maps a source property item to the item used in the localization grid, using the
     * dialog supplied {@link EntityLocalizerOptions.mapSourceItem} callback. The callback
     * may return a modified item (e.g. with different permissions / insertable / updatable
     * flags, or `localizable: false` to skip it), or null/undefined to use the item as is.
     * @param item - Source property item.
     * @returns The item to use.
     */
    protected mapSourceItem(item: PropertyItem): PropertyItem {
        return this.options.mapSourceItem?.(item) ?? item;
    }

    /**
     * Applies the insert/update mode to the localization grid, so that insertable /
     * updatable flags and field level permissions are evaluated for the current operation.
     * The dialog calls this whenever the main property grid mode changes.
     * @param mode - The property grid mode.
     */
    public setMode(mode: PropertyGridMode): void {
        this.grid?.set_mode?.(mode);
    }

    /**
     * Whether the dialog is currently in localization mode.
     * @returns True when in localization mode.
     */
    protected isLocalizationMode(): boolean {
        return !!(this.isEnabled() && this.options.getButton()?.hasClass('pressed'));
    }

    /**
     * Whether the localization values changed since the last save.
     * @returns True when changed.
     */
    protected isLocalizationModeAndChanged(): boolean {
        // without the translations of the record, what is in the grid is not what the user changed
        if (!this.isLocalizationMode() || this.lastValue == null) {
            return false;
        }

        const newValue = this.getLocalizationGridValue();
        return JSON.stringify(this.lastValue) != JSON.stringify(newValue);
    }

    /** Takes what is edited in the localization grid, so that it is a part of the save request. */
    private takeChanges(): void {
        if (this.isLocalizationModeAndChanged())
            this.lastValue = this.pendingValue = this.getLocalizationGridValue();
    }

    /**
     * Whether there are translations that the user changed, and that are not saved yet.
     * @returns True if there are any.
     */
    public hasPendingChanges(): boolean {
        return this.pendingValue != null || this.isLocalizationModeAndChanged();
    }

    /**
     * Toggles localization mode and loads/saves localization values.
     */
    public buttonClick(): void {
        if (this.isLocalizationMode() && !this.options.validateForm()) {
            return;
        }

        this.takeChanges();

        this.options.getButton()?.toggleClass('pressed');
        this.updateInterface();
        if (this.isLocalizationMode()) {
            this.loadLocalization();
        }
    }

    /**
     * Loads localization values into the grid.
     */
    protected loadLocalization(): void {
        if (this.lastValue == null && this.options.isNew()) {
            this.grid.load({});
            this.setLocalizationGridCurrentValues();
            this.lastValue = this.getLocalizationGridValue();
            return;
        }

        if (this.lastValue != null) {
            this.grid.load(this.lastValue);
            this.setLocalizationGridCurrentValues();
            return;
        }

        const request = this.loadRequest = {};
        this.options.retrieveLocalizations().then(localizations => {
            // another record is loaded meanwhile
            if (this.loadRequest !== request || !this.grid)
                return;
            this.loadRequest = null;

            const copy = Object.assign(Object.create(null), this.options.getEntity());
            Object.entries(localizations ?? {}).forEach(([language, entity]) =>
                Object.entries(entity ?? {}).forEach(([field, value]) =>
                    copy[language + '$' + field] = value));

            this.grid.load(copy);
            this.setLocalizationGridCurrentValues();
            this.pendingValue = null;
            this.lastValue = this.getLocalizationGridValue();
        }, () => {
            // the service call shows the error. The form is shown again, as the translations can't be edited without knowing them
            if (this.loadRequest !== request || !this.grid)
                return;
            this.loadRequest = null;
            if (this.isLocalizationMode()) {
                const button = this.options.getButton();
                button.toggleClass('pressed');
                this.updateInterface();
                Fluent.trigger(button.getNode(), "updateInterface", { bubbles: false });
            }
        });
    }

    /**
     * Copies current field values into the localization grid as hints.
     */
    protected setLocalizationGridCurrentValues(): void {
        const valueByName: Record<string, any> = {};

        this.grid.enumerateItems((item, widget) => {
            if (item.name.indexOf('$') < 0 && Fluent.isInputLike(widget.domNode)) {
                valueByName[item.name] = this.options.byId(item.name).val();
                widget.element.val(valueByName[item.name]);
            }
        });

        this.grid.enumerateItems((item1, widget1) => {
            const idx = item1.name.indexOf('$');
            if (idx >= 0 && Fluent.isInputLike(widget1.domNode)) {
                const hint = valueByName[item1.name.substring(idx + 1)];
                if (hint != null && hint.length > 0) {
                    widget1.element.attr('title', hint).attr('placeholder', hint);
                }
            }
        });
    }

    /**
     * Returns the localization values from the grid, keyed by language and field.
     * @returns The localization values.
     */
    protected getLocalizationGridValue(): any {
        const value: any = {};
        this.grid.save(value);

        for (const k of Object.keys(value)) {
            if (k.indexOf('$') < 0) {
                delete value[k];
            }
        }

        return value;
    }

    /**
     * Adds pending localizations to a save request.
     * @param req - The save request to modify.
     */
    public editSaveRequest(req: SaveRequest<any>) {
        this.takeChanges();
        if (this.pendingValue != null) {
            req.Localizations = this.getPendingLocalizations();
        }
    }

    /**
     * Returns pending localizations grouped by language.
     * @returns The pending localizations.
     */
    protected getPendingLocalizations(): any {
        if (this.pendingValue == null) {
            return null;
        }

        const result: { [key: string]: any } = {};
        const langs = this.options.getLanguages();

        for (const lang of langs) {
            const entity: any = {};
            const prefix = lang.id + '$';

            for (const k of Object.keys(this.pendingValue)) {
                if (k.startsWith(prefix))
                    entity[k.substring(prefix.length)] = this.pendingValue[k];
            }

            result[lang.id] = entity;
        }

        return result;
    }

    /**
     * Updates the UI to reflect the current localization mode.
     */
    public updateInterface(): void {

        if (!this.isEnabled())
            return;

        const button = this.options.getButton()?.getNode();
        const locMode = this.isLocalizationMode();
        Fluent.toggle(this.targetLanguage, locMode);
        const inner = button?.querySelector('.button-inner');
        inner && (inner.textContent = ((locMode ? localText(EntityDialogTexts.LocalizationBack) :
            localText(EntityDialogTexts.LocalizationButton))));

        this.options.getPropertyGrid()?.toggle(!locMode);
        Fluent.toggle(this.grid?.domNode, locMode);
        Fluent.toggle(this.targetLanguage, locMode);

        const buttons = this.options.getToolButtons().filter(x => x !== button);
        if (locMode) {
            // only the visible ones are marked, so the ones that were already hidden, e.g. undelete of
            // an entity that is not deleted, are not shown when leaving localization mode
            buttons?.filter(x => !x.hidden).forEach(el => {
                el.classList.add('localization-hidden');
                el.hidden = true;
            });
        }
        else {
            buttons?.filter(x => x.classList.contains("localization-hidden")).forEach(el => {
                el.classList.remove('localization-hidden');
                el.hidden = false;
            });
        }
    }
}