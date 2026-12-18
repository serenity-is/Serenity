import * as corelib from "@serenity-is/corelib";
import { mockFetch, unmockFetch } from "test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReportDialog } from "../../Modules/Reporting/ReportDialog";
import { ReportHelper } from "../../Modules/Reporting/ReportHelper";

function reportData(overrides: any = {}) {
    return {
        ReportKey: "Some.Report",
        Title: "My Report Title",
        Properties: [],
        InitialSettings: {},
        IsDataOnlyReport: false,
        IsExternalReport: false,
        ...overrides
    };
}

async function makeDialog(data = reportData()) {
    vi.spyOn(corelib, "serviceCall").mockImplementation((opt: any) => {
        opt.onSuccess?.(data);
        return { then: () => { } } as any;
    });
    return await new ReportDialog({ reportKey: "Some.Report" }).initAsync();
}

beforeEach(() => {
    mockFetch({ "*": () => ({}) });
});

afterEach(() => {
    unmockFetch();
    vi.restoreAllMocks();
});

describe("ReportDialog", () => {
    it("loads the report and sets the dialog title", async () => {
        const dialog = await makeDialog();
        expect(dialog.dialogTitle).toBe("My Report Title");
        expect(dialog["propertyGrid"]).toBeTruthy();
        expect(dialog["report"].ReportKey).toBe("Some.Report");
        dialog.destroy();
    });

    it("opens with the parameters it is given, and the initial values of the others", async () => {
        vi.spyOn(corelib, "serviceCall").mockImplementation((opt: any) => {
            opt.onSuccess?.(reportData({
                Properties: [{ name: "StartDate", editorType: "String" }, { name: "Country", editorType: "String" }],
                InitialSettings: { StartDate: "2026-01-01", Country: "Germany" }
            }));
            return { then: () => { } } as any;
        });
        const dialog = await new ReportDialog({ reportKey: "Some.Report", params: { StartDate: "2026-12-01" } }).initAsync();
        const values: any = {};
        dialog["propertyGrid"].save(values);
        expect(values).toEqual({ StartDate: "2026-12-01", Country: "Germany" });
        dialog.destroy();
    });

    it("returns null dialog buttons", async () => {
        const dialog = await makeDialog();
        expect(dialog["getDialogButtons"]()).toBeNull();
        dialog.destroy();
    });

    it("exposes toolbar buttons with click handlers", async () => {
        const dialog = await makeDialog();
        const buttons = dialog["getToolbarButtons"]();
        expect(buttons.length).toBe(5);
        expect(buttons.map(b => b.cssClass)).toEqual([
            "print-preview-button",
            "run-button",
            "export-pdf-button",
            "export-xlsx-button",
            "export-csv-button"
        ]);
        dialog.destroy();
    });

    it("executes a report using the property grid values", async () => {
        const dialog = await makeDialog();
        vi.spyOn(dialog as any, "validateForm").mockReturnValue(true);
        const executeSpy = vi.spyOn(ReportHelper, "execute").mockImplementation(() => { });
        dialog.executeReport("_blank", "pdf", true);
        expect(executeSpy).toHaveBeenCalledTimes(1);
        expect((executeSpy.mock.calls[0][0] as any).reportKey).toBe("Some.Report");
        expect((executeSpy.mock.calls[0][0] as any).download).toBe(true);
        dialog.destroy();
    });

    it("does not execute a report when validation fails", async () => {
        const dialog = await makeDialog();
        vi.spyOn(dialog as any, "validateForm").mockReturnValue(false);
        const executeSpy = vi.spyOn(ReportHelper, "execute").mockImplementation(() => { });
        dialog.executeReport("_blank", "pdf", false);
        expect(executeSpy).not.toHaveBeenCalled();
        dialog.destroy();
    });

    it("executes a report from the toolbar buttons", async () => {
        const dialog = await makeDialog();
        vi.spyOn(dialog as any, "validateForm").mockReturnValue(true);
        const executeSpy = vi.spyOn(ReportHelper, "execute").mockImplementation(() => { });
        const buttons = dialog["getToolbarButtons"]();
        buttons.forEach(button => (button.onClick as any)({}));
        expect(executeSpy).toHaveBeenCalledTimes(buttons.length);
        expect((executeSpy.mock.calls[1][0] as any).extension).toBeNull();
        expect((executeSpy.mock.calls[2][0] as any).extension).toBe("pdf");
        expect((executeSpy.mock.calls[3][0] as any).extension).toBe("xlsx");
        expect((executeSpy.mock.calls[4][0] as any).extension).toBe("csv");
        dialog.destroy();
    });

    it("toggles toolbar buttons based on the report type", async () => {
        const dialog = await makeDialog(reportData({ IsDataOnlyReport: true }));
        expect(dialog["report"].IsDataOnlyReport).toBe(true);
        dialog["updateInterface"]();
        dialog.destroy();
    });

    it("toggles toolbar buttons for external reports", async () => {
        const dialog = await makeDialog(reportData({ IsExternalReport: true }));
        dialog["updateInterface"]();
        dialog.destroy();
    });

    it("shows only the Excel and CSV buttons for structured reports", async () => {
        const dialog = await makeDialog(reportData({ IsStructuredReport: true }));
        const shown = ["print-preview-button", "run-button", "export-pdf-button", "export-xlsx-button", "export-csv-button"]
            .filter(x => !(dialog["toolbar"].findButton(x)[0] as HTMLElement).hidden);
        expect(shown).toEqual(["export-xlsx-button", "export-csv-button"]);
        dialog.destroy();
    });

    it("hides the CSV button for other reports", async () => {
        const dialog = await makeDialog(reportData({ IsDataOnlyReport: true }));
        expect((dialog["toolbar"].findButton("export-csv-button")[0] as HTMLElement).hidden).toBe(true);
        expect((dialog["toolbar"].findButton("export-xlsx-button")[0] as HTMLElement).hidden).toBe(false);
        dialog.destroy();
    });
});
