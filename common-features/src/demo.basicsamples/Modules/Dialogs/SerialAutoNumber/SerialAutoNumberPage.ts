import { gridPageInit } from "@serenity-is/corelib";
import { CustomerDialog, CustomerGrid, CustomerService } from "@serenity-is/demo.northwind";
import { nsDemoBasicSamples } from "../../ServerTypes/Namespaces";

export default () => gridPageInit(SerialAutoNumberGrid);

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
            // only auto number when a key between 'A' and 'Z' is pressed
            if ((e.key >= "A" && e.key <= "Z") ||
                (e.key >= "a" && e.key <= "z"))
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
                this.form.CustomerID.value = response.Serial;

                // this is to mark numerical part after prefix
                (this.form.CustomerID.element[0] as any).setSelectionRange(prefix.length, response.Serial.length);
            });
        }
    }

}