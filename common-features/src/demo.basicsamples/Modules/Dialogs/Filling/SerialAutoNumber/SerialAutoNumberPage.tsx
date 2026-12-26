import { gridPageInit } from "@serenity-is/corelib";
import { CustomerDialog, CustomerGrid, CustomerService, openSampleRecord } from "@serenity-is/demo.northwind";
import { nsDemoBasicSamples } from "../../../ServerTypes/Namespaces";
import { SampleInfo } from "../../../sample-info";

export default () => {
    const grid = gridPageInit(SerialAutoNumberGrid);
    openSampleRecord(grid, { isNew: true });

    return <SampleInfo>
        <p>The dialog asks a service for the next number of a prefix, as it is common for invoices. A new customer gets C0001, or
            C0002 if there is a C0001.</p>
        <p><b>Try it:</b> clear the customer ID and type X, to get the next number that starts with it.</p>
    </SampleInfo>
};

/**
 * Subclass of CustomerGrid to override dialog type to SerialAutoNumberDialog
 */
export class SerialAutoNumberGrid extends CustomerGrid {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples);

    protected override getDialogType() { return SerialAutoNumberDialog; }
}

export class SerialAutoNumberDialog extends CustomerDialog {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples);

    protected override async deferredInit() {
        await super.deferredInit();

        this.form.CustomerID.element.on('keyup', (e: KeyboardEvent) => {
            // only auto number when a key between 'A' and 'Z' is pressed, and not for the ones like "Backspace"
            if (/^[a-z]$/i.test(e.key))
                this.getNextNumber();
        });
    }

    protected override afterLoadEntity() {
        super.afterLoadEntity();

        // fill next number in new record mode
        if (this.isNew())
            this.getNextNumber();
    }

    private getNextNumber() {

        const val = this.form.CustomerID.value?.trim();

        // we will only get next number when customer ID is empty or 1 character in length
        if (!val || val.length <= 1) {

            // if no customer ID yet (new record mode probably) use 'C' as a prefix
            const prefix = (val || 'C').toUpperCase();

            // call our service, see CustomerEndpoint.cs and CustomerRepository.cs
            CustomerService.GetNextNumber({
                Prefix: prefix,
                Length: 5 // we want service to search for and return serials of 5 in length
            }, response => {
                // the user may have typed something else, or closed the dialog, until the number is here
                if (!this.domNode || (this.form.CustomerID.value?.trim() || '') !== (val || ''))
                    return;

                // the number that the dialog fills in is not a change of the user, so closing the dialog, or leaving the
                // page, doesn't ask about it
                const changed = this.getSaveState() != this["loadedState"];
                this.form.CustomerID.value = response.Serial;
                if (!changed) {
                    this["loadedState"] = this.getSaveState();
                    this.resetUnsavedChanges();
                }

                // this is to mark numerical part after prefix
                (this.form.CustomerID.element[0] as any).setSelectionRange(prefix.length, response.Serial.length);
            });
        }
    }

}