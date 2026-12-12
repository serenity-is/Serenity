import { Formatter, IInitializeColumn, LazyLoadInclude, faIcon, formatterTypeInfo, registerType } from "@serenity-is/corelib";
import { Column, FormatterContext, FormatterResult } from "@serenity-is/sleekgrid";
import { Gender } from "../ServerTypes/Demo";
import { nsDemoNorthwind } from "../ServerTypes/Namespaces";

export class EmployeeFormatter implements Formatter, LazyLoadInclude {
    static [Symbol.typeInfo] = formatterTypeInfo(nsDemoNorthwind, [IInitializeColumn]); static { registerType(this); }

    constructor(public readonly props: { genderProperty?: string } = {}) {
        this.props ??= {};
    }

    format(ctx: FormatterContext): FormatterResult {
        // a header filter lists names without their rows, so the gender is not known
        if (!this.props.genderProperty || !ctx.value?.trim?.() || ctx.purpose === "header-filter")
            return <>{ctx.value}</>

        let female = ctx.item[this.props.genderProperty] === Gender.Female;
        return <><i class={[faIcon(female ? "female" : "male", female ? "danger" : "primary"), "text-opacity-75"]}></i> {ctx.value}</>;
    }

    public initializeColumn(column: Column) {
        column.referencedFields = column.referencedFields || [];
        if (this.props.genderProperty)
            column.referencedFields.push(this.props.genderProperty);
    }
}
