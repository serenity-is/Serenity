import { EntityGrid, Formatter, IInitializeColumn, UploadHelper, formatterTypeInfo, gridPageInit, registerType, resolveUrl } from "@serenity-is/corelib";
import { ProductDialog, ProductRow, ProductService } from "@serenity-is/demo.northwind";
import { Column, FormatterContext, FormatterResult, GridOptions } from "@serenity-is/sleekgrid";
import { SampleInfo } from "../../../sample-info";
import { InlineImageInGridColumns } from "../../../ServerTypes/Demo";
import { nsDemoBasicSamples } from "../../../ServerTypes/Namespaces";

export default () => {
    gridPageInit(InlineImageInGrid);

    return <SampleInfo sources={["InlineImageInGridColumns.cs"]}>
        <p>A formatter shows the images of the products in the cells. A product without an image shows an illustration of
            its category.</p>
        <p><b>Try it:</b> open a product and upload an image to see it here, with its thumbnail.</p>
    </SampleInfo>
}

/** The illustrations of the categories, by their IDs, for the products that have no image yet */
const categoryImages: Record<number, string> = {
    1: "beverages", 2: "condiments", 3: "confections", 4: "dairy", 5: "grains", 6: "meat", 7: "produce", 8: "seafood"
};

export class InlineImageFormatter implements Formatter, IInitializeColumn {
    static [Symbol.typeInfo] = formatterTypeInfo(nsDemoBasicSamples); static { registerType(this); }

    constructor(public readonly props: { fileProperty?: string, thumb?: boolean } = {}) {
    }

    format(ctx: FormatterContext): FormatterResult {

        let file = (this.props?.fileProperty ? ctx.item[this.props.fileProperty] : ctx.value) as string;
        // thumbnails are smaller than the images
        const style = { maxHeight: this.props?.thumb ? "75px" : "125px", maxWidth: "100%" };

        if (!file || !file.length) {
            const image = categoryImages[(ctx.item as ProductRow)?.CategoryID];
            return image ? <img src={resolveUrl(`~/Serenity.Demo.BasicSamples/images/products/${image}.svg`)} alt="" style={style} /> : "";
        }

        if (this.props?.thumb) {
            const parts = file.split('.');
            file = parts.slice(0, parts.length - 1).join('.') + '_t.jpg';
        }

        return <a class="inline-image" target="_blank" href={UploadHelper.dbFileUrl(file)}>
            <img src={UploadHelper.dbFileUrl(file)} alt="" style={style} /></a>;
    }

    initializeColumn(column: Column): void {
        column.referencedFields = column.referencedFields || [];
        column.referencedFields.push(ProductRow.Fields.CategoryID);
        if (this.props?.fileProperty)
            column.referencedFields.push(this.props.fileProperty);
    }
}

export class InlineImageInGrid<P = {}> extends EntityGrid<ProductRow, P> {
    static override[Symbol.typeInfo] = this.registerClass(nsDemoBasicSamples);

    protected override getColumnsKey() { return InlineImageInGridColumns.columnsKey; }
    protected override getDialogType() { return ProductDialog; }
    protected override getRowDefinition() { return ProductRow; }
    protected override getService() { return ProductService.baseUrl; }

    protected override getSlickOptions(): GridOptions {
        const opt = super.getSlickOptions();
        opt.rowHeight = 135;
        return opt;
    }
}