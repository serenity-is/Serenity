import { DataGrid, deepClone, Fluent, formatDate, getGlobalObject, ListRequest, ListResponse, localText, notifyError, resolveUrl, serviceCall, stringFormat, ToolButton, UtilityColumns } from "@serenity-is/corelib";
import { applyFormatterResultToCellNode, Column, FormatterResult, formatterContext, ISleekGrid } from "@serenity-is/sleekgrid";
import { type jsPDF } from "./JsPdfAutoTable";

/**
 * The header of a list request whose records the browser writes to a file itself, with the format of the file, e.g. "pdf",
 * so the audit log of the server has the export, see AuditExportFilter.
 */
export const browserExportHeader = "X-Serenity-Browser-Export";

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
    columnTitles?: { [key: string]: string };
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

const contentOnly = {
    contentOnly: true
}

export namespace PdfExportHelper {

    function toAutoTableColumns(srcColumns: Column[], columnStyles: { [dataKey: string]: jsPDF.AutoTableStyles; },
        columnTitles: { [key: string]: string }) {
        return srcColumns.map(src => {
            const col: jsPDF.AutoTableColumn = {
                dataKey: src.id || src.field,
                title: src.name ? UtilityColumns.getDisplayName(src) : ''
            };

            if (columnTitles && columnTitles[col.dataKey] != null)
                col.title = columnTitles[col.dataKey];

            const style: jsPDF.AutoTableStyles = {};
            if ((src.cssClass || '').indexOf("align-right") >= 0)
                style.halign = 'right';
            else if ((src.cssClass || '').indexOf("align-center") >= 0)
                style.halign = 'center';

            columnStyles[col.dataKey] = style;

            return col;
        });
    }

    /** Shows an error, and returns true, when the paging limits of the list service cut the records short. */
    function isPartial(response: ListResponse<any>) {
        const count = response?.Entities?.length ?? 0;
        if (!(response?.Take > 0) || !(response.TotalCount > count))
            return false;
        notifyError(stringFormat(localText("Controls.PdfExport.PartialList",
            "The list returns at most {0} rows at once, so the {1} rows can't be exported. Narrow the filter and try again."),
            response.Take, response.TotalCount));
        return true;
    }

    function toAutoTableData(sleekGrid: ISleekGrid, entities: any[], keys: string[], srcColumns: Column[]) {
        const el = document.createElement('span');
        let row = 0;
        return entities.map(item => {
            const dst = [];
            for (let cell = 0; cell < srcColumns.length; cell++) {
                const col = srcColumns[cell];
                const format = sleekGrid.getFormatter(row, col);
                // the context of the column itself, as the exported columns may not be the visible ones, nor in
                // their order
                const ctx = formatterContext({
                    cell: sleekGrid.getColumns().indexOf(col),
                    column: col,
                    grid: sleekGrid,
                    item,
                    row,
                    value: item[col.field],
                    purpose: "pdf-export"
                } as any);
                const fmtResult: FormatterResult = format ? (format(ctx) ?? "") : '';
                if (typeof fmtResult === "string" && (!fmtResult.length && (fmtResult.indexOf('<') < 0 || fmtResult.indexOf('&') < 0))) {
                    dst.push(fmtResult);
                }
                else {
                    Fluent.empty(el);
                    applyFormatterResultToCellNode(ctx, fmtResult, el, contentOnly);
                    el.querySelectorAll(".unicode-emoji").forEach(ue => ue.remove());
                    if (el.children.length == 1 &&
                        el.children[0]?.nodeName === 'SELECT') {
                        dst.push(el.children[0].querySelector("[selected]")?.textContent ?? '');
                    }
                    else if (el.children.length == 1 &&
                        Fluent.isInputLike(el.children[0])) {
                        dst.push((el.children[0] as any).value);
                    }
                    else if (el.children.length == 1 &&
                        el.children[0].matches(".check-box, .check-mark")) {
                        dst.push(el.children[0].classList.contains("checked") ? "X" : "")
                    }
                    else {
                        dst.push(el.textContent || '');
                    }
                }
            }
            row++;
            return dst;
        });
    }

    /**
     * Exports the records of a grid to a PDF file. It shows its own errors.
     * @returns Whether the file is written, once it is, or it failed.
     */
    export function exportToPdf(options: PdfExportOptions): Promise<boolean> {

        const dataGrid = options.grid;

        if (!options.request && ((options.onViewSubmit && !options.onViewSubmit()) ||
            (!options.onViewSubmit && !dataGrid.prepareSubmit()))) {
            return Promise.resolve(false);
        }

        const request = deepClone(options.request ?? dataGrid.view.params) as ListRequest;
        request.Take = 0;
        request.Skip = 0;
        // the total tells when the paging limits of the list service returned only the first records
        request.ExcludeTotalCount = false;

        const sortBy = dataGrid.view.sortBy;
        if (!options.request && sortBy != null)
            request.Sort = sortBy;

        let gridColumns = options.columns ?? dataGrid.columns;
        // the column that selects the rows is not a data column, so it is left out of the export
        gridColumns = gridColumns.filter(UtilityColumns.isExportable);

        request.IncludeColumns = [];
        for (const column of gridColumns)
            request.IncludeColumns.push(column.field || column.id);

        const write = (jsPDF: jsPDF, response: ListResponse<any>) => {
            const doc = new jsPDF('l', 'pt');
            const srcColumns = gridColumns;
            const columnStyles: { [dataKey: string]: jsPDF.AutoTableStyles; } = {};
            const columns = toAutoTableColumns(srcColumns, columnStyles, options.columnTitles);
            const keys = columns.map(x => x.dataKey);
            const entities = response.Entities || [];
            const data = toAutoTableData(dataGrid.sleekGrid, entities, keys, srcColumns);

            doc.setFontSize(options.titleFontSize || 10);
            doc.setFont('helvetica', 'bold');
            const reportTitle = options.reportTitle || dataGrid.getTitle() || "Report";

            doc.autoTableText(reportTitle, doc.internal.pageSize.width / 2,
                options.titleTop || 25, { halign: 'center' });

            const totalPagesExp = "{{T}}";

            const pageNumbers = options.pageNumbers == null || options.pageNumbers;
            const autoOptions = Object.assign({
                margin: { top: 25, left: 25, right: 25, bottom: pageNumbers ? 25 : 30 },
                startY: 60,
                styles: {
                    fontSize: 8,
                    overflow: 'linebreak',
                    cellPadding: 2,
                    valign: 'middle'
                },
                columnStyles: columnStyles
            }, options.tableOptions);

            let footer: (data: any) => void;
            let header: (data: any) => void;
            if (pageNumbers) {
                footer = function (data) {
                    let str = (data.pageNumber ?? data.pageCount)?.toString() ?? "?";
                    // Total page number plugin only available in jspdf v1.0+
                    if (typeof doc.putTotalPages === 'function') {
                        str = str + " / " + totalPagesExp;
                    }
                    doc.autoTableText(str, doc.internal.pageSize.width / 2,
                        doc.internal.pageSize.height - autoOptions.margin.bottom, {
                        halign: 'center'
                    });
                };
            }

            // Print header of page
            if (options.printDateTimeHeader == null || options.printDateTimeHeader) {
                header = function (data) {
                    doc.setFont('helvetica', 'normal');
                    doc.setFontSize(8);

                    // Date and time of the report
                    doc.autoTableText(formatDate(new Date(), "dd-MM-yyyy HH:mm"),
                        doc.internal.pageSize.width - autoOptions.margin.right, 13,
                        {
                            halign: 'right'
                        });
                };
            }

            autoOptions.didDrawPage = (data) => {
                if (!!header) header(data);
                if (!!footer) footer(data);
            };

            autoOptions.head = [columns.map(x => x.title)];
            autoOptions.body = data;

            doc.autoTable(autoOptions);

            if (typeof doc.putTotalPages === 'function') {
                doc.putTotalPages(totalPagesExp);
            }


            if (!options.output || options.output == "file") {
                let fileName = options.fileName || options.reportTitle || "{0}_{1}.pdf";
                fileName = stringFormat(fileName, dataGrid.getTitle() || "report",
                    formatDate(new Date(), "yyyyMMdd_HHmm"));
                doc.save(fileName);
                return;
            }

            if (options.autoPrint)
                doc.autoPrint();

            let output = options.output;
            // the browsers don't open a data URL in the current window, so "window" is a new one too
            if (output === 'newwindow' || output === '_blank' || output === 'window')
                output = 'dataurlnewwindow';

            doc.output(output);
        };

        return new Promise<boolean>(resolve => {
            const failed = () => resolve(false);
            Promise.resolve(serviceCall({
                url: dataGrid.view.url,
                request: request,
                // tells the audit log, if there is one, that the records are for a file
                headers: { [browserExportHeader]: "pdf" },
                signal: options.signal,
                onSuccess: response => {
                    if (options.signal?.aborted || isPartial(response))
                        return failed();
                    autoTableImport(({ jsPDF }) => {
                        if (options.signal?.aborted)
                            return failed();
                        try {
                            write(jsPDF, response);
                        }
                        catch (e) {
                            notifyError((e as Error)?.message || String(e));
                            return failed();
                        }
                        resolve(true);
                    }, failed);
                }
            })).catch(failed);
        });
    }

    export function createToolButton(options: PdfExportOptions) {

        return <ToolButton>{
            title: options.title || '',
            hint: options.hint || 'PDF',
            cssClass: 'export-pdf-button',
            onClick: () => exportToPdf(options),
            separator: options.separator
        };
    }

    const jsPdfModuleName = "jspdf";
    const jsPdfAutoTableModuleName = "jspdf-autotable";

    function jsPdfImport(then: ({ jsPDF }: { jsPDF: jsPDF }) => void, failed: () => void) {

        const fail = (message: string) => {
            notifyError(message);
            failed();
        };

        const globalObj = getGlobalObject();

        let jsPDF = globalObj.jsPDF ?? globalObj.jspdf?.jsPDF as jsPDF;
        if (jsPDF)
            return then({ jsPDF });

        import(`${jsPdfModuleName}`).then(jsPDFModule => {
            jsPDF = jsPDFModule?.jsPDF;
            if (jsPDF) {
                globalObj.jsPDF = jsPDF;
                then({ jsPDF });
            }
            else 
                fail("Failed to load jsPDF module from import map!");
        }).catch(() => {
            import(resolveUrl("~/Serenity.Assets/jspdf/jspdf-autotable.bundle.js")).then(jsPDFModule => {
                jsPDF = jsPDFModule?.jsPDF;
                if (jsPDF) {
                    globalObj.jsPDF = jsPDF;
                    then({ jsPDF });
                }
                else
                    fail("Failed to load jsPDF module from assets!");
            }).catch(() => {
                fail("Failed to load jsPDF module!");
            });
        });
    }

    function autoTableImport(then: ({ jsPDF }: { jsPDF: jsPDF }) => void, failed: () => void) {

        const fail = (message: string) => {
            notifyError(message);
            failed();
        };
        jsPdfImport(({ jsPDF }) => {
            if (jsPDF?.API?.autoTable)
                return then({ jsPDF });

            import(`${jsPdfAutoTableModuleName}`).then(({ applyPlugin }) => {
                if (typeof applyPlugin === "function") {
                    applyPlugin(jsPDF);
                    then({ jsPDF });
                }
                else if (jsPDF?.API?.autoTable) {
                    then({ jsPDF });
                }
                else 
                    fail("Failed to load jsPDF AutoTable module from import map!");
            }).catch(() => {
                import(resolveUrl("~/Serenity.Assets/jspdf/jspdf-autotable.bundle.js")).then(({ applyPlugin }) => {
                    if (typeof applyPlugin === "function") {
                        applyPlugin(jsPDF);
                        then({ jsPDF });
                    }
                    else if (jsPDF?.API?.autoTable) {
                        then({ jsPDF });
                    }
                    else
                        fail("Failed to load jsPDF AutoTable module from assets!");
                })
                .catch(() => {
                    fail("Failed to load jsPDF AutoTable module!");
                });
            });
        }, failed);
    }
}