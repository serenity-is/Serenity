import { scriptDataHooks, serviceCall } from "@serenity-is/corelib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockDynamicData, mockFetch, unmockDynamicData, unmockFetch } from "../mocks";

describe("mockDynamicData", () => {
    afterEach(() => {
        unmockDynamicData();
        scriptDataHooks.fetchScriptData = void 0;
        mockDynamicData();
    });

    it("is undone by unmockDynamicData, and can be installed again", () => {
        // the setup of the tests installed it
        expect(scriptDataHooks.fetchScriptData).toBeTypeOf("function");

        unmockDynamicData();
        expect(scriptDataHooks.fetchScriptData).toBeUndefined();

        mockDynamicData();
        expect(scriptDataHooks.fetchScriptData).toBeTypeOf("function");
    });

    it("gives the previous hook back", () => {
        unmockDynamicData();
        const own = (() => void 0) as any;
        scriptDataHooks.fetchScriptData = own;

        mockDynamicData();
        mockDynamicData();
        expect(scriptDataHooks.fetchScriptData).not.toBe(own);

        unmockDynamicData();
        unmockDynamicData();
        expect(scriptDataHooks.fetchScriptData).toBe(own);
    });
});

describe("mockFetch", () => {
    afterEach(() => {
        unmockFetch();
        vi.restoreAllMocks();
    });

    it("forgets the services of the previous test", async () => {
        mockFetch({ "Some/List": () => ({ Entities: [] }) });
        expect(await serviceCall({ service: "Some/List" })).toEqual({ Entities: [] });
        unmockFetch();

        const error = vi.spyOn(console, "error").mockImplementation(() => { });
        mockFetch({ "Other/List": () => ({}) });
        await expect(window.fetch("/Services/Some/List", {})).rejects.toContain("not configured");
        expect(error).toHaveBeenCalledOnce();
    });

    it("prefers a response header of the test to the default one", async () => {
        mockFetch({ "*": info => { info.responseHeaders["Content-Type"] = "text/html"; return {}; } });
        expect((await window.fetch("/some", {})).headers.get("content-type")).toBe("text/html");
    });

    it("finds the response headers in any case", async () => {
        mockFetch({ "*": info => { info.responseHeaders["X-Some"] = "a"; return {}; } });

        const response = await window.fetch("/some", {});
        expect(response.headers.get("Content-Type")).toBe("application/json");
        expect(response.headers.get("x-some")).toBe("a");

        const xhr = new XMLHttpRequest();
        xhr.open("GET", "/some", false);
        xhr.send();
        expect(xhr.getResponseHeader("Content-Type")).toBe("application/json");
        expect(xhr.getResponseHeader("x-some")).toBe("a");
        expect(xhr.getResponseHeader("other")).toBeUndefined();
    });
});
