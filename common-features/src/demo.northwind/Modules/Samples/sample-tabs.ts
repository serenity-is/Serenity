import "./sample-tabs.css";

/**
 * Gets the tabs of the page that the current sample is in, which the layout of the page renders in a template, see
 * SampleTabs.cs, and the title of the page with the tabs, which is the heading of all of them. The tabs are links to the
 * other samples.
 * @returns null if the sample is not in a tab, or is the only one, e.g. as the others are in a package that the application
 * does not have.
 */
export function getSampleTabs(): { title: string, tabs: HTMLElement } | null {
    const template = document.querySelector<HTMLTemplateElement>("template#SampleTabs");
    const tabs = template?.content.querySelector<HTMLElement>(".s-sample-tabs");
    if (!tabs || tabs.querySelectorAll(".nav-link").length < 2)
        return null;

    const copy = tabs.cloneNode(true) as HTMLElement;
    // once the page shows them
    requestAnimationFrame(() => showCurrentTab(copy));
    return { title: template.dataset.title, tabs: copy };
}

/** Scrolls the tabs to the current one, which may be out of the view on a narrow screen. */
export function showCurrentTab(tabs: HTMLElement): void {
    const list = tabs.querySelector<HTMLElement>(".nav-tabs");
    const current = list?.querySelector<HTMLElement>(".nav-link.active");
    if (!current)
        return;

    const box = list.getBoundingClientRect();
    const tab = current.getBoundingClientRect();
    if (tab.left < box.left || tab.right > box.right)
        list.scrollLeft += (tab.left + tab.right - box.left - box.right) / 2;
}
