import { Column, FormatterContext, FormatterResult } from "@serenity-is/sleekgrid";
import { commonIcons, formatterTypeInfo, iconClassName, nsSerenity, registerType, stringFormat } from "../../base";
import { Formatter } from "../../slick";
import { UploadHelper } from "../helpers/uploadhelper";
import { IInitializeColumn } from "./iinitializecolumn";

/** Renders a DB file path as a download link with an icon and optional original name. */
export class FileDownloadFormatter implements Formatter, IInitializeColumn {
    static [Symbol.typeInfo] = formatterTypeInfo(nsSerenity, [IInitializeColumn]); static { registerType(this); }

    /**
     * Creates a new FileDownloadFormatter.
     * @param props - Formatter options.
     * @param props.displayFormat - Format string for link text (default `"{0}"`).
     * @param props.originalNameProperty - Field holding the original file name.
     * @param props.iconClass - Icon class for the download icon.
     */
    constructor(public readonly props: { displayFormat?: string, originalNameProperty?: string, iconClass?: string } = {}) {
        this.props ??= {};
    }

    /**
     * Formats the stored file path as a download link.
     * @param ctx - Formatter context containing the cell value and row item.
     * @returns Anchor element markup or an empty string if the value is empty.
     */
    format(ctx: FormatterContext): FormatterResult {
        const dbFile = ctx.value as string;
        if (!dbFile)
            return '';

        const downloadUrl = FileDownloadFormatter.dbFileUrl(dbFile);
        let originalName = this.originalNameProperty ?
            ctx.item[this.originalNameProperty] as string : null;

        originalName = (originalName ?? '');
        const text = stringFormat((this.displayFormat ?? '{0}'),
            originalName, dbFile, downloadUrl);

        const iconClass = iconClassName(this.iconClass ?? commonIcons.download);

        return <a class="file-download-link" target="_blank" href={downloadUrl}><i class={iconClass}></i> {text}</a>;
    }

    /**
     * Builds the download URL for a temp/upload file, see {@link UploadHelper.dbFileUrl}.
     * @param filename - Stored file path, which is not encoded.
     * @returns Resolved URL under `~/upload/`.
     */
    static dbFileUrl(filename: string): string {
        return UploadHelper.dbFileUrl(filename);
    }

    /**
     * Declares `originalNameProperty` as a referenced field so it is fetched for formatting.
     * @param column - Column being initialized.
     */
    initializeColumn(column: Column): void {
        column.referencedFields = column.referencedFields || [];
        if (this.originalNameProperty) {
            column.referencedFields.push(this.originalNameProperty);
            return;
        }
    }

    /** Gets the format string for link text. @returns The display format. */
    get displayFormat() { return this.props.displayFormat; }
    /**
     * Sets the format string for link text.
     * @param value - The display format string.
     */
    set displayFormat(value) { this.props.displayFormat = value; }

    /** Gets the field holding the original file name. @returns The original name property. */
    get originalNameProperty() { return this.props.originalNameProperty; }
    /**
     * Sets the field holding the original file name.
     * @param value - The original name property.
     */
    set originalNameProperty(value) { this.props.originalNameProperty = value; }

    /** Gets the icon class for the download icon. @returns The icon class. */
    get iconClass() { return this.props.iconClass; }
    /**
     * Sets the icon class for the download icon.
     * @param value - The icon class.
     */
    set iconClass(value) { this.props.iconClass = value; }
}