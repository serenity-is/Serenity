import { resolveUrl, stringFormat } from "@serenity-is/corelib";
import { SamplesPageTexts, type SampleListItem, type SamplesPageOptions, type SampleTabItem } from "../ServerTypes/Demo";
import "./sample-tabs.css";
import "./SamplesPage.css";

export default (opt: SamplesPageOptions) => {
    document.getElementById("PanelDiv").append(<SamplesView samples={opt?.Samples ?? []} /> as HTMLElement);
};

interface SampleTopic {
    title: string;
    samples: SampleListItem[];
}

export function SamplesView(props: { samples: SampleListItem[] }) {
    let onlyNew = false;
    const cards: { sample: SampleListItem, text: string, card: HTMLElement }[] = [];

    const search = <input type="search" class="form-control" placeholder={SamplesPageTexts.SearchPlaceholder}
        aria-label={SamplesPageTexts.SearchPlaceholder} onInput={() => filter()} /> as HTMLInputElement;

    const FilterButton = ({ value, text, count }: { value: boolean, text: string, count: number }) =>
        <button type="button" class="btn btn-outline-secondary" data-new={String(value)}
            onClick={() => { onlyNew = value; filter(); }}>
            {text} <span class="samples-count">{count}</span>
        </button> as HTMLElement;

    const filterButtons = [
        <FilterButton value={false} text={SamplesPageTexts.All} count={props.samples.length} />,
        <FilterButton value={true} text={SamplesPageTexts.New} count={props.samples.filter(x => x.IsNew).length} />
    ] as HTMLElement[];

    const sections = groupByTopic(props.samples).map(topic =>
        <section class="samples-topic">
            <h2>{topic.title}</h2>
            <div class="samples-cards">
                {topic.samples.map(sample => {
                    const card = <SampleCard sample={sample} /> as HTMLElement;
                    cards.push({ sample, card, text: searchText(sample) });
                    return card;
                })}
            </div>
        </section> as HTMLElement);

    const noMatch = <p class="samples-no-match" role="status" hidden>{SamplesPageTexts.NoMatch}</p> as HTMLElement;

    function filter() {
        const words = normalize(search.value).split(" ").filter(Boolean);
        for (const { sample, text, card } of cards)
            card.hidden = (onlyNew && !sample.IsNew) || !words.every(word => text.includes(word));
        for (const section of sections)
            section.hidden = !section.querySelector(".sample-card:not([hidden])");
        noMatch.hidden = cards.some(x => !x.card.hidden);
        for (const button of filterButtons) {
            const active = button.dataset.new === String(onlyNew);
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        }
    }

    filter();

    return <div class="samples-page">
        <section class="content-header samples-header">
            <h1>{SamplesPageTexts.PageTitle}</h1>
            <div class="samples-tools">
                {search}
                <div class="btn-group">{filterButtons}</div>
            </div>
        </section>
        {sections}
        {noMatch}
    </div>;
}

function SampleCard({ sample }: { sample: SampleListItem }) {
    const description = sample.Description && <span class="sample-card-description">{sample.Description}</span>;
    const edition = sample.Edition && <span class="sample-badge">{sample.Edition}</span>;

    // the samples in the tabs of the page have links of their own, and the badge is on the ones that are new
    if (sample.Tabs?.length > 1)
        return <div class="sample-card">
            <span class="sample-card-title">
                <span>{sample.Title}</span>
                {edition}
            </span>
            {description}
            <ul class="sample-card-tabs">
                {sample.Tabs.map(tab => <li>
                    <a href={resolveUrl(tab.Url)} title={tab.Description}>{tab.Title}</a>
                    {tab.IsNew && <NewBadge sample={tab} />}
                    {tab.Edition && <span class="sample-badge">{tab.Edition}</span>}
                </li>)}
            </ul>
        </div>;

    return <a class="sample-card" href={resolveUrl(sample.Url)}>
        <span class="sample-card-title">
            <span>{sample.Title}</span>
            {sample.IsNew && <NewBadge sample={sample.Tabs?.[0] ?? sample} />}
            {edition}
        </span>
        {description}
    </a>;
}

function NewBadge({ sample }: { sample: SampleListItem | SampleTabItem }) {
    return <span class="sample-badge sample-badge-new"
        title={stringFormat(SamplesPageTexts.AddedIn, sample.Since)}>{SamplesPageTexts.New}</span>;
}

function groupByTopic(samples: SampleListItem[]): SampleTopic[] {
    const topics: SampleTopic[] = [];
    for (const sample of samples) {
        const title = sample.Topic ?? "";
        let topic = topics.find(x => x.title === title);
        if (!topic)
            topics.push(topic = { title, samples: [] });
        topic.samples.push(sample);
    }
    return topics;
}

function searchText(sample: SampleListItem) {
    return normalize([sample.Title, sample.Topic, sample.Description,
        ...(sample.Tabs ?? []).flatMap(x => [x.Title, x.Description])].filter(Boolean).join(" "));
}

function normalize(text: string) {
    return (text ?? "").toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
}
