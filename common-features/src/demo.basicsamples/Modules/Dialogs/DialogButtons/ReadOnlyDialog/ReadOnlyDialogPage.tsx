import { EditorUtils, ToolButton, gridPageInit, CommonActionKeys } from "@serenity-is/corelib";
import { openSampleRecord, SupplierDialog, SupplierGrid } from "@serenity-is/demo.northwind";
import { nsDemoBasicSamples } from "../../../ServerTypes/Namespaces";
import { SampleInfo } from "../../../sample-info";

export default () => {
    const grid = gridPageInit(ReadOnlyGrid);
    openSampleRecord(grid);

    return <SampleInfo>
        <p>The dialog removes its save buttons, hides the delete button, and makes all of its editors read-only. The grid has no
            button to add a record.</p>
    </SampleInfo>
};

/**
 * A readonly grid that launches ReadOnlyDialog
 */
export class ReadOnlyGrid extends SupplierGrid {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples);

    protected override getDialogType() { return ReadOnlyDialog; }

    /**
     * Removing add button from grid using its css class
     */
    protected override getButtons(): ToolButton[] {
        const buttons = super.getButtons();
        buttons.splice(buttons.findIndex(x => x.action == CommonActionKeys.Add), 1);
        return buttons;
    }
}

export class ReadOnlyDialog extends SupplierDialog {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples);

    /**
     * This is the method that gets list of tool 
     * buttons to be created in a dialog.
     *
     * Here we'll remove save and close button, and
     * apply changes buttons. 
     */
    protected override getToolbarButtons(): ToolButton[] {
        const buttons = super.getToolbarButtons();

        // We could also remove delete button here, but for demonstration 
        // purposes we'll hide it in another method (updateInterface)

        // the apply changes button is not one of them when it is an item of a split save button
        return buttons.filter(x => x.action != CommonActionKeys.SaveAndClose && x.action != CommonActionKeys.ApplyChanges);
    }

    /**
     * This method is a good place to update states of
     * interface elements. It is called after dialog
     * is initialized and an entity is loaded into dialog.
     * This is also called in new item mode.
     */
    protected override updateInterface(): void {

        super.updateInterface();

        // finding all editor elements and setting their readonly attribute
        EditorUtils.setReadonly(this.domNode.querySelectorAll('.editor'), true);

        // remove required asterisk (*)
        this.domNode.querySelectorAll('sup').forEach(el => el.hidden = true);

        // the buttons of a toolbar are hidden by their action, here the delete button. It is done through the
        // toolbar instead of toggling the button itself, so it is not undone when the toolbar updates its buttons
        this.toolbar.setActionHidden(CommonActionKeys.Delete, true);

        // we could also hide the save buttons just like the delete button, if we did not remove them in
        // getToolbarButtons():
        // 
        // this.toolbar.setActionHidden(CommonActionKeys.ApplyChanges, true);
        // this.toolbar.setActionHidden(CommonActionKeys.SaveAndClose, true);

        // instead of hiding, we could disable a button
        // 
        // this.toolbar.setActionDisabled(CommonActionKeys.Delete, true);
    }

    /**
     * This method is called when dialog title needs to be updated.
     * Base class returns something like 'Edit xyz' for edit mode,
     * and 'New xyz' for new record mode.
     * 
     * But our dialog is readonly, so we should change it to 'View xyz'
     */
    protected override getEntityTitle(): string {

        if (!this.isEditMode()) {
            // we shouldn't hit here, but anyway for demo...
            return "How did you manage to open this dialog in new record mode?";
        }
        else {
            // entitySingular is type of record this dialog edits. something like 'Supplier'.
            // you could hardcode it, but this is for demonstration
            const entityType = super.getEntitySingular();

            // get name field value of record this dialog edits
            const name = this.getEntityNameFieldValue() || "";

            // you could use format with a local text, but again demo...
            return 'View ' + entityType + " (" + name + ")";
        }
    }

    /**
     * This method is actually the one that calls getEntityTitle()
     * and updates the dialog title. We could do it here too...
     */
    protected override updateTitle(): void {
        super.updateTitle();

        // remove super.updateTitle() call above and uncomment 
        // below line if you'd like to use this version
        // 
        // this.dialogTitle = 'View Supplier (' + this.getEntityNameFieldValue() + ')';
    }

}