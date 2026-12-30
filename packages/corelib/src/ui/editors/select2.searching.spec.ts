import { afterEach, expect, it, vi } from "vitest";
import { Select2 } from "./select2";

afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
});

const create = (options: any) => {
    const input = document.body.appendChild(document.createElement("input"));
    new Select2({ element: input, ...options });
    return (input as any).select2;
};

it("asks for no other page while the first one of a new search loads", () => {
    const queries: any[] = [];
    const select = create({ query: (q: any) => queries.push(q) });
    select.open();
    queries[0].callback({ results: [{ id: "1", text: "One" }], more: true });

    select.search.value = "x";
    select.updateResults();
    expect(queries.length).toBe(2);
    select.loadMoreIfNeeded();
    expect(queries.length).toBe(2);

    queries[1].callback({ results: [{ id: "2", text: "x" }], more: true });
    select.loadMoreIfNeeded();
    expect(queries.length).toBe(3);
    expect(queries[2]).toMatchObject({ term: "x", page: 2 });
    select.destroy();
});

it("shows that a page is loading only while it loads", () => {
    const queries: any[] = [];
    const select = create({ query: (q: any) => queries.push(q) });
    select.open();
    queries[0].callback({ results: [{ id: "1", text: "One" }], more: true });
    const more = () => select.results.querySelector(".select2-more-results") as HTMLElement;

    select.loadMoreIfNeeded();
    expect(queries.length).toBe(2);
    expect(more().classList.contains("select2-active")).toBe(true);
    queries[1].callback({ results: [{ id: "2", text: "Two" }], more: true });
    expect(more().classList.contains("select2-active")).toBe(false);
    expect(select.results.lastElementChild).toBe(more());
    select.destroy();
});

it("keeps what is typed when the names of the values come", () => {
    const select = create({ multiple: true, query: () => { } });
    select.search.value = "typed";
    select.mergeSelection([{ id: "1", text: "One" }]);
    expect(select.search.value).toBe("typed");
    select.destroy();
});

it("keeps what is typed when the names come, and the selection didn't change", () => {
    let answer: (x: any) => void;
    const select = create({ multiple: true, query: () => { }, initSelection: (_: any, callback: any) => answer = callback });
    select.val(["1"]);
    select.search.value = "typed";
    answer([{ id: "1", text: "One" }]);
    expect(select.search.value).toBe("typed");
    expect(select.data().map((x: any) => x.text)).toEqual(["One"]);

    select.search.value = "";
    select.val(["2"]);
    answer([{ id: "2", text: "Two" }]);
    expect(select.data().map((x: any) => x.text)).toEqual(["Two"]);
    select.destroy();
});
