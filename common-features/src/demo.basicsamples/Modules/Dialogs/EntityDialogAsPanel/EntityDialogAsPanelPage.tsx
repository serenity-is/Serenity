import { Attributes, notifySuccess, PanelAttribute, resolveUrl, SaveInitiator, SaveResponse, CommonActionKeys } from "@serenity-is/corelib";
import { OrderDialog, type OrderRow } from "@serenity-is/demo.northwind";
import { SampleInfo } from "../../sample-info";
import { nsDemoBasicSamples } from "../../ServerTypes/Namespaces";
import "./EntityDialogAsPanelPage.css";

export default (model: number | OrderRow) => {

    // first create a new dialog, store it in globalThis, e.g. window so that sample can access it from outsite the module
    const myDialogAsPanel = new EntityDialogAsPanel();

    // load a new entity if url ends with "new" instead of an ID, or load order with ID specified in page URL
    // here we use done event in second parameter, to be sure operation succeeded before showing the panel
    myDialogAsPanel.load(model || {}, function () {
        // if we didn't reach here, probably there is no order with specified ID in url
        myDialogAsPanel.domNode.hidden = false;
        document.querySelector('#PanelDiv').append(myDialogAsPanel.domNode);
        myDialogAsPanel.arrange();
    });

    return <SampleInfo sources={[".css"]}>
        <p>This sample demonstrates how to use an entity dialog as an inline panel. Try operations below:</p>
        <br />
        <ul>
            <li><a href={resolveUrl("~/BasicSamples/EntityDialogAsPanel/new")}>Switch to new record mode by changing URL</a></li>
            <li><a href={resolveUrl("~/BasicSamples/EntityDialogAsPanel/11068")}>Load Order with ID 11068 by changing URL</a></li>
            <li><a id="SwitchToNewRecordMode" role="button" class="link" onClick={() => {
                myDialogAsPanel.load({}, function () { notifySuccess('Switched to new record mode'); });
            }}>Switch to new record mode with Javascript</a></li>
            <li><a id="LoadEntityWithId" role="button" class="link" onClick={() => {
                myDialogAsPanel.load({ OrderID: 11048 }, function () { notifySuccess('Loaded order with ID 11048'); });
            }}>Load Order with ID 11048 with javascript</a></li>
            <li><a href={resolveUrl("~/BasicSamples/EntityDialogAsPanel/11077")}>Back to Order with ID 11077 by changing URL</a></li>
        </ul>
    </SampleInfo>
}

/**
 * A version of order dialog converted to a panel by adding PanelAttribute.
 */
export class EntityDialogAsPanel extends OrderDialog {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples, [Attributes.panel]);

    // it is a part of the page, without the title bar and the footer of a dialog, so its buttons are in its toolbar
    protected override useButtonPlacement() { return false; }

    protected override updateInterface() {
        super.updateInterface();

        this.toolbar.setActionHidden(CommonActionKeys.Delete, true);
        this.toolbar.setActionHidden(CommonActionKeys.ApplyChanges, true);
    }

    protected override onSaveSuccess(response: SaveResponse, initiator: SaveInitiator) {
        this.showSaveSuccessMessage(response, initiator);
    }
}