import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Widget } from "../ui/widgets/widget";
import { gridPageInit, pageInitDefaults, panelPageInit } from "./layout";

class PropsWidget extends Widget<any> {
    get props() { return this.options; }
}

let content: HTMLElement;

beforeEach(() => {
    content = document.createElement("section");
    content.className = "content";
    content.innerHTML = '<div id="GridDiv"></div><div id="PanelDiv"></div>';
    document.body.appendChild(content);
    pageInitDefaults.pageHeader = true;
});

afterEach(() => {
    content.remove();
    pageInitDefaults.pageHeader = null;
    pageInitDefaults.pageHeaderActions = null;
});

describe("pageInitDefaults.pageHeader", () => {
    it("gridPageInit passes the options that place the title and add button in the page header", () => {
        const widget = gridPageInit(PropsWidget, {});
        const props = widget.props;
        expect(typeof props.titleElement).toBe("function");
        expect(typeof props.buttonElement).toBe("function");

        const title = document.createElement("div");
        props.titleElement(title);
        const header = content.firstElementChild;
        expect(header.tagName).toBe("SECTION");
        expect(header.classList.contains("content-header")).toBe(true);
        expect(header.firstElementChild).toBe(title);

        const add = document.createElement("div");
        props.buttonElement(add, { action: "add" });
        expect(add.parentElement.parentElement).toBe(header);
    });

    it("panelPageInit passes them too", () => {
        const widget = panelPageInit(PropsWidget, {});
        expect(typeof widget.props.titleElement).toBe("function");
    });

    it("uses the content header the layout already has", () => {
        const header = document.createElement("section");
        header.className = "content-header";
        content.prepend(header);
        const widget = gridPageInit(PropsWidget, {});
        const title = document.createElement("div");
        widget.props.titleElement(title);
        expect(title.parentElement).toBe(header);
        expect(content.querySelectorAll(".content-header").length).toBe(1);
    });

    it("uses the actions of pageHeaderActions", () => {
        pageInitDefaults.pageHeaderActions = ["export"];
        const widget = gridPageInit(PropsWidget, {});
        const add = document.createElement("div");
        const exp = document.createElement("div");
        widget.props.buttonElement(add, { action: "add" });
        widget.props.buttonElement(exp, { action: "export" });
        expect(add.parentNode).toBeNull();
        expect(exp.parentNode).not.toBeNull();
    });

    it("is skipped when it is off", () => {
        pageInitDefaults.pageHeader = null;
        const widget = gridPageInit(PropsWidget, {});
        expect(widget.props.titleElement).toBeUndefined();
    });

    it("is skipped when the header of the page already has an h1", () => {
        const header = document.createElement("section");
        header.className = "content-header";
        header.innerHTML = "<h1>Page</h1>";
        content.prepend(header);
        const widget = gridPageInit(PropsWidget, {});
        expect(widget.props.titleElement).toBeUndefined();
    });

    it("is skipped when the props set titleElement or buttonElement", () => {
        expect(gridPageInit(PropsWidget, { titleElement: null }).props.buttonElement).toBeUndefined();
        expect(panelPageInit(PropsWidget, { buttonElement: null }).props.titleElement).toBeUndefined();
    });

    it("is skipped when the element is not in a section.content", () => {
        const div = document.createElement("div");
        document.body.appendChild(div);
        try {
            const widget = gridPageInit(PropsWidget, { element: div });
            expect(widget.props.titleElement).toBeUndefined();
        }
        finally {
            div.remove();
        }
    });

    it("uses the element of the props to find the section.content", () => {
        const other = document.createElement("section");
        other.className = "content";
        const div = document.createElement("div");
        other.appendChild(div);
        document.body.appendChild(other);
        try {
            const widget = gridPageInit(PropsWidget, { element: div });
            widget.props.titleElement(document.createElement("div"));
            expect(other.querySelector(":scope > .content-header")).not.toBeNull();
            expect(content.querySelector(":scope > .content-header")).toBeNull();
        }
        finally {
            other.remove();
        }
    });
});
