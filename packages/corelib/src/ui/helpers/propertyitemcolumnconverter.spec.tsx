import { describe, expect, it, vi } from "vitest";
import { addLocalText, Authorization, Culture } from "../../base";
import { DateFormatter } from "../formatters/dateformatter";
import { DateTimeFormatter } from "../formatters/datetimeformatter";
import { GridRowSelectionMixin } from "./gridrowselectionmixin";
import { PropertyItemColumnConverter } from "./propertyitemcolumnconverter";
import { UtilityColumns } from "./utilitycolumns";

describe('PropertyItemColumnConverter', () => {
    describe('column groups', () => {
        it('sets the header groups with their localized titles and tooltips', () => {
            addLocalText({ "Columns.Test.ColumnGroups.Shipping": "Delivery", "Columns.Test.ColumnGroups.Shipping_Hint": "Where it is sent" });
            const column = PropertyItemColumnConverter.toColumn({
                name: "ShipCity", title: "City", columnGroups: [
                    { id: "Shipping", title: "Columns.Test.ColumnGroups.Shipping", hint: "Columns.Test.ColumnGroups.Shipping_Hint", headerCssClass: "ship" },
                    { id: "Shipping/To", title: "To" }
                ]
            });
            expect(column.headerGroups).toEqual([
                { id: "Shipping", name: "Delivery", toolTip: "Where it is sent", headerCssClass: "ship" },
                { id: "Shipping/To", name: "To", toolTip: undefined, headerCssClass: undefined }
            ]);
            expect(UtilityColumns.getDisplayName(column)).toBe("Delivery / To / City");
        });

        it('leaves the header groups unset for a column without one', () => {
            const column = PropertyItemColumnConverter.toColumn({ name: "City", title: "City" });
            expect(column).not.toHaveProperty("headerGroups");
            expect(UtilityColumns.getDisplayName(column)).toBe("City");
        });
    });

    describe('toColumns', () => {
        it('returns empty array for null items', () => {
            const result = PropertyItemColumnConverter.toColumns(null as any);
            expect(result).toEqual([]);
        });

        it('returns empty array for empty items', () => {
            const result = PropertyItemColumnConverter.toColumns([]);
            expect(result).toEqual([]);
        });

        it('converts multiple property items', () => {
            const result = PropertyItemColumnConverter.toColumns([
                { name: 'Field1', title: 'Field 1' },
                { name: 'Field2', title: 'Field 2' }
            ]);
            expect(result).toHaveLength(2);
            expect(result[0].field).toBe('Field1');
            expect(result[1].field).toBe('Field2');
        });
    });

    describe('fitting to the width of the grid', () => {
        const toColumn = (item: object) => PropertyItemColumnConverter.toColumn({ name: "Test", ...item });

        it('makes the columns whose values should not be cut rigid', () => {
            for (const filteringType of ["Boolean", "Date", "DateTime", "Decimal", "Enum", "Integer", "Int64"])
                expect(toColumn({ filteringType }).fit).toBe("rigid");
            expect(toColumn({ filteringType: "String" }).fit).toBeUndefined();
            expect(toColumn({ filteringType: "Lookup" }).fit).toBeUndefined();
            expect(toColumn({}).fit).toBeUndefined();
        });

        it('goes by the formatter when there is no filtering type', async () => {
            const { NumberFormatter } = await import("../formatters/numberformatter");
            const { FormatterTypeRegistry } = await import("../../types/formattertyperegistry");
            const spy = vi.spyOn(FormatterTypeRegistry, "getOrLoad").mockReturnValue(NumberFormatter as any);
            expect(toColumn({ formatterType: "Number" }).fit).toBe("rigid");
            spy.mockRestore();
        });

        it('takes the fit and the ratios of the item', () => {
            const column = toColumn({ filteringType: "Date", fit: "flexible", minFitRatio: 0.5, maxFitRatio: 4 });
            expect(column.fit).toBe("flexible");
            expect(column.minFitRatio).toBe(0.5);
            expect(column.maxFitRatio).toBe(4);
        });

        it('tells whether the minimum width is set in code', () => {
            expect(toColumn({ minWidth: 50 })).toMatchObject({ minWidth: 50, minWidthSet: true });
            expect(toColumn({}).minWidth).toBe(30);
            expect(toColumn({}).minWidthSet).toBeUndefined();
        });

        it('has the explicit width only when it is set in code', () => {
            expect(toColumn({ width: 120, widthSet: true }).explicitWidth).toBe(120);
            expect(toColumn({ width: 120 }).explicitWidth).toBeUndefined();
        });
    });

    describe('row actions column', () => {
        it('converts the item of a columns class into the utility column of the row actions', () => {
            const column = PropertyItemColumnConverter.toColumn({
                name: 'RowActions', unbound: true, width: 40, minWidth: 40, maxWidth: 40, pin: 'end'
            });

            expect(column.id).toBe("__actions__");
            expect(column.field).toBeFalsy();
            expect(column.frozen).toBe('end');
            expect(column.width).toBe(40);
            expect(column.sortable).toBe(false);
            expect(column.togglable).toBe(false);
            expect(column.skipGroupCell).toBe(true);
            expect(column.sourceItem?.name).toBe('RowActions');
            // the mixin of the row actions renders the cells, which are empty without it
            expect(column.format({} as any)).toBe("");
        });
    });

    describe('row selection column', () => {
        it('converts the item of a columns class into the column of the check boxes', () => {
            const column = PropertyItemColumnConverter.toColumn({
                name: 'RowSelection', unbound: true, width: 27, minWidth: 27, maxWidth: 27
            });

            // the declared property is turned into the column the mixin creates, with its own id
            expect(column.id).toBe("__select__");
            expect(column.id).toBe(GridRowSelectionMixin.selectColumnId);
            expect(column.field).toBeFalsy();
            expect(column.skipGroupCell).toBe(true);
            expect(column.headerCssClass).toBe('select-all-header');
            expect(column.sortable).toBe(false);
            // the column picker does not let it be hidden
            expect(column.togglable).toBe(false);
            expect(typeof column.format).toBe('function');
            expect(typeof column.nameFormat).toBe('function');
        });

        it('keeps the name of the template, which the column picker shows, unless the item has a title of its own', () => {
            expect(PropertyItemColumnConverter.toColumn({ name: 'RowSelection', title: 'RowSelection' }).name)
                .toBe(GridRowSelectionMixin.createSelectColumn().name);
            expect(PropertyItemColumnConverter.toColumn({ name: 'RowSelection' }).name)
                .toBe(GridRowSelectionMixin.createSelectColumn().name);
            expect(PropertyItemColumnConverter.toColumn({ name: 'RowSelection', title: 'Select' }).name).toBe('Select');
        });

        it('keeps the width and the pinning of the item', () => {
            const column = PropertyItemColumnConverter.toColumn({
                name: 'RowSelection', unbound: true, pin: 'start', width: 30
            });

            expect(column.frozen).toBe('start');
            expect(column.width).toBe(30);
        });

        it('leaves the other columns as they are', () => {
            const column = PropertyItemColumnConverter.toColumn({ name: 'Name', title: 'Name' });

            expect(column.id).toBeFalsy();
            expect(column.field).toBe('Name');
            expect(column.skipGroupCell).toBeFalsy();
        });
    });

    describe('toColumn', () => {
        it('tries to load a localText with the items name as key', () => {
            const converted = PropertyItemColumnConverter.toColumn({
                name: null,
                title: 'Test.Local.Text.Key'
            });

            expect(converted.name).toBe('Test.Local.Text.Key');

            addLocalText('Test.Local.Text.Key', 'translated');

            const converted2 = PropertyItemColumnConverter.toColumn({
                name: null,
                title: 'Test.Local.Text.Key'
            });

            expect(converted2.name).toBe('translated');
        });

        it('sets field to null and id to name when unbound is true', () => {
            const converted = PropertyItemColumnConverter.toColumn({
                name: 'UnboundField',
                title: 'Unbound',
                unbound: true
            });
            expect(converted.field).toBeNull();
            expect(converted.id).toBe('UnboundField');
        });

        it('hides column when filterOnly is true', () => {
            const converted = PropertyItemColumnConverter.toColumn({
                name: 'f1',
                title: 'Filter Only',
                filterOnly: true
            });
            expect(converted.visible).toBe(false);
            expect(converted.togglable).toBe(false);
        });

        it('hides column when readPermission is not granted', () => {
            vi.spyOn(Authorization, 'hasPermission').mockReturnValue(false);
            const converted = PropertyItemColumnConverter.toColumn({
                name: 'f1',
                title: 'Restricted',
                readPermission: 'Admin'
            });
            expect(converted.visible).toBe(false);
            expect(converted.togglable).toBe(false);
        });

        it('shows column when readPermission is granted', () => {
            vi.spyOn(Authorization, 'hasPermission').mockReturnValue(true);
            const converted = PropertyItemColumnConverter.toColumn({
                name: 'f1',
                title: 'Allowed',
                readPermission: 'User'
            });
            expect(converted.visible).toBe(true);
        });

        it('sets column properties correctly', () => {
            const converted = PropertyItemColumnConverter.toColumn({
                name: 'TestField',
                title: 'Test Field',
                cssClass: 'my-css',
                headerCssClass: 'my-header',
                focusable: false,
                sortable: false,
                showSelection: false,
                tabbable: false,
                sortOrder: 5,
                width: 200,
                minWidth: 50,
                maxWidth: 500,
                resizable: false,
                allowHide: false,
                visible: false,
                summaryType: 'Sum' as any
            });

            expect(converted.field).toBe('TestField');
            expect(converted.cssClass).toBe('my-css');
            expect(converted.headerCssClass).toBe('my-header');
            expect(converted.focusable).toBe(false);
            expect(converted.sortable).toBe(false);
            expect(converted.selectable).toBe(false);
            expect(converted.tabbable).toBe(false);
            expect(converted.sortOrder).toBe(5);
            expect(converted.width).toBe(200);
            expect(converted.minWidth).toBe(50);
            expect(converted.maxWidth).toBe(500);
            expect(converted.resizable).toBe(false);
            expect(converted.togglable).toBe(false);
            expect(converted.visible).toBe(false);
            expect(converted.summaryType).toBe('Sum');
        });

        it('uses default values for undefined properties', () => {
            const converted = PropertyItemColumnConverter.toColumn({
                name: 'f1',
                title: 'Default'
            });

            expect(converted.width).toBe(80);
            expect(converted.minWidth).toBe(30);
            expect(converted.maxWidth).toBeNull();
            expect(converted.resizable).toBe(true);
            expect(converted.sortable).toBe(true);
            expect(converted.focusable).toBe(true);
            expect(converted.visible).toBe(true);
        });

        it('sets alignment in cssClass', () => {
            const converted = PropertyItemColumnConverter.toColumn({
                name: 'f1',
                title: 'Aligned',
                alignment: 'center'
            });
            expect(converted.cssClass).toBe('align-center');
        });

        it('appends alignment to existing cssClass', () => {
            const converted = PropertyItemColumnConverter.toColumn({
                name: 'f1',
                title: 'Aligned',
                cssClass: 'existing',
                alignment: 'right'
            });
            expect(converted.cssClass).toBe('existing align-right');
        });

        it('sets frozen to start when pin is true', () => {
            const converted = PropertyItemColumnConverter.toColumn({
                name: 'f1',
                title: 'Pinned',
                pin: true as any
            });
            expect(converted.frozen).toBe('start');
        });

        it('sets frozen to end when pin is end', () => {
            const converted = PropertyItemColumnConverter.toColumn({
                name: 'f1',
                title: 'Pinned End',
                pin: 'end' as any
            });
            expect(converted.frozen).toBe('end');
        });

        it('returns early when no formatterType', () => {
            const converted = PropertyItemColumnConverter.toColumn({
                name: 'f1',
                title: 'No Formatter'
            });
            expect(converted.format).toBeUndefined();
        });

        it('should pass date formatter to slick column', () => {
            const converted = PropertyItemColumnConverter.toColumn({
                name: null,
                title: 'Test.Local.Text.Key',
                formatterType: DateFormatter,
            });

            Culture.dateSeparator = '/';
            Culture.dateOrder = 'dmy';
            Culture.dateFormat = 'dd/MM/yyyy';
            Culture.dateTimeFormat = 'dd/MM/yyyy HH:mm:ss';

            expect(converted.format).toBeDefined();
            const formattedDate = converted.format.call(null, { value: '2021-01-01T00:00:00' });
            expect(formattedDate).toBe('01/01/2021');
        });

        it('should pass date time formatter parameters to slick formatter', () => {
            const converted = PropertyItemColumnConverter.toColumn({
                name: null,
                title: 'Test.Local.Text.Key',
                formatterType: DateTimeFormatter,
                formatterParams: {
                    displayFormat: 'g'
                }
            });

            Culture.dateSeparator = '/';
            Culture.dateOrder = 'dmy';
            Culture.dateFormat = 'dd/MM/yyyy';
            Culture.dateTimeFormat = 'dd/MM/yyyy HH:mm:ss';

            expect(converted.format).toBeDefined();
            const formattedDate = converted.format.call(null, { value: '2021-01-01T00:00:00' });
            expect(formattedDate).toBe('01/01/2021 00:00');
        });

        it('handles formatter with initializeColumn method', () => {
            const mockInitializeColumn = vi.fn();
            class TestFormatter {
                initializeColumn = mockInitializeColumn;
                format(ctx: any) { return 'formatted'; }
            }

            const converted = PropertyItemColumnConverter.toColumn({
                name: 'f1',
                title: 'Init Column',
                formatterType: TestFormatter as any
            });

            expect(mockInitializeColumn).toHaveBeenCalledWith(converted);
            expect(converted.format).toBeDefined();
        });

        it('handles promise-based formatter type', async () => {
            const deferred = Promise.resolve(DateFormatter);

            const converted = PropertyItemColumnConverter.toColumn({
                name: 'f1',
                title: 'Promise Formatter',
                formatterType: deferred as any
            });

            // The format function should return empty string initially
            const ctx = { row: 0, cell: 0, grid: { updateCell: vi.fn() }, value: '2021-01-01' };
            const result = converted.format!(ctx as any);
            expect(result).toBe('');

            // Wait for the promise to resolve
            await deferred;

            // After resolving, the format should work via formatter
            expect(converted.format).toBeDefined();
        });

        it('handles promise-based formatter without grid context', () => {
            const deferred = Promise.resolve(DateFormatter);

            const converted = PropertyItemColumnConverter.toColumn({
                name: 'f1',
                title: 'Promise No Grid',
                formatterType: deferred as any
            });

            // Format with no row/cell/grid should return empty string and not throw
            const result = converted.format!({} as any);
            expect(result).toBe('');
        });

        it('handles maxWidth of 0 by setting to null', () => {
            const converted = PropertyItemColumnConverter.toColumn({
                name: 'f1',
                title: 'Max Width Zero',
                maxWidth: 0
            });
            expect(converted.maxWidth).toBeNull();
        });

        it('handles allowHide true (togglable stays undefined)', () => {
            const converted = PropertyItemColumnConverter.toColumn({
                name: 'f1',
                title: 'Allow Hide',
                allowHide: true
            });
            expect(converted.togglable).toBeUndefined();
        });

        it('renders a warning icon when a lazy formatter fails to load', async () => {
            const failing = Promise.reject(new Error("boom"));
            const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => { /* suppress error logging */ });
            const converted = PropertyItemColumnConverter.toColumn({
                name: 'f1',
                title: 'Failing Formatter',
                formatterType: failing as any
            });

            // let the rejection reach the load-time catch
            await Promise.resolve();
            await Promise.resolve();

            const node = converted.format!({} as any) as HTMLElement;
            expect(node.classList.contains('s-FormatterLoadError')).toBe(true);
            const icon = node.querySelector('i');
            expect(icon?.classList.contains('fa-exclamation-triangle')).toBe(true);
            expect(node.getAttribute('title')).toContain('Failed to load formatter type');
            expect(errorSpy).toHaveBeenCalledOnce();
        });
    });
});

describe("PropertyItemColumnConverter row edit actions column", () => {
    it("keeps its name and has an empty header", async () => {
        const { PropertyItemColumnConverter } = await import("./propertyitemcolumnconverter");
        const column = PropertyItemColumnConverter.toColumn({ name: "RowEditActions", title: "⚙", unbound: true });
        expect(column.name).toBe("⚙");
        expect(column.nameFormat(null)).toBe("");
        expect(PropertyItemColumnConverter.toColumn({ name: "Other", title: "x" }).nameFormat).toBeUndefined();
    });
});
