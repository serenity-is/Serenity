import { proxyTexts } from "@serenity-is/corelib";

export const ExtensionsTexts: {
    Controls: {
        asKey(): typeof ExtensionsTexts.Controls;
        asTry(): typeof ExtensionsTexts.Controls;
        PasswordStrength: {
            asKey(): typeof ExtensionsTexts.Controls.PasswordStrength;
            asTry(): typeof ExtensionsTexts.Controls.PasswordStrength;
            readonly Confirmed: string;
            readonly Digit: string;
            readonly Fair: string;
            readonly Good: string;
            readonly Lowercase: string;
            readonly MinLength: string;
            readonly RuleMet: string;
            readonly RuleNotMet: string;
            readonly Rules: string;
            readonly Strength: string;
            readonly Strong: string;
            readonly Symbol: string;
            readonly Uppercase: string;
            readonly Weak: string;
        };
        PdfExport: {
            asKey(): typeof ExtensionsTexts.Controls.PdfExport;
            asTry(): typeof ExtensionsTexts.Controls.PdfExport;
            readonly PartialList: string;
        };
        ReportDialog: {
            asKey(): typeof ExtensionsTexts.Controls.ReportDialog;
            asTry(): typeof ExtensionsTexts.Controls.ReportDialog;
            readonly PageTitle: string;
            readonly Preview: string;
            readonly Report: string;
            readonly Run: string;
        };
    };
    Db: {
        asKey(): typeof ExtensionsTexts.Db;
        asTry(): typeof ExtensionsTexts.Db;
        Common: {
            asKey(): typeof ExtensionsTexts.Db.Common;
            asTry(): typeof ExtensionsTexts.Db.Common;
            UserPreference: {
                asKey(): typeof ExtensionsTexts.Db.Common.UserPreference;
                asTry(): typeof ExtensionsTexts.Db.Common.UserPreference;
                readonly EntityPlural: string;
                readonly EntitySingular: string;
                readonly Name: string;
                readonly PreferenceType: string;
                readonly UserId: string;
                readonly UserPreferenceId: string;
                readonly Value: string;
            };
        };
    };
    Forms: {
        asKey(): typeof ExtensionsTexts.Forms;
        asTry(): typeof ExtensionsTexts.Forms;
        Membership: {
            asKey(): typeof ExtensionsTexts.Forms.Membership;
            asTry(): typeof ExtensionsTexts.Forms.Membership;
            AccountSetup: {
                asKey(): typeof ExtensionsTexts.Forms.Membership.AccountSetup;
                asTry(): typeof ExtensionsTexts.Forms.Membership.AccountSetup;
                readonly PasswordChangeRequired: string;
                readonly PasswordChangeRequiredHint: string;
                readonly PasswordChangeRequiredTitle: string;
            };
            ChangePassword: {
                asKey(): typeof ExtensionsTexts.Forms.Membership.ChangePassword;
                asTry(): typeof ExtensionsTexts.Forms.Membership.ChangePassword;
                readonly FormTitle: string;
                readonly SubmitButton: string;
                readonly Success: string;
            };
            ForgotPassword: {
                asKey(): typeof ExtensionsTexts.Forms.Membership.ForgotPassword;
                asTry(): typeof ExtensionsTexts.Forms.Membership.ForgotPassword;
                readonly FormInfo: string;
                readonly FormTitle: string;
                readonly SubmitButton: string;
                readonly SuccessMessage: string;
            };
            Impersonation: {
                asKey(): typeof ExtensionsTexts.Forms.Membership.Impersonation;
                asTry(): typeof ExtensionsTexts.Forms.Membership.Impersonation;
                readonly Restricted: string;
            };
            MyAccount: {
                asKey(): typeof ExtensionsTexts.Forms.Membership.MyAccount;
                asTry(): typeof ExtensionsTexts.Forms.Membership.MyAccount;
                readonly ChangePasswordDescription: string;
                readonly ChangePasswordRequired: string;
                readonly PasswordTitle: string;
                readonly SetPasswordDescription: string;
            };
            ResetPassword: {
                asKey(): typeof ExtensionsTexts.Forms.Membership.ResetPassword;
                asTry(): typeof ExtensionsTexts.Forms.Membership.ResetPassword;
                readonly EmailSubject: string;
                readonly FormTitle: string;
                readonly SubmitButton: string;
                readonly Success: string;
            };
            SetPassword: {
                asKey(): typeof ExtensionsTexts.Forms.Membership.SetPassword;
                asTry(): typeof ExtensionsTexts.Forms.Membership.SetPassword;
                readonly ElevatedActionsMessage: string;
                readonly EmailSentMessage: string;
                readonly EmailToSetPasswordMessage: string;
                readonly PageTitle: string;
                readonly SendEmailButton: string;
            };
        };
    };
    Site: {
        asKey(): typeof ExtensionsTexts.Site;
        asTry(): typeof ExtensionsTexts.Site;
        BasicProgressDialog: {
            asKey(): typeof ExtensionsTexts.Site.BasicProgressDialog;
            asTry(): typeof ExtensionsTexts.Site.BasicProgressDialog;
            readonly CancelTitle: string;
            readonly PleaseWait: string;
        };
        BulkServiceAction: {
            asKey(): typeof ExtensionsTexts.Site.BulkServiceAction;
            asTry(): typeof ExtensionsTexts.Site.BulkServiceAction;
            readonly AllHadErrorsFormat: string;
            readonly AllSuccessFormat: string;
            readonly ConfirmationFormat: string;
            readonly ErrorCount: string;
            readonly NothingToProcess: string;
            readonly SomeHadErrorsFormat: string;
            readonly SuccessCount: string;
        };
        Dialogs: {
            asKey(): typeof ExtensionsTexts.Site.Dialogs;
            asTry(): typeof ExtensionsTexts.Site.Dialogs;
            readonly PendingChangesConfirmation: string;
            readonly PendingChangesUnloadWarning: string;
        };
        Translation: {
            asKey(): typeof ExtensionsTexts.Site.Translation;
            asTry(): typeof ExtensionsTexts.Site.Translation;
            readonly AllTextsAlreadyTranslated: string;
            readonly Assembly: string;
            readonly CopyFailMessage: string;
            readonly CopySourceTranslations: string;
            readonly CopySuccessMessage: string;
            readonly CopyTargetTranslations: string;
            readonly CustomText: string;
            readonly EntityPlural: string;
            readonly HasTranslation: string;
            readonly Key: string;
            readonly OverrideConfirmation: string;
            readonly SaveChangesButton: string;
            readonly SaveSuccessMessage: string;
            readonly SourceLanguage: string;
            readonly SourceTargetLanguageSame: string;
            readonly SourceText: string;
            readonly TargetLanguage: string;
            readonly TargetLanguageRequired: string;
            readonly TargetText: string;
            readonly TranslateAllText: string;
            readonly TranslateText: string;
            readonly TranslateTextConfirmation: string;
            readonly TranslateTextDisabled: string;
            readonly UserTranslated: string;
        };
    };
    Validation: {
        asKey(): typeof ExtensionsTexts.Validation;
        asTry(): typeof ExtensionsTexts.Validation;
        readonly InvalidResetToken: string;
        ListExport: {
            asKey(): typeof ExtensionsTexts.Validation.ListExport;
            asTry(): typeof ExtensionsTexts.Validation.ListExport;
            readonly ColumnsOfAnotherList: string;
            readonly NoColumns: string;
            readonly NotAList: string;
            readonly NotAllowed: string;
            readonly TooManyExports: string;
            readonly TooManyRows: string;
            readonly UnknownColumn: string;
            readonly UnknownColumns: string;
            readonly UnknownFormat: string;
        };
        readonly MinRequiredPasswordLength: string;
        readonly NewPasswordSameAsOld: string;
        readonly PasswordConfirmMismatch: string;
        readonly PasswordManagedByDirectory: string;
        readonly PasswordStrengthRequireDigit: string;
        readonly PasswordStrengthRequireLowercase: string;
        readonly PasswordStrengthRequireNonAlphanumeric: string;
        readonly PasswordStrengthRequireUppercase: string;
        PermissionGrant: {
            asKey(): typeof ExtensionsTexts.Validation.PermissionGrant;
            asTry(): typeof ExtensionsTexts.Validation.PermissionGrant;
            readonly NotHeld: string;
            readonly NotListed: string;
            readonly SuperAdminOnly: string;
            readonly SuperAdminUsername: string;
            readonly UserNotHeld: string;
            readonly UserSuperAdmin: string;
        };
        readonly TooManyRequests: string;
        readonly UserPasswordNotChangeable: string;
        UserPreference: {
            asKey(): typeof ExtensionsTexts.Validation.UserPreference;
            asTry(): typeof ExtensionsTexts.Validation.UserPreference;
            readonly TooMany: string;
            readonly ValueTooLong: string;
        };
    };
} = /*#__PURE__*/ proxyTexts({}, '', {
    Controls: {
        PasswordStrength: {},
        PdfExport: {},
        ReportDialog: {}
    },
    Db: {
        Common: {
            UserPreference: {}
        }
    },
    Forms: {
        Membership: {
            AccountSetup: {},
            ChangePassword: {},
            ForgotPassword: {},
            Impersonation: {},
            MyAccount: {},
            ResetPassword: {},
            SetPassword: {}
        }
    },
    Site: {
        BasicProgressDialog: {},
        BulkServiceAction: {},
        Dialogs: {},
        Translation: {}
    },
    Validation: {
        ListExport: {},
        PermissionGrant: {},
        UserPreference: {}
    }
}) as any;