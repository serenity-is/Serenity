import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { blockUI, blockUndo } from "./blockui";
import { ErrorHandling } from "./errorhandling";
import { getActiveRequests, serviceCall } from "./services";

const overlay = () => document.querySelector(".blockOverlay");

describe("serviceCall when the server can't be reached", () => {
    let showServiceError: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        showServiceError = vi.spyOn(ErrorHandling, "showServiceError").mockImplementation(() => { });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
        expect(getActiveRequests()).toBe(0);
        expect(overlay()).toBeNull();
    });

    const failing = () => vi.stubGlobal("fetch", async () => { throw new TypeError("Failed to fetch"); });

    it("shows a message and calls onError", async () => {
        failing();
        const onError = vi.fn();
        await expect(serviceCall({ url: "/save", onError })).rejects.toMatchObject({ kind: "network-error", origin: "serviceCall" });
        expect(onError).toHaveBeenCalledExactlyOnceWith(null, { status: 0, statusText: "" });
        expect(showServiceError).toHaveBeenCalledOnce();
    });

    it("shows none when onError handles it, or the error mode is none", async () => {
        failing();
        await expect(serviceCall({ url: "/save", onError: () => true })).rejects.toThrow("Failed to fetch");
        await expect(serviceCall({ url: "/save", errorMode: "none" })).rejects.toThrow("Failed to fetch");
        expect(showServiceError).not.toHaveBeenCalled();
    });

    it("shows none when the user leaves the page", async () => {
        vi.stubGlobal("fetch", async () => {
            window.dispatchEvent(new Event("beforeunload"));
            throw new TypeError("Failed to fetch");
        });
        await expect(serviceCall({ url: "/save" })).rejects.toThrow("Failed to fetch");
        expect(showServiceError).not.toHaveBeenCalled();
    });

    it("shows a message when the response can't be read", async () => {
        vi.stubGlobal("fetch", async () => new Response("<html>Sign in</html>", { status: 200, statusText: "OK" }));
        await expect(serviceCall({ url: "/save" })).rejects.toMatchObject({ kind: "invalid-response" });
        expect(showServiceError).toHaveBeenCalledExactlyOnceWith(undefined, { status: 200, statusText: "OK" }, undefined);
    });

    it("shows a message for a synchronous call", async () => {
        const send = vi.fn(() => { throw new Error("NetworkError"); });
        vi.stubGlobal("XMLHttpRequest", class { open() { } setRequestHeader() { } send = send; });
        const onCleanup = vi.fn();
        await expect(serviceCall({ url: "/save", async: false, onCleanup })).rejects.toThrow("NetworkError");
        expect(showServiceError).toHaveBeenCalledOnce();
        expect(onCleanup).toHaveBeenCalledOnce();
    });
});

describe("the message for a response that can't be read", () => {
    it("is not an HTTP error", () => {
        const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => { });
        ErrorHandling.showServiceError(null, { status: 200, statusText: "OK" });
        expect(alertSpy).toHaveBeenCalledOnce();
        expect(alertSpy.mock.calls[0][0]).not.toContain("200");
        alertSpy.mockRestore();
    });
});

describe("serviceCall options", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        document.cookie = "CSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT";
    });

    it("doesn't change the headers of the caller", async () => {
        document.cookie = "CSRF-TOKEN=token";
        const fetchSpy = vi.fn(async (_: string, __: RequestInit) => new Response("{}", { status: 200 }));
        vi.stubGlobal("fetch", fetchSpy);
        const headers = { "X-Own": "1" };
        await serviceCall({ url: "/own", headers });
        await serviceCall({ url: "https://other.example/service", headers });
        const sent = fetchSpy.mock.calls.map(x => x[1].headers as Record<string, string>);
        expect(sent[0]["X-CSRF-TOKEN"]).toBe("token");
        expect(sent[1]["X-CSRF-TOKEN"]).toBeUndefined();
        expect(sent[1]["X-Own"]).toBe("1");
        expect(headers).toEqual({ "X-Own": "1" });
    });

    it("keeps the page blocked for the other calls after a synchronous one", async () => {
        vi.stubGlobal("XMLHttpRequest", class { status = 200; responseText = "{}"; open() { } setRequestHeader() { } send() { } });
        blockUI();
        try {
            await serviceCall({ url: "/list", async: false });
            expect(overlay()).not.toBeNull();
        }
        finally {
            blockUndo();
        }
        expect(overlay()).toBeNull();
    });
});
