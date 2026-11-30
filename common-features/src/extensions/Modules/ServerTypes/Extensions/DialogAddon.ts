export interface DialogAddon {
    Key?: string;
    Placement?: string;
    Title?: string;
    Icon?: string;
    Hint?: string;
    Order?: number;
    Component?: string;
    Url?: string;
    Target?: string;
    VisibleOnTab?: string;
    ShowForNew?: boolean;
    Options?: { [key: string]: any };
}