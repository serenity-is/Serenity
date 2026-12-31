import { Column, type FormatterContext } from "@serenity-is/sleekgrid";
import { Authorization, commonIcons, iconWithColor, isPromiseLike, tryGetText, type PropertyItem } from "../../base";
import type { Format } from "../../slick";
import { FormatterType } from "../../types/formattertype";
import { FormatterTypeRegistry } from "../../types/formattertyperegistry";
import { IInitializeColumn } from "../formatters/iinitializecolumn";
import { GridRowSelectionMixin } from "./gridrowselectionmixin";
import { UtilityColumns } from "./utilitycolumns";
import { ReflectionOptionsSetter } from "../widgets/reflectionoptionssetter";

/**
 * Converts {@link PropertyItem} definitions into sleek grid column definitions.
 */
export namespace PropertyItemColumnConverter {

    /**
     * Converts an array of property items into column definitions.
     * @param items - The property items to convert.
     * @returns The resulting column definitions.
     */
    export function toColumns(items: PropertyItem[]): Column[] {
        const result: Column[] = [];
        if (items == null) {
            return result;
        }
        for (let i = 0; i < items.length; i++) {
            result.push(PropertyItemColumnConverter.toColumn(items[i]));
        }
        return result;
    }

    const rigidTypes = ["BigInt", "Boolean", "Checkbox", "Date", "DateTime", "Decimal", "Enum", "Int64", "Integer", "Number"];

    /**
     * Whether fitting the columns to the width of the grid should not shrink the column, as a part of its value would be
     * misleading, e.g. of a date or a number.
     */
    function isRigid(item: PropertyItem): boolean {
        return rigidTypes.includes(item.filteringType) || rigidTypes.includes(item.formatterType as string);
    }

    /**
     * Converts a single property item into a column definition.
     * @param item - The property item to convert.
     * @returns The resulting column definition.
     */
    export function toColumn(item: PropertyItem): Column {
        const isAlwaysHidden = item.filterOnly === true ||
            (item.readPermission != null && !Authorization.hasPermission(item.readPermission));

        const result: Column = {
            field: item.unbound ? null : item.name,
            id: item.unbound ? item.name : null,
            sourceItem: item,
            cssClass: item.cssClass,
            focusable: item.focusable !== false,
            headerCssClass: item.headerCssClass,
            sortable: item.sortable !== false,
            selectable: item.showSelection !== false,
            tabbable: item.tabbable !== false,
            sortOrder: item.sortOrder ?? 0,
            width: item.width != null ? item.width : 80,
            summaryType: item.summaryType,
            minWidth: item.minWidth ?? 30,
            maxWidth: (item.maxWidth == null || item.maxWidth === 0) ? null : item.maxWidth,
            resizable: item.resizable == null || !!item.resizable,
            togglable: (isAlwaysHidden || item.allowHide === false) ? false : void 0,
            visible: !isAlwaysHidden && item.visible !== false
        };

        const fit = item.fit ?? (isRigid(item) ? "rigid" : null);
        if (fit)
            result.fit = fit;
        if (item.minFitRatio > 0)
            result.minFitRatio = item.minFitRatio;
        if (item.maxFitRatio > 0)
            result.maxFitRatio = item.maxFitRatio;
        if (item.minWidth > 0)
            result.minWidthSet = true;
        if (item.widthSet && item.width > 0)
            result.explicitWidth = item.width;

        let name = tryGetText(item.title);
        if (name == null)
            name = item.title;
        result.name = name;

        if (item.columnGroups?.length) {
            result.headerGroups = item.columnGroups.map(group => ({
                id: group.id,
                name: tryGetText(group.title) ?? group.title ?? group.id,
                toolTip: tryGetText(group.hint) ?? group.hint,
                headerCssClass: group.headerCssClass
            }));
        }

        if (item.alignment != null && item.alignment.length > 0) {
            if (result.cssClass) {
                result.cssClass += ' align-' + item.alignment;
            }
            else {
                result.cssClass = 'align-' + item.alignment;
            }
        }

        if (item.pin != null && item.pin !== false) {
            result.frozen = item.pin === "end" ? "end" : "start";
        }

        // the column of the edit actions of the rows, see the RowEditActionsColumn attribute, has a symbol as its name
        // for what lists the columns, e.g. the column picker, and nothing in its header
        if (item.name === "RowEditActions" && item.unbound)
            result.nameFormat = () => "";

        // the column of the checkboxes that select the rows is not a data column, so its cell, its header
        // and its group cell are set by the mixin, e.g. its select all checkbox, and the server only tells
        // that it is there, with the RowSelectionColumn attribute of the columns class
        if (item.name === "RowSelection") {
            const template = GridRowSelectionMixin.createSelectColumn();
            return {
                ...template,
                width: result.width,
                minWidth: result.minWidth,
                maxWidth: result.maxWidth,
                visible: result.visible,
                frozen: result.frozen,
                togglable: false,
                sourceItem: item,
                // the title of the property is its name when the columns class gives it none, which the column
                // picker would show, so the column keeps the name of the template, e.g. [×], unless it has a title
                name: item.title && item.title !== item.name ? result.name : template.name
            };
        }

        // the column of the buttons of the row actions is not a data column either: the server tells where it
        // is, with the RowActionsColumn attribute of the columns class, and the RowActionsMixin of
        // Serenity.Pro.Extensions renders its buttons, finding the column by its id
        if (item.name === "RowActions") {
            return {
                id: UtilityColumns.actionsId,
                name: "",
                field: null,
                width: result.width,
                minWidth: result.minWidth,
                maxWidth: result.maxWidth,
                visible: result.visible,
                frozen: result.frozen,
                togglable: false,
                sortable: false,
                resizable: false,
                // the draggable grouping mixin of Serenity.Pro.Extensions, which declares it, leaves it alone
                groupable: false,
                focusable: true,
                selectable: false,
                skipGroupCell: true,
                cssClass: "s-row-actions-cell",
                headerCssClass: "s-row-actions-header",
                sourceItem: item,
                format: () => ""
            } as Column;
        }

        if (!item.formatterType)
            return result;

        const formatterType = (isPromiseLike(item.formatterType) || typeof item.formatterType === "function")
            ? item.formatterType : (FormatterTypeRegistry.getOrLoad(item.formatterType));

        let loadError: string;

        const then = (formatterType: FormatterType) => {
            const formatter = new formatterType(item.formatterParams ?? {});

            if (item.formatterParams != null) {
                ReflectionOptionsSetter.set(formatter, item.formatterParams);
            }

            (formatter as unknown as IInitializeColumn)?.initializeColumn?.(result);

            return (ctx: FormatterContext) => formatter.format(ctx);
        }
        if (isPromiseLike(formatterType)) {

            // the format stays the same after the formatter is loaded, as it may be wrapped meanwhile, e.g. with an edit link
            let loaded: Format;
            // the fields that the formatter needs, which the rows that were asked for before it was loaded don't have
            let addedFields: string[] = [];
            result.format = (ctx) => {
                if (loaded) {
                    const item = ctx.item as any;
                    if (addedFields.length && item && !item.__nonDataRow) {
                        const missing = addedFields.some(x => !(x in item));
                        addedFields = [];
                        const view = ctx.grid?.getData?.() as any;
                        missing && setTimeout(() => view?.populate?.(), 0);
                    }
                    return loaded(ctx);
                }

                if (loadError != null) {
                    return formatLoadError(loadError);
                }

                if (ctx.row != null && ctx.cell != null && ctx.grid) {
                    const grid = ctx.grid;
                    const row = ctx.row;
                    const cell = ctx.cell;
                    formatterType.then(() => {
                        grid.updateCell?.(row, cell);
                    }, () => {
                        grid.updateCell?.(row, cell);
                    });
                }
                return "";
            }

            formatterType.then(type => {
                const before = new Set([result.field, ...(result.referencedFields ?? [])]);
                loaded = then(type);
                addedFields = (result.referencedFields ?? []).filter(x => !before.has(x));
            }, (err) => {
                loadError = "Failed to load formatter type: " + String(item.formatterType);
                console.error(loadError, err);
            });
        }
        else {
            result.format = then(formatterType);
        }

        return result;
    }

    function formatLoadError(error: string) {
        return <span class="s-FormatterLoadError" title={error}>
            <i class={iconWithColor(commonIcons.warning, "warning")} /></span>;            
    }
}
