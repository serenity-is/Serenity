import type { DataGridOptions } from "../datagrid/datagridoptions";

/**
 * Options for {@link pageHeaderPlacement}.
 */
export interface PageHeaderPlacementOptions {
    /** The header of the page, e.g. `section.content-header`, or a function that returns it when it is first needed. */
    header: HTMLElement | (() => HTMLElement);
    /** The actions of the toolbar buttons that go into the header, see ToolButton.action. Default is `["add"]`. */
    actions?: string[];
}

/**
 * Returns the titleElement and buttonElement options of a grid that place its title, and the toolbar buttons
 * with the given actions, e.g. the add button, in the header of its page. The header gets the `s-page-header`
 * class, the title goes first in it as the heading of the page, and the buttons into a `div.s-page-actions` after
 * it. The other buttons stay in the toolbar of the grid. When there is no header, the title is not shown.
 * @param opt - The header and the actions of the buttons to place in it.
 * @returns The options to pass to the grid.
 */
export function pageHeaderPlacement(opt: PageHeaderPlacementOptions): {
    titleElement: (title: HTMLElement) => void,
    buttonElement: DataGridOptions["buttonElement"]
} {
    const actions = opt.actions ?? ["add"];
    const getHeader = () => {
        const header = typeof opt.header === "function" ? opt.header() : opt.header;
        header?.classList.add("s-page-header");
        return header;
    }

    return {
        titleElement: title => {
            const header = getHeader();
            if (!header)
                return;
            // the text of the title, and not the subtitle under it, see DataGrid.setSubtitle, is the heading
            const heading = title.querySelector<HTMLElement>(":scope > .title-text") ?? title;
            heading.setAttribute("role", "heading");
            heading.setAttribute("aria-level", "1");
            header.prepend(title);
        },
        buttonElement: (button, tb) => {
            if (tb.action == null || !actions.includes(tb.action))
                return;
            const header = getHeader();
            if (!header)
                return;
            let container = header.querySelector<HTMLElement>(":scope > .s-page-actions");
            if (!container) {
                container = document.createElement("div");
                container.className = "s-page-actions";
                header.appendChild(container);
            }
            container.appendChild(button);
        }
    };
}
