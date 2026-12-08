import type { ToolButton } from "../widgets/toolbar";

/**
 * Options of a {@link DataGrid} that place its title and toolbar buttons outside the grid, e.g. in the header of
 * its page. Without them the grid renders its title and all of its buttons inside its own element.
 */
export interface DataGridOptions {
    /**
     * Where the title of the grid goes: an element or a selector it is appended to, or a callback that receives
     * the title element (`div.grid-title`) to place it. A title the callback leaves detached is not shown, while
     * getTitle and setTitle still work. The grid removes a title placed outside it when it is destroyed.
     */
    titleElement?: HTMLElement | string | ((title: HTMLElement) => void);
    /**
     * Called with each toolbar button of the grid, before it is added to the toolbar, so it can be placed somewhere
     * else, e.g. the add button in the header of the page. A button the callback leaves detached goes into the
     * toolbar. See ToolbarOptions.buttonElement.
     */
    buttonElement?: (button: HTMLElement, tb: ToolButton) => void;
    /**
     * Whether the grid hides its toolbar buttons that are redundant, e.g. the refresh button when its pager has one,
     * see DataGrid.isToolButtonRedundant. The default is `DataGrid.defaultOptions.hideRedundantButtons`.
     */
    hideRedundantButtons?: boolean;
}
