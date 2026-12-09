import { afterEach, describe, expect, it } from "vitest";
import { commonIcons, htmlEditorIcons, iconWithColor } from "./icons";
import { deleteToolButton, saveAndCloseToolButton } from "../ui/dialogs/entitytoolbuttons";
import { Toolbar, type ToolButton } from "../ui/widgets/toolbar";
import { ColumnPickerDialog } from "../ui/datagrid/columnpickerdialog";
import { FilterDisplayBar } from "../ui/filtering/filterdisplaybar";

const original = { ...commonIcons };

afterEach(() => {
    Object.assign(commonIcons, original);
});

describe("commonIcons", () => {
    it("has the Font Awesome icons the framework used before as defaults, without their colors", () => {
        expect(commonIcons.add).toBe("fa fa-plus");
        expect(commonIcons.refresh).toBe("fa fa-refresh");
        expect(commonIcons.delete).toBe("fa fa-trash");
        expect(commonIcons.close).toBe("fa fa-times");
        expect(htmlEditorIcons.bold).toBe("fa fa-bold");
    });

    function rendered(tb: ToolButton): string {
        return new Toolbar({ buttons: [tb] }).init().domNode.querySelector(".tool-button i").className;
    }

    it("the buttons of the grids and dialogs have the colors they had, as their iconColor", () => {
        expect(deleteToolButton().icon).toBe("fa fa-trash");
        expect(deleteToolButton().iconColor).toBe("danger");
        expect(rendered(deleteToolButton())).toBe("fa fa-trash text-danger");
        expect(rendered(saveAndCloseToolButton())).toBe("fa fa-check-circle text-purple");
        expect(rendered(ColumnPickerDialog.createToolButton({} as any))).toBe("fa fa-th-list text-blue");
        expect(rendered(FilterDisplayBar.createToolButton({}))).toBe("fa fa-filter");
    });

    it("iconWithColor adds a color unless the icon has one", () => {
        expect(iconWithColor("fa fa-plus", "green")).toBe("fa fa-plus text-green");
        expect(iconWithColor("fa fa-plus text-danger", "green")).toBe("fa fa-plus text-danger");
        expect(iconWithColor("sv-plus", "green")).toBe("sv-plus text-green");
        expect(iconWithColor("context-icon sv-plus", "green")).toBe("context-icon sv-plus text-green");
        expect(iconWithColor("", "green")).toBe("");
        expect(iconWithColor("fa fa-plus", null)).toBe("fa fa-plus");
    });

    it("is read when a button is defined, so an icon replaced later is used", () => {
        commonIcons.delete = "my-icon my-trash";
        commonIcons.saveAndClose = "my-icon my-save text-success";
        commonIcons.columnPicker = "my-icon my-columns";
        commonIcons.editFilter = "my-icon my-filter";
        expect(deleteToolButton().icon).toBe("my-icon my-trash");
        // the color of the button is added, unless the icon has one
        expect(rendered(deleteToolButton())).toBe("my-icon my-trash text-danger");
        expect(rendered(saveAndCloseToolButton())).toBe("my-icon my-save text-success");
        expect(rendered(ColumnPickerDialog.createToolButton({} as any))).toBe("my-icon my-columns text-blue");
        expect(rendered(FilterDisplayBar.createToolButton({}))).toBe("my-icon my-filter");
    });

    it("leaves the icon a button sets itself", () => {
        commonIcons.delete = "my-icon my-trash";
        expect(deleteToolButton({ icon: "own-icon" }).icon).toBe("own-icon");
    });
});
