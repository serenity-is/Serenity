import { BaseDialog, ClassTypeInfo, DataGrid, DeleteResponse, DialogAddonSource, DialogButton, DialogOptions, DialogType, EditorProps, EditorTypeInfo, EmailAddressEditor, EntityDialog, EntityGrid, Formatter, FormatterTypeInfo, IconClassName, IGetEditValue, ISetEditValue, ListRequest, ListResponse, PasswordEditor, PrefixedContext, PropertyDialog, PropertyItem, RenderableContent, SaveInitiator, SaveResponse, ServiceError, ServiceOptions, ServiceRequest, ServiceResponse, SettingStorage, ToolButton, Widget, WidgetProps } from '@serenity-is/corelib';
import { Column, FormatterContext, FormatterResult, GridOptions } from '@serenity-is/sleekgrid';

export declare class BasicProgressDialog<P = {}> extends BaseDialog<P> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.Extensions.">;
    private progressBar;
    constructor(props?: WidgetProps<P>);
    cancelled: boolean;
    get max(): number;
    set max(value: number);
    get value(): number;
    set value(value: number);
    get title(): string;
    set title(value: string);
    cancelTitle: string;
    protected getDialogButtons(): {
        text: string;
        class: string;
        click: () => void;
    }[];
    protected getDialogOptions(): DialogOptions;
    protected initDialog(): void;
    protected onDialogClose(result?: string): void;
    protected renderContents(): any;
}
export declare class BulkServiceAction {
    protected keys: string[];
    protected queue: string[];
    protected queueIndex: number;
    protected progressDialog: BasicProgressDialog;
    protected pendingRequests: number;
    protected completedRequests: number;
    protected errorByKey: Record<string, ServiceError>;
    private successCount;
    private errorCount;
    done: () => void;
    protected createProgressDialog(): void;
    protected getConfirmationFormat(): string;
    protected getConfirmationMessage(targetCount: any): string;
    protected confirm(targetCount: any, action: any): void;
    protected getNothingToProcessMessage(): string;
    protected nothingToProcess(): void;
    protected getParallelRequests(): number;
    protected getBatchSize(): number;
    protected startParallelExecution(): void;
    protected serviceCallCleanup(): void;
    protected executeForBatch(batch: string[]): void;
    protected executeNextBatch(): void;
    protected getAllHadErrorsFormat(): string;
    protected showAllHadErrors(): void;
    protected getSomeHadErrorsFormat(): string;
    protected showSomeHadErrors(): void;
    protected getAllSuccessFormat(): string;
    protected showAllSuccess(): void;
    protected showResults(): void;
    execute(keys: string[]): void;
    get_successCount(): number;
    set_successCount(value: number): void;
    get_errorCount(): number;
    set_errorCount(value: number): void;
}
/**
 * A source of the addons of the dialogs (see DialogAddons.addSource of corelib) that asks the providers of the server
 * (IDialogAddonProvider) with the DialogAddon service, e.g. for the History tab of the audit log. An entity type that
 * the server can't give the addons of has none.
 */
export declare const serverDialogAddonSource: DialogAddonSource;
export interface EntityLink {
    DialogType?: string;
    DialogId?: any;
    DialogTab?: string;
    Url?: string;
    Title?: string;
}
/**
 * Whether a link of a record can be opened: it has a dialog type that is registered or can be loaded lazily on this
 * page, or a page. A link that has neither is shown as text instead.
 */
export declare function canOpenEntityLink(link: EntityLink | null | undefined): boolean;
/**
 * Selects a tab of an entity dialog, after the record is loaded, e.g. "Notes". It waits for the tab for a while, as the
 * addons of the dialog can add it later, and does nothing when the dialog has no such tab.
 * @param dialog - The dialog.
 * @param tabKey - The key of the tab.
 */
export declare function selectDialogTab(dialog: any, tabKey: string): void;
/**
 * Opens the record of a link, as the server resolved it (see IEntityLinkResolver): its dialog in place, on its tab if
 * the link has one, when the page has the dialog, else its page.
 * @returns The dialog that was opened, if any.
 */
export declare function openEntityLink(link: EntityLink | null | undefined): Promise<any>;
export interface ExcelExportOptions {
    grid: DataGrid<any, any>;
    service: string;
    onViewSubmit?: () => boolean;
    editRequest?: (request: ListRequest) => ListRequest;
    title?: string;
    hint?: string;
    separator?: boolean;
}
export declare namespace ExcelExportHelper {
    function createToolButton(options: ExcelExportOptions): ToolButton;
}
export interface jsPDF {
    new (...args: any[]): jsPDF.jsPDFInstance;
    API?: {
        autoTable?: any;
    };
}
export declare namespace jsPDF {
    export interface jsPDFInstance {
        autoPrint?: () => any;
        autoTableEndPosY?: number;
        autoTableHtmlToJson?(table: HTMLElement): any;
        autoTable?(options: jsPDF.AutoTableOptions): any;
        autoTableText?(text: string, x: number, y: number, styles: jsPDF.AutoTableStyles): any;
        setFontSize?(size: number): any;
        setFont?(fontName: string, fontStyle?: string): any;
        internal?: {
            pageSize?: {
                width: number;
                height: number;
            };
        };
        output?(type: string, options?: any): any;
        putTotalPages?(totalPagesString: string): any;
        save?(fileName: string): any;
    }
    export interface AutoTableColumn {
        title?: string;
        dataKey?: string;
    }
    export interface AutoTableOptions {
        tableWidth?: 'wrap';
        theme?: 'striped' | 'grid' | 'plain';
        startY?: number;
        styles?: AutoTableStyles;
        headerStyles?: AutoTableStyles;
        bodyStyles?: AutoTableStyles;
        columnStyles?: {
            [dataKey: string]: AutoTableStyles;
        };
        margin?: AutoTableMargin;
        didDrawCell?: (data: CellHookData) => void;
        didDrawPage?: (data: HookData) => void;
        head?: [(AutoTableColumn | string)[]];
        body?: {}[];
    }
    interface HookData {
        table?: any;
        pageNumber?: number;
        pageCount?: number;
        settings?: {};
        doc?: any;
        cursor?: {
            x?: number;
            y?: number;
        };
    }
    export interface CellHookData extends HookData {
        cell?: {
            x?: number;
            y?: number;
        };
        row?: any;
        column?: AutoTableColumn;
        section?: 'head' | 'body' | 'foot';
    }
    export interface AutoTableMargin {
        horizontal?: number;
        top?: number;
        left?: number;
        right?: number;
        bottom?: number;
    }
    export interface AutoTableStyles {
        cellPadding?: number;
        fontSize?: number;
        font?: string;
        lineColor?: number | number[];
        lineWidth?: number;
        lineHeight?: number;
        fontStyle?: string;
        fillColor?: number | number[];
        textColor?: number | number[];
        halign?: 'left' | 'center' | 'right';
        valign?: 'top' | 'middle' | 'bottom';
        fillStyle?: 'S' | 'F' | 'DF';
        rowHeight?: number;
        columnWidth?: 'auto' | 'wrap' | number;
        cellWidth?: 'auto' | 'wrap' | number;
        overflow?: 'linebreak';
    }
    export {};
}
/**
 * The header of a list request whose records the browser writes to a file itself, with the format of the file, e.g. "pdf",
 * so the audit log of the server has the export, see AuditExportFilter.
 */
export declare const browserExportHeader = "X-Serenity-Browser-Export";
export interface PdfExportOptions {
    grid: DataGrid<any, any>;
    onViewSubmit?: () => boolean;
    title?: string;
    hint?: string;
    separator?: boolean;
    reportTitle?: string;
    titleTop?: number;
    titleFontSize?: number;
    fileName?: string;
    pageNumbers?: boolean;
    columnTitles?: {
        [key: string]: string;
    };
    tableOptions?: jsPDF.AutoTableOptions;
    output?: string;
    autoPrint?: boolean;
    printDateTimeHeader?: boolean;
    /** The columns to export, in their order, instead of the visible columns of the grid. */
    columns?: Column[];
    /**
     * The list request to export the records of, instead of the one of the grid, e.g. of its selected records.
     * The grid is then not asked to submit, and its paging is replaced to export all the records.
     */
    request?: ListRequest;
    /** Stops the export when it is aborted, e.g. as the dialog that started it is closed. */
    signal?: AbortSignal;
}
export declare namespace PdfExportHelper {
    /**
     * Exports the records of a grid to a PDF file. It shows its own errors.
     * @returns Whether the file is written, once it is, or it failed.
     */
    function exportToPdf(options: PdfExportOptions): Promise<boolean>;
    function createToolButton(options: PdfExportOptions): ToolButton;
}
export declare class DeleteRowActionFormatter implements Formatter {
    static [Symbol.typeInfo]: FormatterTypeInfo<"Serenity.Extensions.">;
    format(ctx: FormatterContext): FormatterResult;
}
export declare class EnumSelectFormatter implements Formatter {
    readonly props: {
        enumKey?: string;
        allowClear?: boolean;
        emptyItemText?: string;
    };
    static [Symbol.typeInfo]: FormatterTypeInfo<"Serenity.Extensions.">;
    constructor(props?: {
        enumKey?: string;
        allowClear?: boolean;
        emptyItemText?: string;
    });
    format(ctx: FormatterContext): FormatterResult;
    get enumKey(): string;
    set enumKey(value: string);
    get allowClear(): boolean;
    set allowClear(value: boolean);
    get emptyItemText(): string;
    set emptyItemText(value: string);
}
export declare class SingleLineTextFormatter implements Formatter {
    static [Symbol.typeInfo]: FormatterTypeInfo<"Serenity.Extensions.">;
    format(ctx: FormatterContext): FormatterResult;
    /** Gets the text of a value that may have HTML in it, in a single line. The text is HTML encoded. */
    static formatValue(value: string): string;
    private static toText;
}
export declare abstract class GridEditorDialog<TEntity, P = {}> extends EntityDialog<TEntity, P> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.Extensions.">;
    protected getIdProperty(): string;
    onSave: (options: ServiceOptions<SaveResponse>, callback: (response: SaveResponse) => void, initiator: SaveInitiator) => PromiseLike<SaveResponse>;
    onDelete: (options: ServiceOptions<DeleteResponse>, callback: (response: DeleteResponse) => void) => PromiseLike<DeleteResponse>;
    destroy(): void;
    protected updateInterface(): void;
    protected canSaveAndNew(): boolean;
    protected saveHandler(options: ServiceOptions<SaveResponse>, callback: (response: SaveResponse) => void, initiator: SaveInitiator): PromiseLike<SaveResponse>;
    protected deleteHandler(options: ServiceOptions<DeleteResponse>, callback: (response: DeleteResponse) => void): PromiseLike<DeleteResponse>;
}
export declare abstract class GridEditorBase<TEntity, P = {}> extends EntityGrid<TEntity, P> implements IGetEditValue, ISetEditValue {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.Extensions.">;
    static createDefaultElement(): HTMLDivElement;
    /** Gets the id property name. Returns it from getRowDefinition() if available, or the default __id.
     * For connected mode, this should be the actual id property name of the entity, or getRowDefinition
     * should be implemented.
     */
    protected getIdProperty(): string;
    /**
     * Gets the dialog type to be used for editing entities. This method must be overridden in the grid editor class to return
     * the dialog type that extends GridEditorDialog<TEntity> and has the same TEntity type with the grid editor.
     */
    protected getDialogType(): DialogType | PromiseLike<DialogType>;
    /** Next ID value for in memory editing mode */
    protected nextId: number;
    constructor(props: EditorProps<P>);
    /**
     * Gets the id value of the entity. If the entity is null, returns null.
     * @param entity
     * @deprecated Use itemId method instead
     */
    protected id(entity: TEntity): any;
    /**
     * Gets next id value for in-memory editing mode. It is a number prefixed with a backtick.
     */
    getNextId(): string;
    /**
     * Sets the id value of the entity for in-memory editing mode.
     * @param entity Entity to set the id value
     */
    setNewId(entity: TEntity): TEntity;
    /**
     * This is called from the editor dialog's save handler to save the entity.
     * @param opt Save options
     * @param callback An optional callback to call after the entity is saved, usually same with the opt.onSuccess
     * Note that this is not called in connected mode to avoid double execution.
     */
    protected save(opt: ServiceOptions<any>, callback?: (r: ServiceResponse) => void, initiator?: SaveInitiator): Promise<SaveResponse>;
    protected getCreateServiceMethod(): string;
    protected getDeleteServiceMethod(): string;
    protected getUpdateServiceMethod(): string;
    /**
     * This is called from the editor dialog's delete handler to delete the entity.
     * @param opt Delete service call options
     * @param callback An optional callback to call after the entity is deleted, usually same with the opt.onSuccess
     * Note that this is not called in connected mode to avoid double execution.
     */
    protected delete(opt: ServiceOptions<any>, callback?: (r: ServiceResponse) => void): Promise<DeleteResponse>;
    /**
     * Deletes the entity locally with the given id. If connected mode is on, this does nothing and returns true.
     */
    protected deleteEntity(id: any): (boolean | Promise<boolean>);
    /**
     * Called before saving an entity from the dialog. If the function returns false,
     * the entity will not be saved. Row is the entity to be saved and id is the id of the entity.
     * If the id is null, it is a new entity (insert mode), otherwise it is an existing entity (update mode).
     */
    protected validateEntity(row: TEntity, id: any): (boolean | Promise<boolean>);
    /**
     * Gets a new entity instance to be used for creating new entities.
     */
    protected getNewEntity(): TEntity;
    protected getButtons(): ToolButton[];
    /**
     * This method is overridden to intercept the dialog creation and pass the handlers for save/delete operations.
     * @param entityOrId Entity or id of the entity to be edited
     */
    protected editItem(entityOrId: any): void;
    /**
     * Sets the editor value in target object. If connected mode is on the value is not set.
     * @param property Property item
     * @param target Target object
     */
    getEditValue(property: PropertyItem, target: any): void;
    /**
     * Gets the editor value from source object. If connected mode is on the value is not read.
     */
    setEditValue(source: any, property: PropertyItem): void;
    /**
     * Gets the value of the grid editor. Unlike getEditValue, this method returns the actual array of entities
     * whether connected mode is on or off.
     */
    get value(): TEntity[];
    /**
     * Sets the value of the grid editor. Unlike setEditValue, this method sets entities
     * whether connected mode is on or off.
     */
    set value(value: TEntity[]);
    /**
     * Returns true only in connected mode, otherwise false.
     */
    protected getGridCanLoad(): boolean;
    /**
     * As grid editor works in memory editing mode by default, it does not use pager.
     */
    protected usePager(): boolean;
    /**
     * No title by default for grid editors
     */
    protected getInitialTitle(): any;
    private _connectedMode;
    get connectedMode(): boolean;
    /**
     * Sets the connected mode of the grid editor. By default it is false, e.g. it is disconnected/in-memory editing mode.
     * Connected mode should only be enabled when the dialog containing grid editor is in edit mode, e.g.
     * a master entity ID is available. In connected mode, the grid editor will load and save data from/to
     * services directly, instead of in-memory editing, and validateEntity, deleteEntity, save, delete methods
     * will still be called but they should check the connectedMode property before trying to perform in-memory logic.
     * In the form, set [MinSelectLevel(SelectLevel.Explicit)] attribute to the grid editor property so that it is not
     * loaded by MasterDetailRelation behavior when the master dialog is in edit mode.
     */
    set connectedMode(value: boolean);
    /**
     * Override this method to perform additional operations when connected mode is switched on/off.
     * By default it sets the items to empty array when connected mode is switched on/off.
     */
    protected connectedModeChanged(): void;
    /**
     * Update UI elements based on the connected mode. In connected mode, quick search and refresh buttons are visible,
     * and the grid editor has "connected-mode" css class.
     */
    updateInterface(): void;
    /**
     * Validates the connected mode support for the grid editor. Checks that the id property is not "__id" and
     * one of getService, getServiceMethod, getServiceUrl methods are overridden to return the service URL of the entity.
     */
    protected checkConnectedModeSupport(): void;
    /**
     * Validates the dialog type returned from getDialogType method of the grid editor.
     * It must be a subclass of GridEditorDialog<TEntity>, its id property must match with the grid editor's id property, and
     * its getService() method must return the same service URL with the grid editor's getService() method.
     *
     * @param dlg Dialog
     */
    protected checkDialogType(dlg: any): GridEditorDialog<TEntity>;
}
/** How hard a password is to guess, see estimatePasswordStrength. */
export declare const enum PasswordStrengthLevel {
    None = 0,
    Weak = 1,
    Fair = 2,
    Good = 3,
    Strong = 4
}
/**
 * Estimates how hard a password is to guess, from what somebody who guesses would try first: words that many passwords
 * have, also with look-alikes such as "p4ssw0rd", what the user typed in the other fields, years, keyboard rows, repeated
 * characters, and letters that read like a word. It is an estimate to nudge people to a better password, and not a rule.
 * @param password - The password.
 * @param userInputs - What is easy to find out about the user, e.g. the username and the email address.
 */
export declare function estimatePasswordStrength(password: string, userInputs?: (string | null | undefined)[]): PasswordStrengthLevel;
/** The options of the indicator of a password field, see addPasswordStrengthIndicator. */
export interface PasswordStrengthIndicatorOptions {
    /** The field where the password is typed again, which adds a line that tells whether they are the same. */
    confirm?: PasswordEditor;
    /** What is easy to find out about the user, e.g. the username and the email, which make a password weak. */
    userInputs?: () => (string | null | undefined)[];
}
/** The element of the indicator of a password field. */
export interface PasswordStrengthIndicatorElement extends HTMLElement {
    /** Shows the current password again, after something other than typing changes it, or whether it is required. */
    update(): void;
}
/**
 * Shows what a new password needs under its field, before the form is submitted, and how strong it is: the rules that the
 * application has, each with a check mark once the password meets it, and a bar for its strength. The rules are only shown;
 * addPasswordStrengthValidation is what enforces them. A password that can be left empty, e.g. of an existing user, has no
 * indicator until something is typed.
 * @param password - The field of the new password.
 * @param options - The options.
 * @returns The indicator.
 */
export declare function addPasswordStrengthIndicator(password: PasswordEditor, options?: PasswordStrengthIndicatorOptions): PasswordStrengthIndicatorElement;
export interface PasswordStrengthRules {
    MinPasswordLength?: number;
    RequireDigit?: boolean;
    RequireLowercase?: boolean;
    RequireNonAlphanumeric?: boolean;
    RequireUppercase?: boolean;
}
export declare function getPasswordStrengthRules(): Promise<PasswordStrengthRules>;
/** A rule that the application has for passwords, see getPasswordRequirements. */
export interface PasswordRequirement {
    /** The rule in a few words, for a list, e.g. "At least 8 characters". */
    text: string;
    /** What a password that doesn't meet it is told, e.g. "The password must contain at least 8 characters.". */
    message: string;
    /** Whether a password meets it. */
    isMet: (password: string) => boolean;
}
/**
 * The rules that are on, in the order of a list. They are the ones that PasswordStrengthValidator checks at the server.
 * @param rules - The rules of the application, see getPasswordStrengthRules.
 */
export declare function getPasswordRequirements(rules: PasswordStrengthRules): PasswordRequirement[];
export declare function addPasswordStrengthValidation(passwordEditor: PasswordEditor, uniqueName?: string): void;
export declare class ReportDialog<P extends ReportDialogOptions = ReportDialogOptions> extends BaseDialog<P> {
    #private;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.Extensions.">;
    private report;
    private propertyGrid;
    constructor(props: WidgetProps<P>);
    /**
     * Initializes a dialog that defers its initialization (see Widget.isDeferredInit): its contents and toolbar, and then
     * what the constructor does for the others.
     */
    protected deferredInit(): void | PromiseLike<void>;
    protected getDialogButtons(): any;
    protected createPropertyGrid(): void;
    protected loadReport(reportKey: string): void;
    protected updateInterface(): void;
    executeReport(target: string, ext: string, download: boolean): void;
    protected getToolbarButtons(): ToolButton[];
    protected renderContents(): any;
}
export interface ReportDialogOptions {
    reportKey: string;
    /** The parameters to open the report with. The ones that are not given have their initial values. */
    params?: any;
}
export interface ReportExecuteOptions {
    reportKey: string;
    download?: boolean;
    extension?: 'pdf' | 'htm' | 'html' | 'xlsx' | 'csv' | 'docx';
    getParams?: () => any;
    params?: {
        [key: string]: any;
    };
    target?: string;
}
export interface ReportButtonOptions extends ReportExecuteOptions {
    title?: string;
    cssClass?: string;
    icon?: IconClassName;
}
export declare namespace ReportHelper {
    function createToolButton(options: ReportButtonOptions): ToolButton;
    function execute(options: ReportExecuteOptions): void;
}
export declare class ReportPage<P = {}> extends Widget<P> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.Extensions.">;
    constructor(props: WidgetProps<P>);
    protected updateMatchFlags(text: string): void;
    protected reportLinkClick(e: Event): void;
}
export declare const AccountRateLimitTexts: {
    asKey(): typeof AccountRateLimitTexts;
    asTry(): typeof AccountRateLimitTexts;
    readonly InvalidResetToken: string;
    ListExport: {
        asKey(): typeof AccountRateLimitTexts.ListExport;
        asTry(): typeof AccountRateLimitTexts.ListExport;
        readonly ColumnsOfAnotherList: string;
        readonly NoColumns: string;
        readonly NotAList: string;
        readonly NotAllowed: string;
        readonly TooManyExports: string;
        readonly TooManyRows: string;
        readonly UnknownColumn: string;
        readonly UnknownColumns: string;
        readonly UnknownFormat: string;
    };
    readonly MinRequiredPasswordLength: string;
    readonly NewPasswordSameAsOld: string;
    readonly PasswordConfirmMismatch: string;
    readonly PasswordManagedByDirectory: string;
    readonly PasswordStrengthRequireDigit: string;
    readonly PasswordStrengthRequireLowercase: string;
    readonly PasswordStrengthRequireNonAlphanumeric: string;
    readonly PasswordStrengthRequireUppercase: string;
    PermissionGrant: {
        asKey(): typeof AccountRateLimitTexts.PermissionGrant;
        asTry(): typeof AccountRateLimitTexts.PermissionGrant;
        readonly NotHeld: string;
        readonly NotListed: string;
        readonly SuperAdminOnly: string;
        readonly SuperAdminUsername: string;
        readonly UserNotHeld: string;
        readonly UserSuperAdmin: string;
    };
    readonly TooManyRequests: string;
    readonly UserPasswordNotChangeable: string;
    UserPreference: {
        asKey(): typeof AccountRateLimitTexts.UserPreference;
        asTry(): typeof AccountRateLimitTexts.UserPreference;
        readonly TooMany: string;
        readonly ValueTooLong: string;
    };
};
export declare const AccountSetupTexts: {
    asKey(): typeof AccountSetupTexts;
    asTry(): typeof AccountSetupTexts;
    readonly PasswordChangeRequired: string;
    readonly PasswordChangeRequiredHint: string;
    readonly PasswordChangeRequiredTitle: string;
};
export declare const BasicProgressDialogTexts: {
    asKey(): typeof BasicProgressDialogTexts;
    asTry(): typeof BasicProgressDialogTexts;
    readonly CancelTitle: string;
    readonly PleaseWait: string;
};
export declare const BulkServiceActionTexts: {
    asKey(): typeof BulkServiceActionTexts;
    asTry(): typeof BulkServiceActionTexts;
    readonly AllHadErrorsFormat: string;
    readonly AllSuccessFormat: string;
    readonly ConfirmationFormat: string;
    readonly ErrorCount: string;
    readonly NothingToProcess: string;
    readonly SomeHadErrorsFormat: string;
    readonly SuccessCount: string;
};
export interface ChangePasswordForm {
    OldPassword: PasswordEditor;
    NewPassword: PasswordEditor;
    ConfirmPassword: PasswordEditor;
}
export declare class ChangePasswordForm extends PrefixedContext {
    static readonly formKey = "Serenity.Extensions.ChangePasswordRequest";
    private static init;
    constructor(...args: ConstructorParameters<typeof PrefixedContext>);
}
export declare const ChangePasswordFormTexts: {
    asKey(): typeof ChangePasswordFormTexts;
    asTry(): typeof ChangePasswordFormTexts;
    readonly FormTitle: string;
    readonly SubmitButton: string;
    readonly Success: string;
};
export interface ChangePasswordRequest extends ServiceRequest {
    OldPassword?: string;
    NewPassword?: string;
    ConfirmPassword?: string;
}
export declare const ChangePasswordValidationTexts: {
    asKey(): typeof ChangePasswordValidationTexts;
    asTry(): typeof ChangePasswordValidationTexts;
    readonly InvalidResetToken: string;
    ListExport: {
        asKey(): typeof ChangePasswordValidationTexts.ListExport;
        asTry(): typeof ChangePasswordValidationTexts.ListExport;
        readonly ColumnsOfAnotherList: string;
        readonly NoColumns: string;
        readonly NotAList: string;
        readonly NotAllowed: string;
        readonly TooManyExports: string;
        readonly TooManyRows: string;
        readonly UnknownColumn: string;
        readonly UnknownColumns: string;
        readonly UnknownFormat: string;
    };
    readonly MinRequiredPasswordLength: string;
    readonly NewPasswordSameAsOld: string;
    readonly PasswordConfirmMismatch: string;
    readonly PasswordManagedByDirectory: string;
    readonly PasswordStrengthRequireDigit: string;
    readonly PasswordStrengthRequireLowercase: string;
    readonly PasswordStrengthRequireNonAlphanumeric: string;
    readonly PasswordStrengthRequireUppercase: string;
    PermissionGrant: {
        asKey(): typeof ChangePasswordValidationTexts.PermissionGrant;
        asTry(): typeof ChangePasswordValidationTexts.PermissionGrant;
        readonly NotHeld: string;
        readonly NotListed: string;
        readonly SuperAdminOnly: string;
        readonly SuperAdminUsername: string;
        readonly UserNotHeld: string;
        readonly UserSuperAdmin: string;
    };
    readonly TooManyRequests: string;
    readonly UserPasswordNotChangeable: string;
    UserPreference: {
        asKey(): typeof ChangePasswordValidationTexts.UserPreference;
        asTry(): typeof ChangePasswordValidationTexts.UserPreference;
        readonly TooMany: string;
        readonly ValueTooLong: string;
    };
};
export interface DialogAddon {
    Key?: string;
    Placement?: string;
    Title?: string;
    Icon?: string;
    Hint?: string;
    Order?: number;
    Component?: string;
    Url?: string;
    Target?: string;
    VisibleOnTab?: string;
    ShowForNew?: boolean;
    Options?: {
        [key: string]: any;
    };
}
export interface DialogAddonListRequest extends ServiceRequest {
    EntityType?: string;
}
export interface DialogAddonListResponse extends ServiceResponse {
    Addons?: DialogAddon[];
}
export declare namespace DialogAddonService {
    const baseUrl = "Extensions/DialogAddon";
    function List(request: DialogAddonListRequest, onSuccess?: (response: DialogAddonListResponse) => void, opt?: ServiceOptions<any>): PromiseLike<DialogAddonListResponse>;
    const Methods: {
        readonly List: "Extensions/DialogAddon/List";
    };
}
export declare const DialogUtilsTexts: {
    asKey(): typeof DialogUtilsTexts;
    asTry(): typeof DialogUtilsTexts;
    readonly PendingChangesConfirmation: string;
    readonly PendingChangesUnloadWarning: string;
};
export interface ExcelImportRequest extends ServiceRequest {
    FileName?: string;
}
export interface ExcelImportResponse extends ServiceResponse {
    Inserted?: number;
    Updated?: number;
    ErrorList?: string[];
}
export declare const ExtensionsTexts: {
    Controls: {
        asKey(): typeof ExtensionsTexts.Controls;
        asTry(): typeof ExtensionsTexts.Controls;
        PasswordStrength: {
            asKey(): typeof ExtensionsTexts.Controls.PasswordStrength;
            asTry(): typeof ExtensionsTexts.Controls.PasswordStrength;
            readonly Confirmed: string;
            readonly Digit: string;
            readonly Fair: string;
            readonly Good: string;
            readonly Lowercase: string;
            readonly MinLength: string;
            readonly RuleMet: string;
            readonly RuleNotMet: string;
            readonly Rules: string;
            readonly Strength: string;
            readonly Strong: string;
            readonly Symbol: string;
            readonly Uppercase: string;
            readonly Weak: string;
        };
        PdfExport: {
            asKey(): typeof ExtensionsTexts.Controls.PdfExport;
            asTry(): typeof ExtensionsTexts.Controls.PdfExport;
            readonly PartialList: string;
        };
        ReportDialog: {
            asKey(): typeof ExtensionsTexts.Controls.ReportDialog;
            asTry(): typeof ExtensionsTexts.Controls.ReportDialog;
            readonly PageTitle: string;
            readonly Preview: string;
            readonly Report: string;
            readonly Run: string;
        };
    };
    Db: {
        asKey(): typeof ExtensionsTexts.Db;
        asTry(): typeof ExtensionsTexts.Db;
        Common: {
            asKey(): typeof ExtensionsTexts.Db.Common;
            asTry(): typeof ExtensionsTexts.Db.Common;
            UserPreference: {
                asKey(): typeof ExtensionsTexts.Db.Common.UserPreference;
                asTry(): typeof ExtensionsTexts.Db.Common.UserPreference;
                readonly EntityPlural: string;
                readonly EntitySingular: string;
                readonly Name: string;
                readonly PreferenceType: string;
                readonly UserId: string;
                readonly UserPreferenceId: string;
                readonly Value: string;
            };
        };
    };
    Forms: {
        asKey(): typeof ExtensionsTexts.Forms;
        asTry(): typeof ExtensionsTexts.Forms;
        Membership: {
            asKey(): typeof ExtensionsTexts.Forms.Membership;
            asTry(): typeof ExtensionsTexts.Forms.Membership;
            AccountSetup: {
                asKey(): typeof ExtensionsTexts.Forms.Membership.AccountSetup;
                asTry(): typeof ExtensionsTexts.Forms.Membership.AccountSetup;
                readonly PasswordChangeRequired: string;
                readonly PasswordChangeRequiredHint: string;
                readonly PasswordChangeRequiredTitle: string;
            };
            ChangePassword: {
                asKey(): typeof ExtensionsTexts.Forms.Membership.ChangePassword;
                asTry(): typeof ExtensionsTexts.Forms.Membership.ChangePassword;
                readonly FormTitle: string;
                readonly SubmitButton: string;
                readonly Success: string;
            };
            ForgotPassword: {
                asKey(): typeof ExtensionsTexts.Forms.Membership.ForgotPassword;
                asTry(): typeof ExtensionsTexts.Forms.Membership.ForgotPassword;
                readonly FormInfo: string;
                readonly FormTitle: string;
                readonly SubmitButton: string;
                readonly SuccessMessage: string;
            };
            Impersonation: {
                asKey(): typeof ExtensionsTexts.Forms.Membership.Impersonation;
                asTry(): typeof ExtensionsTexts.Forms.Membership.Impersonation;
                readonly Restricted: string;
            };
            MyAccount: {
                asKey(): typeof ExtensionsTexts.Forms.Membership.MyAccount;
                asTry(): typeof ExtensionsTexts.Forms.Membership.MyAccount;
                readonly ChangePasswordDescription: string;
                readonly ChangePasswordRequired: string;
                readonly PasswordTitle: string;
                readonly SetPasswordDescription: string;
            };
            ResetPassword: {
                asKey(): typeof ExtensionsTexts.Forms.Membership.ResetPassword;
                asTry(): typeof ExtensionsTexts.Forms.Membership.ResetPassword;
                readonly EmailSubject: string;
                readonly FormTitle: string;
                readonly SubmitButton: string;
                readonly Success: string;
            };
            SetPassword: {
                asKey(): typeof ExtensionsTexts.Forms.Membership.SetPassword;
                asTry(): typeof ExtensionsTexts.Forms.Membership.SetPassword;
                readonly ElevatedActionsMessage: string;
                readonly EmailSentMessage: string;
                readonly EmailToSetPasswordMessage: string;
                readonly PageTitle: string;
                readonly SendEmailButton: string;
            };
        };
    };
    Site: {
        asKey(): typeof ExtensionsTexts.Site;
        asTry(): typeof ExtensionsTexts.Site;
        BasicProgressDialog: {
            asKey(): typeof ExtensionsTexts.Site.BasicProgressDialog;
            asTry(): typeof ExtensionsTexts.Site.BasicProgressDialog;
            readonly CancelTitle: string;
            readonly PleaseWait: string;
        };
        BulkServiceAction: {
            asKey(): typeof ExtensionsTexts.Site.BulkServiceAction;
            asTry(): typeof ExtensionsTexts.Site.BulkServiceAction;
            readonly AllHadErrorsFormat: string;
            readonly AllSuccessFormat: string;
            readonly ConfirmationFormat: string;
            readonly ErrorCount: string;
            readonly NothingToProcess: string;
            readonly SomeHadErrorsFormat: string;
            readonly SuccessCount: string;
        };
        Dialogs: {
            asKey(): typeof ExtensionsTexts.Site.Dialogs;
            asTry(): typeof ExtensionsTexts.Site.Dialogs;
            readonly PendingChangesConfirmation: string;
            readonly PendingChangesUnloadWarning: string;
        };
        Translation: {
            asKey(): typeof ExtensionsTexts.Site.Translation;
            asTry(): typeof ExtensionsTexts.Site.Translation;
            readonly AllTextsAlreadyTranslated: string;
            readonly Assembly: string;
            readonly CopyFailMessage: string;
            readonly CopySourceTranslations: string;
            readonly CopySuccessMessage: string;
            readonly CopyTargetTranslations: string;
            readonly CustomText: string;
            readonly EntityPlural: string;
            readonly HasTranslation: string;
            readonly Key: string;
            readonly OverrideConfirmation: string;
            readonly SaveChangesButton: string;
            readonly SaveSuccessMessage: string;
            readonly SourceLanguage: string;
            readonly SourceTargetLanguageSame: string;
            readonly SourceText: string;
            readonly TargetLanguage: string;
            readonly TargetLanguageRequired: string;
            readonly TargetText: string;
            readonly TranslateAllText: string;
            readonly TranslateText: string;
            readonly TranslateTextConfirmation: string;
            readonly TranslateTextDisabled: string;
            readonly UserTranslated: string;
        };
    };
    Validation: {
        asKey(): typeof ExtensionsTexts.Validation;
        asTry(): typeof ExtensionsTexts.Validation;
        readonly InvalidResetToken: string;
        ListExport: {
            asKey(): typeof ExtensionsTexts.Validation.ListExport;
            asTry(): typeof ExtensionsTexts.Validation.ListExport;
            readonly ColumnsOfAnotherList: string;
            readonly NoColumns: string;
            readonly NotAList: string;
            readonly NotAllowed: string;
            readonly TooManyExports: string;
            readonly TooManyRows: string;
            readonly UnknownColumn: string;
            readonly UnknownColumns: string;
            readonly UnknownFormat: string;
        };
        readonly MinRequiredPasswordLength: string;
        readonly NewPasswordSameAsOld: string;
        readonly PasswordConfirmMismatch: string;
        readonly PasswordManagedByDirectory: string;
        readonly PasswordStrengthRequireDigit: string;
        readonly PasswordStrengthRequireLowercase: string;
        readonly PasswordStrengthRequireNonAlphanumeric: string;
        readonly PasswordStrengthRequireUppercase: string;
        PermissionGrant: {
            asKey(): typeof ExtensionsTexts.Validation.PermissionGrant;
            asTry(): typeof ExtensionsTexts.Validation.PermissionGrant;
            readonly NotHeld: string;
            readonly NotListed: string;
            readonly SuperAdminOnly: string;
            readonly SuperAdminUsername: string;
            readonly UserNotHeld: string;
            readonly UserSuperAdmin: string;
        };
        readonly TooManyRequests: string;
        readonly UserPasswordNotChangeable: string;
        UserPreference: {
            asKey(): typeof ExtensionsTexts.Validation.UserPreference;
            asTry(): typeof ExtensionsTexts.Validation.UserPreference;
            readonly TooMany: string;
            readonly ValueTooLong: string;
        };
    };
};
export interface ForgotPasswordForm {
    Email: EmailAddressEditor;
}
export declare class ForgotPasswordForm extends PrefixedContext {
    static readonly formKey = "Serenity.Extensions.ForgotPasswordRequest";
    private static init;
    constructor(...args: ConstructorParameters<typeof PrefixedContext>);
}
export declare const ForgotPasswordFormTexts: {
    asKey(): typeof ForgotPasswordFormTexts;
    asTry(): typeof ForgotPasswordFormTexts;
    readonly FormInfo: string;
    readonly FormTitle: string;
    readonly SubmitButton: string;
    readonly SuccessMessage: string;
};
export interface ForgotPasswordRequest extends ServiceRequest {
    Email?: string;
}
export interface GetNextNumberRequest extends ServiceRequest {
    Prefix?: string;
    Length?: number;
}
export interface GetNextNumberResponse extends ServiceResponse {
    Number?: number;
    Serial?: string;
}
export declare const ImpersonationTexts: {
    asKey(): typeof ImpersonationTexts;
    asTry(): typeof ImpersonationTexts;
    readonly Restricted: string;
};
export declare const MyAccountTexts: {
    asKey(): typeof MyAccountTexts;
    asTry(): typeof MyAccountTexts;
    readonly ChangePasswordDescription: string;
    readonly ChangePasswordRequired: string;
    readonly PasswordTitle: string;
    readonly SetPasswordDescription: string;
};
export declare const PasswordStrengthIndicatorTexts: {
    asKey(): typeof PasswordStrengthIndicatorTexts;
    asTry(): typeof PasswordStrengthIndicatorTexts;
    readonly Confirmed: string;
    readonly Digit: string;
    readonly Fair: string;
    readonly Good: string;
    readonly Lowercase: string;
    readonly MinLength: string;
    readonly RuleMet: string;
    readonly RuleNotMet: string;
    readonly Rules: string;
    readonly Strength: string;
    readonly Strong: string;
    readonly Symbol: string;
    readonly Uppercase: string;
    readonly Weak: string;
};
export declare const PasswordStrengthValidationTexts: {
    asKey(): typeof PasswordStrengthValidationTexts;
    asTry(): typeof PasswordStrengthValidationTexts;
    readonly InvalidResetToken: string;
    ListExport: {
        asKey(): typeof PasswordStrengthValidationTexts.ListExport;
        asTry(): typeof PasswordStrengthValidationTexts.ListExport;
        readonly ColumnsOfAnotherList: string;
        readonly NoColumns: string;
        readonly NotAList: string;
        readonly NotAllowed: string;
        readonly TooManyExports: string;
        readonly TooManyRows: string;
        readonly UnknownColumn: string;
        readonly UnknownColumns: string;
        readonly UnknownFormat: string;
    };
    readonly MinRequiredPasswordLength: string;
    readonly NewPasswordSameAsOld: string;
    readonly PasswordConfirmMismatch: string;
    readonly PasswordManagedByDirectory: string;
    readonly PasswordStrengthRequireDigit: string;
    readonly PasswordStrengthRequireLowercase: string;
    readonly PasswordStrengthRequireNonAlphanumeric: string;
    readonly PasswordStrengthRequireUppercase: string;
    PermissionGrant: {
        asKey(): typeof PasswordStrengthValidationTexts.PermissionGrant;
        asTry(): typeof PasswordStrengthValidationTexts.PermissionGrant;
        readonly NotHeld: string;
        readonly NotListed: string;
        readonly SuperAdminOnly: string;
        readonly SuperAdminUsername: string;
        readonly UserNotHeld: string;
        readonly UserSuperAdmin: string;
    };
    readonly TooManyRequests: string;
    readonly UserPasswordNotChangeable: string;
    UserPreference: {
        asKey(): typeof PasswordStrengthValidationTexts.UserPreference;
        asTry(): typeof PasswordStrengthValidationTexts.UserPreference;
        readonly TooMany: string;
        readonly ValueTooLong: string;
    };
};
export declare const PdfExportTexts: {
    asKey(): typeof PdfExportTexts;
    asTry(): typeof PdfExportTexts;
    readonly PartialList: string;
};
export interface PermissionGrantListRequest extends ServiceRequest {
    PermissionKeys?: string[];
}
export interface PermissionGrantListResponse extends ServiceResponse {
    IsSuperAdmin?: boolean;
    Denied?: {
        [key: string]: string;
    };
}
export declare namespace PermissionGrantService {
    const baseUrl = "Extensions/PermissionGrant";
    function List(request: PermissionGrantListRequest, onSuccess?: (response: PermissionGrantListResponse) => void, opt?: ServiceOptions<any>): PromiseLike<PermissionGrantListResponse>;
    const Methods: {
        readonly List: "Extensions/PermissionGrant/List";
    };
}
export declare const PermissionGrantTexts: {
    asKey(): typeof PermissionGrantTexts;
    asTry(): typeof PermissionGrantTexts;
    readonly NotHeld: string;
    readonly NotListed: string;
    readonly SuperAdminOnly: string;
    readonly SuperAdminUsername: string;
    readonly UserNotHeld: string;
    readonly UserSuperAdmin: string;
};
export declare const ReportDialogTexts: {
    asKey(): typeof ReportDialogTexts;
    asTry(): typeof ReportDialogTexts;
    readonly PageTitle: string;
    readonly Preview: string;
    readonly Report: string;
    readonly Run: string;
};
export interface ResetPasswordForm {
    NewPassword: PasswordEditor;
    ConfirmPassword: PasswordEditor;
}
export declare class ResetPasswordForm extends PrefixedContext {
    static readonly formKey = "Serenity.Extensions.ResetPasswordRequest";
    private static init;
    constructor(...args: ConstructorParameters<typeof PrefixedContext>);
}
export declare const ResetPasswordFormTexts: {
    asKey(): typeof ResetPasswordFormTexts;
    asTry(): typeof ResetPasswordFormTexts;
    readonly EmailSubject: string;
    readonly FormTitle: string;
    readonly SubmitButton: string;
    readonly Success: string;
};
export interface ResetPasswordRequest extends ServiceRequest {
    Token?: string;
    NewPassword?: string;
    ConfirmPassword?: string;
}
export interface ResetPasswordResponse extends ServiceResponse {
    RedirectHome?: boolean;
}
export interface SendResetPasswordResponse extends ServiceResponse {
    DemoLink?: string;
}
export declare const SetPasswordFormTexts: {
    asKey(): typeof SetPasswordFormTexts;
    asTry(): typeof SetPasswordFormTexts;
    readonly ElevatedActionsMessage: string;
    readonly EmailSentMessage: string;
    readonly EmailToSetPasswordMessage: string;
    readonly PageTitle: string;
    readonly SendEmailButton: string;
};
export interface TranslateTextInput {
    TextKey?: string;
    TargetLanguageID?: string;
    SourceText?: string;
}
export interface TranslateTextOutput {
    TextKey?: string;
    TargetLanguageID?: string;
    TranslatedText?: string;
}
export interface TranslateTextRequest extends ServiceRequest {
    SourceLanguageID?: string;
    Inputs?: TranslateTextInput[];
}
export interface TranslateTextResponse extends ServiceResponse {
    Translations?: TranslateTextOutput[];
}
export interface TranslationItem {
    Key?: string;
    SourceText?: string;
    TargetText?: string;
    CustomText?: string;
    BuiltInText?: string;
    HasTranslation?: boolean;
    UserTranslated?: boolean;
}
export interface TranslationListRequest extends ListRequest {
    SourceLanguageID?: string;
    TargetLanguageID?: string;
    Keys?: string[];
}
export interface TranslationListResponse extends ListResponse<TranslationItem> {
    KeysByAssembly?: {
        [key: string]: string[];
    };
}
export declare const TranslationTexts: {
    asKey(): typeof TranslationTexts;
    asTry(): typeof TranslationTexts;
    readonly AllTextsAlreadyTranslated: string;
    readonly Assembly: string;
    readonly CopyFailMessage: string;
    readonly CopySourceTranslations: string;
    readonly CopySuccessMessage: string;
    readonly CopyTargetTranslations: string;
    readonly CustomText: string;
    readonly EntityPlural: string;
    readonly HasTranslation: string;
    readonly Key: string;
    readonly OverrideConfirmation: string;
    readonly SaveChangesButton: string;
    readonly SaveSuccessMessage: string;
    readonly SourceLanguage: string;
    readonly SourceTargetLanguageSame: string;
    readonly SourceText: string;
    readonly TargetLanguage: string;
    readonly TargetLanguageRequired: string;
    readonly TargetText: string;
    readonly TranslateAllText: string;
    readonly TranslateText: string;
    readonly TranslateTextConfirmation: string;
    readonly TranslateTextDisabled: string;
    readonly UserTranslated: string;
};
export interface TranslationUpdateRequest extends ServiceRequest {
    TargetLanguageID?: string;
    Translations?: {
        [key: string]: string;
    };
}
export interface TranslationUpdateResponse extends ServiceResponse {
    SavedPath?: string;
}
export interface UserPreferenceRetrieveRequest extends ServiceRequest {
    PreferenceType?: string;
    Name?: string;
}
export interface UserPreferenceRetrieveResponse extends ServiceResponse {
    Value?: string;
}
export interface UserPreferenceRow {
    UserPreferenceId?: number;
    UserId?: any;
    PreferenceType?: string;
    Name?: string;
    Value?: string;
}
export declare abstract class UserPreferenceRow {
    static readonly idProperty = "UserPreferenceId";
    static readonly nameProperty = "Name";
    static readonly localTextPrefix = "Common.UserPreference";
    static readonly deletePermission = "?";
    static readonly insertPermission = "?";
    static readonly readPermission = "?";
    static readonly updatePermission = "?";
    static readonly Fields: Readonly<Record<keyof UserPreferenceRow, string>>;
}
export interface UserPreferenceUpdateRequest extends ServiceRequest {
    PreferenceType?: string;
    Name?: string;
    Value?: string;
}
export declare namespace UserPreferenceService {
    const baseUrl = "Extensions/UserPreference";
    function Update(request: UserPreferenceUpdateRequest, onSuccess?: (response: ServiceResponse) => void, opt?: ServiceOptions<any>): PromiseLike<ServiceResponse>;
    function Retrieve(request: UserPreferenceRetrieveRequest, onSuccess?: (response: UserPreferenceRetrieveResponse) => void, opt?: ServiceOptions<any>): PromiseLike<UserPreferenceRetrieveResponse>;
    const Methods: {
        readonly Update: "Extensions/UserPreference/Update";
        readonly Retrieve: "Extensions/UserPreference/Retrieve";
    };
}
export declare const UserPreferenceTexts: {
    asKey(): typeof UserPreferenceTexts;
    asTry(): typeof UserPreferenceTexts;
    readonly TooMany: string;
    readonly ValueTooLong: string;
};
export interface ListExportInfoResponse extends ServiceResponse {
    TotalCount?: number;
    MaxRows?: number;
    MaxListRows?: number;
    Formats?: string[];
}
export declare const ListExportTexts: {
    asKey(): typeof ListExportTexts;
    asTry(): typeof ListExportTexts;
    readonly ColumnsOfAnotherList: string;
    readonly NoColumns: string;
    readonly NotAList: string;
    readonly NotAllowed: string;
    readonly TooManyExports: string;
    readonly TooManyRows: string;
    readonly UnknownColumn: string;
    readonly UnknownColumns: string;
    readonly UnknownFormat: string;
};
export interface ReportRetrieveResult extends ServiceResponse {
    ReportKey?: string;
    Title?: string;
    Properties?: PropertyItem[];
    InitialSettings?: any;
    IsDataOnlyReport?: boolean;
    IsExternalReport?: boolean;
    IsStructuredReport?: boolean;
}
export declare class UserPreferenceStorage implements SettingStorage {
    getItem(key: string): Promise<string>;
    setItem(key: string, data: string): Promise<void>;
    /** Deletes the preference, which the update does for an empty value. */
    removeItem(key: string): Promise<void>;
}
export declare namespace DialogUtils {
    function pendingChangesConfirmation(element: ArrayLike<HTMLElement> | HTMLElement, hasPendingChanges: () => boolean): void;
}
export interface PromptDialogOptions {
    cssClass?: string;
    editorType?: string | {
        new (props?: any): Widget;
    };
    editorOptions?: any;
    title?: string;
    message?: RenderableContent;
    closeOnEscape?: boolean;
    /** @deprecated, set message as HTML element */
    isHtml?: boolean;
    value?: any;
    required?: boolean;
    submitOnEnter?: boolean;
    validateValue: (v: any) => boolean;
}
export declare class PromptDialog<P extends PromptDialogOptions = PromptDialogOptions> extends PropertyDialog<any, P> {
    #private;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.Extensions.">;
    static readonly defaultOptions: Partial<PromptDialogOptions>;
    constructor(props: WidgetProps<P>);
    /**
     * Initializes a dialog that defers its initialization (see Widget.isDeferredInit): its form, and then what the
     * constructor does for the others.
     */
    protected deferredInit(): void | PromiseLike<void>;
    protected getDialogOptions(): DialogOptions;
    protected getDialogButtons(): DialogButton[];
    protected loadInitialEntity(): void;
    protected getPropertyItems(): {
        name: string;
        editorType: string;
        required: boolean;
        editorParams: any;
    }[];
    getEditor<T extends Widget>(widgetType: {
        new (props?: any): T;
    }): T;
    get value(): any;
    set value(v: any);
    static prompt(title: string, message: string, value: string, validateValue: (string: any) => boolean): void;
}
export declare class SelectableEntityGrid<TItem, TOptions> extends EntityGrid<TItem, TOptions> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.Extensions.">;
    protected getSlickOptions(): GridOptions;
    protected initSleekGrid(): void;
}
/**
* This is an editor widget but it only displays a text, not edits it.
*/
export declare class StaticTextBlock<P extends StaticTextBlockOptions = StaticTextBlockOptions> extends Widget<P> implements ISetEditValue {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.Extensions.">;
    static createDefaultElement(): HTMLDivElement;
    private value;
    constructor(props: WidgetProps<P>);
    private updateElementContent;
    /**
        * By implementing ISetEditValue interface, we allow this editor to display its field value.
        * But only do this when our text content is not explicitly set in options
        */
    setEditValue(source: any, property: PropertyItem): void;
}
export interface StaticTextBlockOptions {
    text: string;
    isHtml: boolean;
    isLocalText: boolean;
    hideLabel: boolean;
}

export {};
