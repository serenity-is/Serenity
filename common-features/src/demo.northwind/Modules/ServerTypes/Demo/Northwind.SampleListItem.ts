import { SampleTabItem } from "./Northwind.SampleTabItem";

export interface SampleListItem {
    Title?: string;
    Topic?: string;
    Description?: string;
    Url?: string;
    Since?: string;
    IsNew?: boolean;
    Edition?: string;
    Tabs?: SampleTabItem[];
}