import { Attributes, BaseDialog, PropertyGrid, WidgetProps, faIcon, resolveUrl, serviceCall, nowOrThen, commonIcons, type ToolButton } from "@serenity-is/corelib";
import { ReportDialogTexts } from "../ServerTypes/Extensions/ReportDialogTexts";
import { nsExtensions } from "../ServerTypes/Namespaces";
import { ReportRetrieveResult } from "../ServerTypes/Reporting";
import { ReportHelper } from "./ReportHelper";

export class ReportDialog<P extends ReportDialogOptions = ReportDialogOptions> extends BaseDialog<P> {
    static override[Symbol.typeInfo] = this.registerClass(nsExtensions, [Attributes.deferInit("optional")]);

    declare private report: ReportRetrieveResult;
    declare private propertyGrid: PropertyGrid;

    constructor(props: WidgetProps<P>) {
        super(props);

        if (!this.usesDeferredInit)
            this.#sharedInit();
    }

    /**
     * Initializes a dialog that defers its initialization (see Widget.isDeferredInit): its contents and toolbar, and then
     * what the constructor does for the others.
     */
    protected override deferredInit(): void | PromiseLike<void> {
        return nowOrThen(super.deferredInit(), () => this.domNode ? this.#sharedInit() : undefined);
    }

    /**
     * The initialization that the constructor does, or {@link deferredInit} for a dialog that defers it: the buttons
     * and the report. It is private, so that a subclass can't override it, which would run in the constructor of this
     * class, before the subclass's own fields are initialized.
     */
    #sharedInit(): void {
        this.updateInterface();
        this.loadReport(this.options.reportKey);
    }

    protected override getDialogButtons() {
        return null;
    }

    protected createPropertyGrid() {
        this.propertyGrid && this.byId('PropertyGrid').empty().class('');
        this.propertyGrid = new PropertyGrid({
            element: this.byId('PropertyGrid'),
            idPrefix: this.idPrefix,
            items: this.report.Properties
        }).init();
    }

    protected loadReport(reportKey: string) {
        serviceCall({
            url: resolveUrl('~/Serenity.Extensions/Report/Retrieve'),
            request: {
                ReportKey: reportKey
            },
            onSuccess: response => {
                this.report = response as ReportRetrieveResult;
                this.dialogTitle = this.report.Title;
                this.createPropertyGrid();
                this.propertyGrid.load({ ...this.report.InitialSettings, ...this.options.params });
                this.updateInterface();
                this.dialogOpen();
            }
        });
    }

    protected updateInterface() {
        const report = this.report;
        const designed = !!report && !report.IsDataOnlyReport && !report.IsExternalReport && !report.IsStructuredReport;

        this.toolbar.setActionHidden('print-preview', !designed);
        this.toolbar.setActionHidden('run', !report?.IsExternalReport);
        this.toolbar.setActionHidden('export-pdf', !designed);
        this.toolbar.setActionHidden('export-xlsx',
            !(!!report && (!!report.IsDataOnlyReport || !!report.IsStructuredReport) && !report.IsExternalReport));
        this.toolbar.setActionHidden('export-csv', !report?.IsStructuredReport);
    }

    executeReport(target: string, ext: string, download: boolean) {
        if (!this.validateForm()) {
            return;
        }

        const opt = {};
        this.propertyGrid.save(opt);
        ReportHelper.execute({
            download: download,
            reportKey: this.report.ReportKey,
            extension: ext as any,
            target: target,
            params: opt
        });
    }

    protected override getToolbarButtons(): ToolButton[] {
        return [
            {
                title: ReportDialogTexts.Preview,
                action: 'print-preview',
                cssClass: 'print-preview-button',
                onClick: () => this.executeReport('_blank', null, false)
            },
            {
                title: ReportDialogTexts.Run,
                action: 'run',
                cssClass: 'run-button',
                icon: commonIcons.print,
                iconColor: "blue",
                onClick: () => this.executeReport('_blank', null, false)
            },
            {
                title: 'PDF',
                action: 'export-pdf',
                cssClass: 'export-pdf-button',
                onClick: () => this.executeReport('_blank', 'pdf', true)
            },
            {
                title: 'Excel',
                action: 'export-xlsx',
                cssClass: 'export-xlsx-button',
                onClick: () => this.executeReport('_blank', 'xlsx', true)
            },
            {
                title: 'CSV',
                action: 'export-csv',
                cssClass: 'export-csv-button',
                onClick: () => this.executeReport('_blank', 'csv', true)
            }
        ];
    }

    protected override renderContents(): any {
        const id = this.useIdPrefix();
        return (
            <div class="s-DialogContent">
                <div id={id.Toolbar} class="s-DialogToolbar"></div>
                <div class="s-Form">
                    <form id={id.Form} action="">
                        <div id={id.PropertyGrid}></div>
                    </form>
                </div>
            </div>
        );
    }
}

export interface ReportDialogOptions {
    reportKey: string;
    /** The parameters to open the report with. The ones that are not given have their initial values. */
    params?: any;
}