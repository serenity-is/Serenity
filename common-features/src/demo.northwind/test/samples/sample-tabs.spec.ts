import { beforeEach, describe, expect, it } from "vitest";
import { getSampleTabs, showCurrentTab } from "../../Modules/Samples/sample-tabs";

const template = (links: string) => '<template id="SampleTabs" data-title="Filters"><nav class="s-sample-tabs">' +
    `<ul class="nav nav-tabs">${links}</ul></nav></template>`;

const link = (title: string) => `<li class="nav-item"><a class="nav-link" href="/${title}">${title}</a></li>`;

beforeEach(() => {
    document.body.replaceChildren();
});

describe("getSampleTabs", () => {
    it("gets the title of the page and a copy of its tabs", () => {
        document.body.innerHTML = template(link("Criteria") + link("Excel"));
        const page = getSampleTabs();
        expect(page.title).toBe("Filters");
        expect(Array.from(page.tabs.querySelectorAll("a")).map(x => x.textContent)).toEqual(["Criteria", "Excel"]);
        expect(getSampleTabs().tabs).not.toBe(page.tabs);
    });

    it("has none for a sample that is not in a tab, or that is the only one", () => {
        expect(getSampleTabs()).toBeNull();
        document.body.innerHTML = template(link("Criteria"));
        expect(getSampleTabs()).toBeNull();
    });
});

describe("showCurrentTab", () => {
    const scrollOf = (left: number, right: number) => {
        document.body.innerHTML = `<nav><ul class="nav-tabs">${link("One")}<li><a class="nav-link active">Two</a></li></ul></nav>`;
        const list = document.querySelector<HTMLElement>(".nav-tabs");
        list.getBoundingClientRect = () => ({ left: 0, right: 300 }) as DOMRect;
        document.querySelector(".active").getBoundingClientRect = () => ({ left, right }) as DOMRect;
        showCurrentTab(document.querySelector("nav"));
        return list.scrollLeft;
    };

    it("scrolls to the current tab, to the middle, when it is out of the view", () => {
        expect(scrollOf(400, 500)).toBe(300);
    });

    it("stays when the current tab is seen", () => {
        expect(scrollOf(150, 300)).toBe(0);
    });
});
