import { proxyTexts } from "../localtext";

namespace webTexts {
    export declare namespace Controls {
        export function asKey(): typeof Controls;
        export function asTry(): typeof Controls;
        namespace Buttons {
            export function asKey(): typeof Buttons;
            export function asTry(): typeof Buttons;
            export const Clear: string;
            export const ClearFilters: string;
            export const Close: string;
            export const CopyLink: string;
            export const Delete: string;
            export const Discard: string;
            export const Edit: string;
            export const ExportCsv: string;
            export const MoreActions: string;
            export const Open: string;
            export const Refresh: string;
            export const Retry: string;
            export const Save: string;
        }
        namespace CheckTreeEditor {
            export function asKey(): typeof CheckTreeEditor;
            export function asTry(): typeof CheckTreeEditor;
            export const SelectAll: string;
        }
        namespace ColumnPickerDialog {
            export function asKey(): typeof ColumnPickerDialog;
            export function asTry(): typeof ColumnPickerDialog;
            export const HiddenColumns: string;
            export const HideHint: string;
            export const ResetAllSettings: string;
            export const ResetAllSettingsConfirm: string;
            export const RestoreDefaults: string;
            export const ShowHint: string;
            export const Title: string;
            export const VisibleColumns: string;
        }
        namespace DataGrid {
            export function asKey(): typeof DataGrid;
            export function asTry(): typeof DataGrid;
            export const NewButton: string;
        }
        namespace DateTimeEditor {
            export function asKey(): typeof DateTimeEditor;
            export function asTry(): typeof DateTimeEditor;
            export const SetToNow: string;
        }
        namespace EntityDialog {
            export function asKey(): typeof EntityDialog;
            export function asTry(): typeof EntityDialog;
            export const ApplyChangesButton: string;
            export const CloneButton: string;
            export const DeleteButton: string;
            export const DeleteConfirmation: string;
            export const EditButton: string;
            export const EditRecordTitle: string;
            export const LocalizationBack: string;
            export const LocalizationButton: string;
            export const LocalizationConfirmation: string;
            export const KeepEditingButton: string;
            export const UnsavedChangesMessage: string;
            export const DiscardConfirmation: string;
            export const PreviousRecordButton: string;
            export const NextRecordButton: string;
            export const RecordPosition: string;
            export const NewRecordTitle: string;
            export const SaveAndCloseHint: string;
            export const SaveAndNewButton: string;
            export const SaveAndNextButton: string;
            export const SaveButton: string;
            export const SaveAndKeepOpenHotkeyHint: string;
            export const SaveHotkeyHint: string;
            export const SaveSuccessMessage: string;
            export const UndeleteButton: string;
            export const UndeleteConfirmation: string;
            export const UpdateButton: string;
            export const ViewRecordTitle: string;
        }
        namespace EntityGrid {
            export function asKey(): typeof EntityGrid;
            export function asTry(): typeof EntityGrid;
            export const IncludeDeletedToggle: string;
            export const NewButton: string;
            export const RefreshButton: string;
            export const RowEditActionsTitle: string;
            export const SaveChangesButton: string;
            export const UndoChangesButton: string;
        }
        namespace FilterPanel {
            export function asKey(): typeof FilterPanel;
            export function asTry(): typeof FilterPanel;
            export const AddFilter: string;
            export const All: string;
            export const And: string;
            export const AndInParens: string;
            export const ApplyGroups: string;
            export const ChangeAndOr: string;
            export const ClearGroups: string;
            export const CurrentFilter: string;
            export const DialogTitle: string;
            export const EditFilter: string;
            export const EffectiveEmpty: string;
            export const EffectiveFilter: string;
            export const FixErrorsMessage: string;
            export const GroupBy: string;
            export const InvalidDate: string;
            export const InvalidNumber: string;
            export const InvalidOperator: string;
            namespace OperatorFormats {
                export function asKey(): typeof OperatorFormats;
                export function asTry(): typeof OperatorFormats;
                export const bw: string;
                export const contains: string;
                export const eq: string;
                // js keyword!: export const false: string;
                export const ge: string;
                export const gt: string;
                // js keyword!: export const in: string;
                export const isnotnull: string;
                export const isnull: string;
                export const le: string;
                export const lt: string;
                export const ne: string;
                export const startswith: string;
                // js keyword!: export const true: string;
            }
            namespace OperatorNames {
                export function asKey(): typeof OperatorNames;
                export function asTry(): typeof OperatorNames;
                export const bw: string;
                export const contains: string;
                export const eq: string;
                // js keyword!: export const false: string;
                export const ge: string;
                export const gt: string;
                // js keyword!: export const in: string;
                export const isnotnull: string;
                export const isnull: string;
                export const le: string;
                export const lt: string;
                export const ne: string;
                export const startswith: string;
                // js keyword!: export const true: string;
            }
            export const Or: string;
            export const OrInParens: string;
            export const RemoveField: string;
            export const ResetButton: string;
            export const ResetFilterHint: string;
            export const SearchButton: string;
            export const SelectField: string;
            export const ThenBy: string;
            export const ValueRequired: string;
        }
        namespace HtmlContentEditor {
            export function asKey(): typeof HtmlContentEditor;
            export function asTry(): typeof HtmlContentEditor;
            export const AlignCenter: string;
            export const AlignJustify: string;
            export const AlignLeft: string;
            export const AlignRight: string;
            export const BackgroundColor: string;
            export const Bold: string;
            export const Copy: string;
            export const Cut: string;
            export const FindAndReplace: string;
            export const Font: string;
            export const FontSize: string;
            export const Format: string;
            export const HeadingLevel: string;
            export const HorizontalRule: string;
            export const Hyperlink: string;
            export const Indent: string;
            export const InlineCode: string;
            export const InsertImage: string;
            export const InsertTable: string;
            export const Italic: string;
            export const Maximize: string;
            export const NormalText: string;
            export const OrderedList: string;
            export const Outdent: string;
            export const Paste: string;
            export const PasteAsPlainText: string;
            export const PasteFromWord: string;
            export const Redo: string;
            export const RemoveFormat: string;
            export const RemoveHeading: string;
            export const RemoveHyperlink: string;
            export const StrikeThrough: string;
            export const Subscript: string;
            export const Superscript: string;
            export const TextColor: string;
            export const ToggleHeading: string;
            export const Underline: string;
            export const Undo: string;
            export const UnorderedList: string;
            export const ViewSource: string;
        }
        namespace Pager {
            export function asKey(): typeof Pager;
            export function asTry(): typeof Pager;
            export const DefaultLoadError: string;
            export const LoadingStatus: string;
            export const NoRowStatus: string;
            export const FirstPage: string;
            export const LastPage: string;
            export const NextPage: string;
            export const Page: string;
            export const PageStatus: string;
            export const PreviousPage: string;
            export const RangeStatus: string;
            export const Refresh: string;
            export const RowsPerPage: string;
        }
        namespace PropertyGrid {
            export function asKey(): typeof PropertyGrid;
            export function asTry(): typeof PropertyGrid;
            export const RequiredHint: string;
        }
        namespace QuickFilterBar {
            export function asKey(): typeof QuickFilterBar;
            export function asTry(): typeof QuickFilterBar;
            export const ClearFilters: string;
            export const ClearFiltersHint: string;
            export const Filters: string;
        }
        namespace QuickSearch {
            export function asKey(): typeof QuickSearch;
            export function asTry(): typeof QuickSearch;
            export const FieldSelection: string;
            export const Hint: string;
            export const Placeholder: string;
        }
        namespace SelectEditor {
            export function asKey(): typeof SelectEditor;
            export function asTry(): typeof SelectEditor;
            export const AjaxError: string;
            export const ClearAll: string;
            export const ClearAllMatching: string;
            export const ClearShown: string;
            export const ClickToDefine: string;
            export const EmptyItemText: string;
            export const InplaceAdd: string;
            export const InplaceEdit: string;
            export const InputTooLong: string;
            export const InputTooShort: string;
            export const LoadMore: string;
            export const MultipleMatches: string;
            export const NoMatches: string;
            export const NoResultsClickToDefine: string;
            export const Searching: string;
            export const SelectedItems: string;
            export const SelectionTooBig: string;
            export const SelectAll: string;
            export const SelectAllMatching: string;
            export const SelectShown: string;
            export const SingleMatch: string;
            export const UnlistedValue: string;
        }
    }
    export declare namespace Dialogs {
        export function asKey(): typeof Dialogs;
        export function asTry(): typeof Dialogs;
        export const AlertTitle: string;
        export const CancelButton: string;
        export const ConfirmationTitle: string;
        export const InformationTitle: string;
        export const MaximizeHint: string;
        export const NoButton: string;
        export const OkButton: string;
        export const Prompt: string;
        export const RestoreHint: string;
        export const SuccessTitle: string;
        export const WarningTitle: string;
        export const YesButton: string;
    }
    export declare namespace Validation {
        export function asKey(): typeof Validation;
        export function asTry(): typeof Validation;
        export const CaptchaMismatch: string;
        export const DateInvalid: string;
        export const DayHourAndMin: string;
        export const Decimal: string;
        export const Digits: string;
        export const Email: string;
        export const EmailExists: string;
        export const EmailMultiple: string;
        export const HourAndMin: string;
        export const IncorrectPassword: string;
        export const Integer: string;
        export const InvalidFormMessage: string;
        export const MaxDate: string;
        export const MaxLength: string;
        export const MinDate: string;
        export const MinLength: string;
        export const PasswordConfirm: string;
        export const Range: string;
        export const Required: string;
        export const UniqueConstraint: string;
        export const Url: string;
        export const Username: string;
        export const UsernameExists: string;
        export const Xss: string;
    }

}

const textsProxy: typeof webTexts = proxyTexts({}, '', {
    Controls: {
        Buttons: {},
        CheckTreeEditor: {},
        ColumnPickerDialog: {},
        DataGrid: {},
        DateTimeEditor: {},
        EntityDialog: {},
        EntityGrid: {},
        FilterPanel: {
            OperatorFormats: {},
            OperatorNames: {}
        },
        HtmlContentEditor: {},
        Pager: {},
        PropertyGrid: {},
        QuickFilterBar: {},
        QuickSearch: {},
        SelectEditor: {}
    },
    Dialogs: {},
    Validation: {}
}) as any;

/** The texts of the buttons that many pages and dialogs share, e.g. Save, Refresh or Discard changes. */
export const ButtonTexts = textsProxy.Controls.Buttons;
export const CheckTreeEditorTexts = textsProxy.Controls.CheckTreeEditor;
export const ColumnPickerDialogTexts = textsProxy.Controls.ColumnPickerDialog;
export const DataGridTexts = textsProxy.Controls.DataGrid;
export const DateTimeEditorTexts = textsProxy.Controls.DateTimeEditor;
export const EntityDialogTexts = textsProxy.Controls.EntityDialog;
export const EntityGridTexts = textsProxy.Controls.EntityGrid;
export const FilterPanelTexts = textsProxy.Controls.FilterPanel;
export const FormValidationTexts = textsProxy.Validation;
export const HtmlContentEditorTexts = textsProxy.Controls.HtmlContentEditor;
export const PagerTexts = textsProxy.Controls.Pager;
export const PropertyGridTexts = textsProxy.Controls.PropertyGrid;
export const QuickFilterBarTexts = textsProxy.Controls.QuickFilterBar;
export const QuickSearchTexts = textsProxy.Controls.QuickSearch;
export const SelectEditorTexts = textsProxy.Controls.SelectEditor;