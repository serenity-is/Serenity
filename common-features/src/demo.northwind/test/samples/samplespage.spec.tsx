import { beforeEach, describe, expect, it } from "vitest";
import pageInit, { SamplesView } from "../../Modules/Samples/SamplesPage";
import { SamplesPageTexts, type SampleListItem } from "../../Modules/ServerTypes/Demo";

const samples: SampleListItem[] = [
    { Title: "Order Wizard", Topic: "Forms", Description: "Take an order in steps", Url: "~/A/OrderWizard", Edition: "StartSharp" },
    { Title: "Select Items", Topic: "Editors", Description: "Set the choices", Url: "~/A/SelectItems" },
    { Title: "Éditeur HTML", Topic: "Editors", Description: "Formatted text", Url: "~/A/Html", IsNew: true, Since: "10.17" }
];

let view: HTMLElement;

beforeEach(() => {
    document.body.replaceChildren(view = <SamplesView samples={samples} /> as HTMLElement);
});

const titles = () => Array.from(view.querySelectorAll<HTMLElement>(".sample-card:not([hidden]) .sample-card-title > span:first-child"))
    .map(x => x.textContent);

function search(text: string) {
    const input = view.querySelector<HTMLInputElement>("input[type=search]");
    input.value = text;
    input.dispatchEvent(new Event("input"));
}

const filterButton = (isNew: boolean) => view.querySelector<HTMLButtonElement>(`button[data-new=${isNew}]`);

describe("SamplesView", () => {
    it("lists the samples under their topics", () => {
        const topics = Array.from(view.querySelectorAll(".samples-topic"));
        expect(topics.map(x => x.querySelector("h2").textContent)).toEqual(["Forms", "Editors"]);
        expect(topics.map(x => x.querySelectorAll(".sample-card").length)).toEqual([1, 2]);
        expect(view.querySelector(".sample-card").getAttribute("href")).toMatch(/\/A\/OrderWizard$/);
    });

    it("shows the edition and whether a sample is new", () => {
        const badges = Array.from(view.querySelectorAll(".sample-card")).map(x =>
            Array.from(x.querySelectorAll(".sample-badge")).map(y => y.textContent));
        expect(badges).toEqual([["StartSharp"], [], [SamplesPageTexts.New]]);
    });

    it("finds the samples that have all words, in any of their texts, without accents", () => {
        search("  ORDER steps ");
        expect(titles()).toEqual(["Order Wizard"]);

        search("editeur");
        expect(titles()).toEqual(["Éditeur HTML"]);

        search("editors");
        expect(titles()).toEqual(["Select Items", "Éditeur HTML"]);
    });

    it("hides the topics without a match, and tells when there is none", () => {
        const noMatch = view.querySelector<HTMLElement>(".samples-no-match");
        search("wizard");
        expect(Array.from(view.querySelectorAll<HTMLElement>(".samples-topic")).map(x => x.hidden)).toEqual([false, true]);
        expect(noMatch.hidden).toBe(true);

        search("nothing like this");
        expect(titles()).toEqual([]);
        expect(noMatch.hidden).toBe(false);
    });

    it("can show only the new ones, along with the search", () => {
        expect(filterButton(false).getAttribute("aria-pressed")).toBe("true");
        filterButton(true).click();
        expect(titles()).toEqual(["Éditeur HTML"]);
        expect(filterButton(true).getAttribute("aria-pressed")).toBe("true");
        expect(filterButton(false).getAttribute("aria-pressed")).toBe("false");

        search("select");
        expect(titles()).toEqual([]);

        filterButton(false).click();
        expect(titles()).toEqual(["Select Items"]);
    });
});

describe("a page with tabs", () => {
    const tabs: SampleListItem = {
        Title: "Columns", Topic: "Grids", Description: "All about columns", Url: "~/Samples/Columns", IsNew: true, Tabs: [
            { Title: "Groups", Description: "Common headers", Url: "~/Samples/Columns/Groups", IsNew: true, Since: "10.18", Edition: "StartSharp" },
            { Title: "Headers", Description: "Wrapped titles", Url: "~/Samples/Columns/Headers" }]
    };

    it("has a card with the links of its samples, and their badges", () => {
        view = <SamplesView samples={[tabs]} /> as HTMLElement;
        const card = view.querySelector(".sample-card");
        expect(card.tagName).toBe("DIV");
        expect(Array.from(card.querySelectorAll("a")).map(x => [x.textContent, x.getAttribute("href").replace(/^.*\/Samples/, "")]))
            .toEqual([["Groups", "/Columns/Groups"], ["Headers", "/Columns/Headers"]]);
        expect(card.querySelector(".sample-card-title .sample-badge")).toBeNull();
        expect(Array.from(card.querySelectorAll("li")).map(x => Array.from(x.querySelectorAll(".sample-badge")).map(y => y.textContent)))
            .toEqual([[SamplesPageTexts.New, "StartSharp"], []]);
    });

    it("is found by the texts of its samples, and is a new one if one of them is", () => {
        view = <SamplesView samples={[...samples, tabs]} /> as HTMLElement;
        search("wrapped");
        expect(titles()).toEqual(["Columns"]);
        search("");
        filterButton(true).click();
        expect(titles()).toEqual(["Éditeur HTML", "Columns"]);
    });

    it("has the card of a sample when it has a single one", () => {
        view = <SamplesView samples={[{ ...tabs, Tabs: [tabs.Tabs[0]] }]} /> as HTMLElement;
        const card = view.querySelector(".sample-card");
        expect(card.tagName).toBe("A");
        expect(card.querySelector<HTMLElement>(".sample-badge-new").title).toContain("10.18");
    });
});

describe("the page", () => {
    it("shows the samples in its panel, and can be empty", () => {
        document.body.innerHTML = '<div id="PanelDiv"></div>';
        pageInit({ Samples: samples });
        expect(document.querySelectorAll("#PanelDiv .sample-card").length).toBe(3);

        document.body.innerHTML = '<div id="PanelDiv"></div>';
        pageInit({});
        expect(document.querySelectorAll(".sample-card").length).toBe(0);
        expect(document.querySelector<HTMLElement>(".samples-no-match").hidden).toBe(false);
    });
});
