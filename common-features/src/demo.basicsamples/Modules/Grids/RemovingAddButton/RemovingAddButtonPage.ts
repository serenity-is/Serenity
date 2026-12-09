import { ToolButton, gridPageInit, CommonActionKeys } from "@serenity-is/corelib";
import { SupplierGrid } from "@serenity-is/demo.northwind";
import { nsDemoBasicSamples } from "../../ServerTypes/Namespaces";

export default () => gridPageInit(RemovingAddButton)

export class RemovingAddButton extends SupplierGrid {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples);

    /**
     * This method is called to get list of buttons to be created.
     */
    protected override getButtons(): ToolButton[] {

        // call base method to get list of buttons
        // by default, base entity grid adds a few buttons, 
        // add, refresh, column selection in order.
        const buttons = super.getButtons();

        // here is several methods to remove add button
        // only one is enabled, others are commented

        // METHOD 1
        // we would be able to simply return an empty button list,
        // but this would also remove all other buttons
        // return [];

        // METHOD 2
        // remove by splicing (something like delete by index)
        // here we hard code add button index (not nice!)
        // buttons.splice(0, 1);

        // METHOD 3 - recommended
        // remove by splicing, but this time find button index
        // by its css class. it is the best and safer method
        buttons.splice(buttons.findIndex(x => x.action == CommonActionKeys.Add), 1);

        return buttons;
    }
}