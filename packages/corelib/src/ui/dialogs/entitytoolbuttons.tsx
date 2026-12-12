import { DialogTexts, EntityDialogTexts, commonIcons } from "../../base";
import { ToolButton, CommonActionKeys } from "../widgets/toolbar";

/**
 * Identifies how a save operation was initiated.
 */
export type SaveInitiator = "save-and-close" | "apply-changes" | "save-and-new" | "save-and-next";

/**
 * Creates a toolbar button that saves the entity and closes the dialog. Ctrl+S is the last one of its hotkeys, so it is for
 * the apply changes button in a dialog that shows that one, and for this button in the others.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export function saveAndCloseToolButton(opt?: ToolButton): ToolButton {
    return {
        title: EntityDialogTexts.SaveButton,
        action: CommonActionKeys.SaveAndClose,
        cssClass: 'save-and-close-button',
        icon: commonIcons.saveAndClose,
        iconColor: "purple",
        hotkey: ['mod+shift+enter', 'alt+s', 'mod+s'],
        ...opt
    }
}

/**
 * Creates a toolbar button that saves the entity and keeps the dialog open.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export function applyChangesToolButton(opt?: ToolButton): ToolButton {
    return {
        title: '',
        hint: EntityDialogTexts.ApplyChangesButton,
        action: CommonActionKeys.ApplyChanges,
        cssClass: 'apply-changes-button',
        icon: commonIcons.applyChanges,
        iconColor: "purple",
        hotkey: ['mod+s', 'alt+a'],
        ...opt
    }
}

/**
 * Creates the cancel button of a dialog that has its save button in its footer, which closes it without saving.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export function cancelToolButton(opt?: ToolButton): ToolButton {
    return {
        title: DialogTexts.CancelButton,
        action: CommonActionKeys.Cancel,
        cssClass: 'cancel-button',
        kind: "outline",
        placement: "footer",
        ...opt
    }
}

/**
 * Creates the item of the save button that saves the entity and loads a new one, see `saveSplitToolButton`.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export function saveAndNewToolButton(opt?: ToolButton): ToolButton {
    return {
        title: EntityDialogTexts.SaveAndNewButton,
        action: CommonActionKeys.SaveAndNew,
        cssClass: 'save-and-new-button',
        ...opt
    }
}

/**
 * Creates the item of the save button that saves the entity and loads the next one of the list the dialog was
 * opened from, see `saveSplitToolButton` and `EntityDialog.navigationSource`.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export function saveAndNextToolButton(opt?: ToolButton): ToolButton {
    return {
        title: EntityDialogTexts.SaveAndNextButton,
        action: CommonActionKeys.SaveAndNext,
        cssClass: 'save-and-next-button',
        ...opt
    }
}

/**
 * Makes a save button a split button, whose arrow opens the other ways of saving, e.g. the apply changes button as
 * its "Save & Keep Open" item. An item that has a hint and no title, like the apply changes button, has its hint
 * as its title, and the items have no icons and colors of their own.
 * @param save - The save button, e.g. the result of `saveAndCloseToolButton`.
 * @param items - The other buttons, e.g. the results of `applyChangesToolButton` and `saveAndNewToolButton`.
 * @returns Tool button definition.
 */
export function saveSplitToolButton(save: ToolButton, items: ToolButton[]): ToolButton {
    return {
        ...save,
        type: "split",
        items: items.filter(x => x).map(({ icon, iconColor, ...item }) => ({ ...item, title: item.title || item.hint, hint: null as string }))
    }
}

/**
 * Creates a toolbar button that deletes the entity.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export function deleteToolButton(opt?: ToolButton): ToolButton {
    return {
        title: EntityDialogTexts.DeleteButton,
        action: CommonActionKeys.Delete,
        cssClass: 'delete-button',
        icon: commonIcons.delete,
        iconColor: "danger",
        hotkey: 'alt+x',
        ...opt
    }
}

/**
 * Creates a toolbar button that undeletes a soft-deleted entity.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export function undeleteToolButton(opt?: ToolButton): ToolButton {
    return {
        title: EntityDialogTexts.UndeleteButton,
        action: CommonActionKeys.UndoDelete,
        cssClass: 'undo-delete-button',
        ...opt
    }
}

/**
 * Creates a toolbar button that switches the dialog to edit mode.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export function editToolButton(opt?: ToolButton): ToolButton {
    return {
        title: EntityDialogTexts.EditButton,
        action: CommonActionKeys.Edit,
        cssClass: 'edit-button',
        icon: commonIcons.editMode,
        ...opt
    }
}

/**
 * Creates a toolbar button that toggles the localization editor.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export function localizationToolButton(opt?: ToolButton): ToolButton {
    return {
        title: EntityDialogTexts.LocalizationButton,
        action: CommonActionKeys.Localization,
        cssClass: 'localization-button',
        ...opt
    }
}

/**
 * Creates a toolbar button that clones the current entity.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export function cloneToolButton(opt?: ToolButton): ToolButton {
    return {
        title: EntityDialogTexts.CloneButton,
        action: CommonActionKeys.Clone,
        cssClass: 'clone-button',
        icon: commonIcons.clone,
        ...opt
    }
}