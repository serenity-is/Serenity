import { afterEach, describe, expect, it } from "vitest";
import { commonIcons, htmlEditorIcons } from "./icons";
import { deleteToolButton, saveAndCloseToolButton } from "../ui/dialogs/entitytoolbuttons";
import { Toolbar } from "../ui/widgets/toolbar";
import { ColumnPickerDialog } from "../ui/datagrid/columnpickerdialog";
import { FilterDisplayBar } from "../ui/filtering/filterdisplaybar";

const original = { ...commonIcons };

afterEach(() => {
    Object.assign(commonIcons, original);
});

describe("commonIcons", () => {
    it("has the Font Awesome icons the framework used before as defaults", () => {
        expect(commonIcons.add).toBe("fa fa-plus text-green");
        expect(commonIcons.refresh).toBe("fa fa-refresh text-blue");
        expect(commonIcons.delete).toBe("fa fa-trash-o text-danger");
        expect(commonIcons.saveAndClose).toBe("fa fa-check-circle text-purple");
        expect(commonIcons.close).toBe("fa fa-times");
        expect(htmlEditorIcons.bold).toBe("fa fa-bold");
    });

    it("is read when a button is defined, so an icon replaced later is used", () => {
        expect(deleteToolButton().icon).toBe(original.delete);

        commonIcons.delete = "my-icon my-trash";
        commonIcons.saveAndClose = "my-icon my-save";
        commonIcons.columnPicker = "my-icon my-columns";
        commonIcons.editFilter = "my-icon my-filter";
        expect(deleteToolButton().icon).toBe("my-icon my-trash");
        expect(saveAndCloseToolButton().icon).toBe("my-icon my-save");
        expect(ColumnPickerDialog.createToolButton({} as any).icon).toBe("my-icon my-columns");
        expect(FilterDisplayBar.createToolButton({}).icon).toBe("my-icon my-filter");

        const toolbar = new Toolbar({ buttons: [deleteToolButton()] }).init();
        expect(toolbar.domNode.querySelector(".delete-button i").className).toBe("my-icon my-trash");
    });

    it("leaves the icon a button sets itself", () => {
        commonIcons.delete = "my-icon my-trash";
        expect(deleteToolButton({ icon: "own-icon" }).icon).toBe("own-icon");
    });
});
