import { commonIcons, FilterPanelTexts, nsSerenity } from "../../base";
import { CommonActionKeys, type ToolButton, type ToolButtonProps } from "../widgets/toolbar";
import { FilterDialog } from "./filterdialog";
import { FilterWidgetBase } from "./filterwidgetbase";
import { Attributes } from "../../types/attributes";

/**
 * A bar that displays the effective filter and lets users edit or reset it.
 * @typeParam P - Widget props type.
 */
export class FilterDisplayBar<P = {}> extends FilterWidgetBase<P> {
    // it has nothing to wait for, and the ones that create it use it at once, so it initializes in its constructor,
    // whatever Widget.defaultDeferInit says
    static override[Symbol.typeInfo] = this.registerClass(nsSerenity, [Attributes.deferInit(false)]);

    /**
     * Renders the filter display bar contents.
     * @returns The rendered content.
     */
    protected override renderContents(): any {
        const openFilterDialog = async (e: Event) => {
            e.preventDefault();
            const store = this.get_store();
            // the dialog may defer its initialization, so its filter panel exists only once it is initialized
            const dialog = await new FilterDialog({}).initAsync();
            dialog.get_filterPanel().set_store(store);
            dialog.dialogOpen(null);
        };

        return (
            <div>
                <a class="reset" href="#" title={FilterPanelTexts.ResetFilterHint} onClick={(e) => {
                    e.preventDefault();
                    this.get_store().get_items().length = 0;
                    this.get_store().raiseChanged();
                }}></a>
                <a class="edit" href="#" onClick={openFilterDialog}>{FilterPanelTexts.EditFilter}</a>
                <div class="current">
                    <span class="cap">{FilterPanelTexts.EffectiveFilter}</span>
                    <a class="txt" href="#" onClick={openFilterDialog}></a>
                </div>
            </div>
        );
    }

    /**
     * Updates the display when the filter store changes.
     */
    protected override filterStoreChanged() {
        super.filterStoreChanged();

        let displayText = this.get_store().get_displayText()?.trim() || null;

        this.element.findFirst('.current').toggle(displayText != null);
        this.element.findFirst('.reset').toggle(displayText != null);

        if (displayText == null)
            displayText = FilterPanelTexts.EffectiveEmpty;

        this.element.findFirst('.txt').text('[' + displayText + ']');
    }

    /**
     * Creates a toolbar button that opens the filter dialog.
     * @param opt - Tool button overrides.
     * @returns Tool button definition.
     */
    public static createToolButton(opt: Partial<ToolButtonProps>): ToolButton {
        return {
            hint: FilterPanelTexts.EditFilter,
            action: CommonActionKeys.EditFilter,
            cssClass: "edit-filter-button",
            icon: commonIcons.editFilter,
            ...opt
        };
    }
}
