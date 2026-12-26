import { Lookup, scriptDataHooks, setScriptData, type LookupOptions } from "@serenity-is/corelib";
import { inject, Mock, vi } from "vitest";

let dynamicDataMocked = false;
let orgFetchScriptData: any;

export function mockDynamicData() {

    if (dynamicDataMocked)
        return;

    dynamicDataMocked = true;
    orgFetchScriptData = scriptDataHooks.fetchScriptData;
    scriptDataHooks.fetchScriptData = <TData>(name: string) => {
        try {
            // @ts-ignore
            const json = inject("dynamic-data/" + name.split("?")[0] + ".json" as any);
            if (json != null)
                return JSON.parse(json);
        }
        catch (e) {
            console.warn("Failed to load mock dynamic data for: " + name);
        }
    }
}

export function unmockDynamicData() {
    if (!dynamicDataMocked)
        return;

    // the hook is normally undefined
    dynamicDataMocked = false;
    scriptDataHooks.fetchScriptData = orgFetchScriptData;
    orgFetchScriptData = void 0;
}

export function mockRowLookup<TRow = any>(rowType: { lookupKey: string, idProperty: string, nameProperty?: string }, data?: TRow[]) {
    setScriptData("Lookup." + rowType.lookupKey, new Lookup<TRow>({
        idField: rowType.idProperty,
        textField: rowType.nameProperty
    }, data || []));
}

export function mockLookup<TItem = any>(lookupKey: string, data?: TItem[], options: LookupOptions<TItem> = {}) {
    setScriptData("Lookup." + lookupKey, new Lookup(options || {}, data || []));
}

import { resolveServiceUrl } from "@serenity-is/corelib";

export type MockFetchInfo = {
    url: string;
    init: RequestInit | BodyInit;
    data: any;
    status?: number;
    statusText?: string;
    aborted?: boolean;
    responseHeaders: Record<string, string>;
}

export type MockFetchSpy = Mock<(url: string, init: RequestInit) => Promise<any>> & {
    /** The requests made to the mock, in order. */
    requests: MockFetchInfo[];
    /**
     * Waits until a request that the predicate matches is made, e.g. `await fetchSpy.waitForRequest(r => r.url.includes("/List"))`,
     * and returns it. Use `count` to wait for the n-th matching request, e.g. the one after a refresh, counting the ones made before.
     * Waiting for the request itself is needed before `waitForAjaxRequests()`, which returns at once if the request
     * has not started yet, e.g. the first list request of a grid that defers its initialization.
     */
    waitForRequest(predicate: (info: MockFetchInfo) => boolean, options?: { count?: number, timeout?: number }): Promise<MockFetchInfo>;
    /**
     * Waits until a request to a service method is made, e.g. `await fetchSpy.waitForMethod(EmployeeService.Methods.List)`,
     * and returns it. The method is resolved as the keys of the mockFetch map are. See {@link waitForRequest} for `count`.
     */
    waitForMethod(method: string, options?: { count?: number, timeout?: number }): Promise<MockFetchInfo>;
}

var orgFetch: any;
var fetchSpy: MockFetchSpy;
var fetchMap: Record<string, (info: MockFetchInfo) => any> = {};

export function mockFetch(map?: { [urlOrService: string]: ((info: MockFetchInfo) => any) }): MockFetchSpy {
    if (!fetchSpy) {
        orgFetch = (window as any).fetch;
        fetchSpy = (window as any).fetch = vi.fn(async (url: string, init: RequestInit) => {
            var callback = fetchMap[url] ?? fetchMap["*"];
            if (!callback) {
                console.error(`Mock fetch is not configured for URL: (${url})!`);
                throw `Mock fetch is not configured for URL: (${url})!`;
            }

            var requestData = typeof init.body == "string" ? JSON.parse(init.body) : null;

            var info: MockFetchInfo = {
                url: url,
                init: init,
                data: requestData,
                status: 200,
                aborted: false,
                responseHeaders: {
                    "content-type": "application/json"
                }
            }

            if (init && init.signal) {
                init.signal.addEventListener("abort", () => { info.aborted = true });
            }

            fetchSpy.requests.push(info);

            var responseData = callback(info);
            return new JsonResponse(responseData, info);
        }) as any;
        fetchSpy.requests = [];
        const spy = fetchSpy;
        spy.waitForRequest = async (predicate, options) => {
            const count = options?.count ?? 1;
            let found: MockFetchInfo;
            await vi.waitFor(() => {
                const matching = spy.requests.filter(predicate);
                if (matching.length < count)
                    throw new Error(`Expected ${count} request(s) matching ${predicate.toString()}, got ${matching.length}: ` +
                        (spy.requests.map(x => x.url).join(", ") || "no requests"));
                found = matching[count - 1];
            }, { timeout: options?.timeout ?? 5000, interval: 10 });
            return found;
        };
        spy.waitForMethod = (method, options) => {
            const url = resolveServiceUrl(method);
            return spy.waitForRequest(x => x.url === url, options);
        };
    }

    if (map) {
        for (var key of Object.keys(map)) {
            var url = key == "*" ? "*" : resolveServiceUrl(key);
            fetchMap[url] = map[key];
        }
    }

    mockXHR();

    return fetchSpy;
}

export function unmockFetch() {
    // the next test mocks the services it needs itself
    fetchMap = {};
    if (fetchSpy !== null &&
        (window as any).fetch === fetchSpy) {
        fetchSpy = null;
        (window as any).fetch = orgFetch;
    }
    unmockXHR();
}

/** Finds a response header, whose name is not case-sensitive. */
function getResponseHeader(info: MockFetchInfo, name: string): string {
    name = name?.toLowerCase();
    const headers = info?.responseHeaders ?? {};
    // the last one, as a test may add its own next to the default one with another casing
    return headers[Object.keys(headers).reverse().find(x => x.toLowerCase() === name)];
}

class JsonResponse {
    constructor(private response: any, private info: MockFetchInfo) {
    }

    get ok() { return this.info.status >= 200 && this.info.status < 300 }

    get headers() {
        return ({
            get: (x) => {
                return getResponseHeader(this.info, x);
            }
        })
    }

    get status() {
        return this.info.status;
    }

    get statusText() {
        return this.info.statusText ?? "";
    }

    text() {
        return typeof this.response === "string" ? this.response : JSON.stringify(this.response);
    }

    json() {
        return this.response;
    }

    clone() {
        return new JsonResponse(this.response, this.info);
    }
}

var xhrOriginal: any;

class MockXHR {
    declare public _info: MockFetchInfo;
    declare public _responseData: any;

    get status() { return this._info.status ?? 200; }
    get statusText() { return this._info.statusText; }
    get responseText() { return JSON.stringify(this._responseData) }

    getResponseHeader(name: string): string {
        return getResponseHeader(this._info, name);
    }

    open(_method: string, url: string, _async?: boolean): void {
        this._info ??= {} as any;
        this._info.url = url;
    }

    abort() {
        this._info ??= {} as any;
        this._info.aborted = true;
    }

    send(body?: Document | XMLHttpRequestBodyInit): void {
        var url = this._info?.url;
        var callback = fetchMap[url] ?? fetchMap["*"];
        if (!callback) {
            console.error(`URL is not configured on the mock XHR implementation: (${url})!`);
            throw `URL is not configured on the mock XHR implementation: (${url})!`;
        }

        var requestData = typeof body == "string" ? JSON.parse(body) : null;

        this._info = {
            url: url,
            init: body instanceof Document ? null : body,
            data: requestData,
            status: 200,
            aborted: false,
            responseHeaders: {
                "content-type": "application/json"
            }
        }

        fetchSpy.requests.push(this._info);

        this._responseData = callback(this._info);
    }

    setRequestHeader(name: string, value: string): void {
    }
}

function mockXHR() {
    xhrOriginal ??= window.XMLHttpRequest;
    window.XMLHttpRequest = MockXHR as any;
}

function unmockXHR() {
    if (xhrOriginal) {
        window["XMLHttpRequest"] = (xhrOriginal ?? window["XMLHttpRequest"]) as any;
        xhrOriginal = null;
    }
}

export function mockAdmin() {
    setScriptData("RemoteData.UserData", { Username: "admin", IsAdmin: true });
}

export function mockGridSize() {
    if (document.getElementById('mockGridSize'))
        return;
    var style = document.createElement('style')
    style.id = "mockGridSize";
    style.innerHTML = `
    .grid-container { min-height: 10000px !important; height: 10000px !important; min-width: 10000px !important; width: 10000px !important; }
    .slick-header.ui-state-default, .slick-headerrow.ui-state-default, .slick-footerrow.ui-state-default, .slick-group-header.ui-state-default { width: 100%; }
    .slick-header-columns, .slick-headerrow-columns, .slick-footerrow-columns { position: relative; height: 30px; }
    .slick-header-column.ui-state-default, .slick-group-header-column.ui-state-default { position: relative;display: inline-block; height: 16px; line-height: 16px; float: left; }
    .slick-footerrow-column.ui-state-default { border-right: 1px solid silver; float: left; line-height: 20px; }
    .slick-resizable-handle { position: absolute; font-size: 0.1px; display: block; width: 4px; right: 0px; top: 0; height: 100%; }
    .grid-canvas { position: relative; }
    .slick-row.ui-widget-content, .slick-row.ui-state-active { position: absolute; width: 100%; }
    .slick-cell, .slick-headerrow-column, .slick-footerrow-column { position: absolute; }
    .slick-group-toggle { display: inline-block; }
    .slick-selection { z-index: 10; position: absolute; }
    .slick-header { position: relative; }
    .slick-headerrow { position: relative; }
    .slick-grouping-panel { height: 30px; }
    .slick-top-panel-container { position: relative; }
    .slick-top-panel { height: 30px; }
    .slick-viewport { position: relative; outline: 0; width: 10000px !important; height: 10000px !important; }
    .slick-row { height: 20px !important; width: 10000px !important; }
    .slick-cell { width: 30px !important; height: 20px !important; }
    `;

    document.head.appendChild(style);
}
