import { blockUI, blockUndo } from "./blockui";
import { Config } from "./config";
import { getjQuery } from "./environment";
import { ErrorHandling } from "./errorhandling";
import { RequestErrorInfo, ServiceError, ServiceOptions, ServiceResponse } from "./servicetypes";

/**
 * Tries to fix the error of a service call, e.g. by asking the user to confirm the password for an action that needs it,
 * see {@link addServiceErrorRecovery}.
 * @param error - The error of the service.
 * @param options - The options of the call.
 * @returns Undefined for an error it does not handle, else a promise that resolves to true when the call should be made
 * again, or false when the user gave up, e.g. closed a dialog, in which case the error is not shown.
 */
export type ServiceErrorRecovery = (error: ServiceError, options: ServiceOptions<any>) => PromiseLike<boolean> | undefined;

const errorRecoveries: ServiceErrorRecovery[] = [];
const recoveredKey = Symbol("serviceErrorRecovered");

/**
 * Adds a function that tries to fix the errors of the service calls that are made with `fetch` (the default), e.g. one
 * that asks the user to confirm the password when a service says that the action needs it, so the call is made again
 * after it, once. The first function that handles an error decides.
 * @param recovery - The function, see {@link ServiceErrorRecovery}.
 * @returns A function that removes it.
 */
export function addServiceErrorRecovery(recovery: ServiceErrorRecovery): () => void {
    errorRecoveries.push(recovery);
    return () => {
        const index = errorRecoveries.indexOf(recovery);
        index >= 0 && errorRecoveries.splice(index, 1);
    };
}

function tryRecover(error: ServiceError, options: ServiceOptions<any>): PromiseLike<boolean> | undefined {
    if (!error || (options as any)?.[recoveredKey])
        return undefined;
    for (const recovery of errorRecoveries) {
        const result = recovery(error, options);
        if (result)
            return result;
    }
    return undefined;
}

/**
 * Resolves a `~/`-prefixed application-relative URL against {@link Config.applicationPath}.
 * Non-tilde URLs are returned unchanged.
 * @param url - URL to resolve; may be `null`/`undefined` or already absolute.
 * @returns The resolved absolute / root-relative URL.
 */
export function resolveUrl(url: string) {
    if (url != null && url.charAt(0) == '~' && url.charAt(1) == '/')
        return Config.applicationPath + url.substring(2);
    return url;
}

/**
 * Overrides for the location and the history that {@link getWindowLocation} and {@link getWindowHistory} return,
 * e.g. for tests, which replace them so that navigation is recorded instead of done, and the history goes back at
 * once. Unlike a spy on those functions, a hook also reaches the calls inside corelib itself, e.g. of the router.
 * A hook that returns `undefined` falls back to the window's own object.
 */
export const windowHooks = {
    /** Returns the location to use instead of the window's, or `undefined`. */
    location: void 0 as (opt?: { top?: boolean }) => Location,
    /** Returns the history to use instead of the window's, or `undefined`. */
    history: void 0 as (opt?: { top?: boolean }) => History
}

/**
 * Returns the window location object.
 * Applications should read or assign the location through this function instead of
 * referencing `window.location` directly, so tests can replace it with a stub, as
 * jsdom does not implement navigation.
 * @param opt - pass `{ top: true }` to get the top window's location, e.g. to
 * break out of an iframe.
 * @returns The requested {@link Location}.
 */
export function getWindowLocation(opt?: { top?: boolean }) {
    return windowHooks.location?.(opt) ?? (opt?.top ? window.top.location : window.location);
}

/**
 * Returns the window history object.
 * Applications should use the history through this function instead of referencing
 * `window.history` directly, so tests can replace it, e.g. to make `back()` take
 * effect at once, as jsdom runs it asynchronously.
 * @param opt - pass `{ top: true }` to get the top window's history.
 * @returns The requested {@link History}.
 */
export function getWindowHistory(opt?: { top?: boolean }): History {
    return windowHooks.history?.(opt) ?? (opt?.top ? window.top.history : window.history);
}

/**
 * Opens an address in a new window or tab.
 *
 * Applications should open addresses through this function instead of calling
 * `window.open` directly, so tests can replace it: jsdom does not implement it,
 * and it cannot always be spied on.
 * @param url - The address.
 * @param target - Where to open it, `_blank` for a new tab.
 * @param features - The features of the new window, e.g. `noopener`.
 * @returns The new window, or null when the browser blocked it.
 */
export function windowOpen(url?: string | URL, target?: string, features?: string) {
    return window.open(url, target, features);
}

/**
 * Resolves a Serenity service endpoint to a full URL.
 * Bare service keys like `"Administration/User/List"` are prefixed with `~/Services/`;
 * already rooted (`~/`, `/`) or absolute (`://`) URLs are resolved via {@link resolveUrl} unchanged.
 * @param url - Service key or URL.
 * @returns The resolved service URL.
 */
export function resolveServiceUrl(url: string) {
    if (url && url.length && url.charAt(0) != '~' && url.charAt(0) != '/' && url.indexOf('://') < 0)
        return resolveUrl("~/Services/") + url;

    return resolveUrl(url);
}

/**
 * Reads a cookie value by name.
 * Prefers jQuery's `$.cookie` when available, otherwise parses `document.cookie`.
 * @param name - Cookie name to look up.
 * @returns The cookie value, or `undefined` / empty string when not found.
 */
export function getCookie(name: string) {
    let $ = getjQuery();
    if (typeof $?.cookie === "function")
        return $.cookie(name);

    name += '=';
    for (let ca = document.cookie.split(/;\s*/), i = ca.length - 1; i >= 0; i--)
        if (!ca[i].indexOf(name))
            return ca[i].replace(name, '');
}

/**
 * Checks whether a URL is same-origin with the current page.
 * Used to decide whether to attach the `X-CSRF-TOKEN` header.
 * @param url - URL to test (absolute or relative; relative URLs are resolved against `window.location.origin`).
 * @returns `true` if the URL shares hostname, port and protocol with `window.location`.
 */
export function isSameOrigin(url: string) {
    const loc = getWindowLocation();
    try {
        const u = new URL(url, loc.origin);
        return u.hostname == loc.hostname &&
            u.port == loc.port &&
            u.protocol == loc.protocol;
    } catch {
        return false;
    }
}

/**
 * Normalizes and enriches a {@link ServiceOptions} object with defaults and derived values.
 * Applies default `method` (`POST`), `allowRedirect`/`async`/`blockUI` flags, resolves `service`/`url`,
 * and injects `Accept`, `Content-Type` and same-origin `X-CSRF-TOKEN` headers.
 * @typeParam TResponse - Expected service response type.
 * @param options - Raw service options supplied by the caller.
 * @returns The normalized options object with `url` resolved and `headers` populated.
 */
export function getServiceOptions<TResponse extends ServiceResponse>(options: ServiceOptions<TResponse>) {

    options = Object.assign(<ServiceOptions<TResponse>>{
        allowRedirect: true,
        async: true,
        blockUI: true,
        method: 'POST',
    }, options);

    const url = options.url = options.service ? resolveServiceUrl(options.service) : resolveUrl(options.url);
    delete options.service;
    // a copy, so that the token below doesn't get into an object that the caller also uses for other sites
    options.headers = { ...options.headers };
    options.headers["Accept"] ??= "application/json";
    options.headers["Content-Type"] ??= "application/json";
    if (isSameOrigin(url)) {
        const token = getCookie('CSRF-TOKEN');
        if (token)
            options.headers["X-CSRF-TOKEN"] = token;
    }
    return options;
}

let activeRequests: number = 0;

/**
 * Signals that an AJAX / service request has started.
 * Increments the internal active-request counter and triggers `ajaxStart` on jQuery (if present) or dispatches an `ajaxStart` DOM event. Used internally by `serviceFetch` / `serviceCall` and script-data loaders.
 */
export function requestStarting() {
    activeRequests++;
    let $ = getjQuery();
    if ($ && typeof $.active === "number") {
        ($.active++ === 0) && $.event?.trigger?.("ajaxStart");
    }
    else if (activeRequests === 1) {
        typeof document !== "undefined" && document.dispatchEvent(new Event("ajaxStart"));
    }
}

/**
 * Signals that an AJAX / service request has finished.
 * Decrements the active-request counter and triggers `ajaxStop` when the count reaches zero.
 */
export function requestFinished() {
    activeRequests--;
    let $ = getjQuery();
    if ($ && typeof $.active === "number") {
        !(--$.active) && $.event?.trigger?.("ajaxStop");
    }
    else if (!activeRequests) {
        typeof document !== "undefined" && document.dispatchEvent(new Event("ajaxStop"));
    }
}

/**
 * Returns the number of currently active service / AJAX requests.
 * @returns Active request count (0 when idle).
 */
export function getActiveRequests() {
    return activeRequests;
}

function serviceFetch<TResponse extends ServiceResponse>(options: ServiceOptions<TResponse>): Promise<TResponse> {

    if (typeof fetch !== "function")
        return Promise.reject(reason("The fetch method is not available!", "fetch-missing"));

    const input = options;
    return (async function () {

        options = getServiceOptions(options);
        const url = options.url;
        let recovery: PromiseLike<boolean> | undefined;
        let failed: { response: TResponse, fetchResponse: Response };

        // some browsers cancel the requests when the user leaves the page, which is not an error to show. If the user stayed
        // after all, the ones that fail later are.
        let leavingTime: number;
        const leaving = () => { leavingTime = Date.now(); };
        const isLeaving = () => leavingTime != null && Date.now() - leavingTime < 5000;
        const leavingEvents = typeof window !== "undefined" && window.addEventListener ? ["beforeunload", "pagehide"] : [];

        requestStarting();
        leavingEvents.forEach(x => window.addEventListener(x, leaving));
        try {
            options.blockUI && blockUI();

            try {
                let {
                    allowRedirect: _1,
                    async: _2,
                    blockUI: _3,
                    request: _4,
                    service: _5,
                    url: _6,
                    onCleanup: _7,
                    onError: _8,
                    onSuccess: _9,
                    ...fetchInit
                } = options;

                fetchInit.body = JSON.stringify(options.request);

                let fetchResponse: Response;
                try {
                    fetchResponse = await fetch(url, fetchInit);
                }
                catch (ex) {
                    if (ex.name === "AbortError")
                        return Promise.reject(aborted(url, ex));

                    !isLeaving() && handleError(null, { status: 0, statusText: "" }, options);
                    return Promise.reject(reason(`Service fetch to '${url}' failed: ${ex?.message ?? ex}`, "network-error", { cause: ex, url }));
                }

                if (!fetchResponse.ok) {
                    // a service error, e.g. a validation error with the 400 status, may be fixed too
                    const errorResponse = await peekErrorResponse(fetchResponse);
                    recovery = errorResponse?.Error ? tryRecover(errorResponse.Error, options) : undefined;
                    if (!recovery) {
                        await handleFetchError(fetchResponse, options);
                        return Promise.reject(reason(`Service fetch to '${url}' resulted in HTTP ${fetchResponse.status} error: ${fetchResponse.statusText}!`,
                            "http-error", { fetchResponse, url }));
                    }
                    failed = { response: errorResponse as TResponse, fetchResponse };
                }

                let response: TResponse = null;
                if (!recovery) {
                    try {
                        response = await fetchResponse.json() as TResponse;
                    }
                    catch (ex) {
                        if (ex?.name === "AbortError")
                            throw ex;

                        // e.g. the login page of a proxy, or the connection is lost while it is read
                        const invalid = ex?.name === "SyntaxError";
                        !isLeaving() && handleError(null, { status: invalid ? fetchResponse.status : 0, statusText: fetchResponse.statusText }, options);
                        return Promise.reject(reason(`The response of the service fetch to '${url}' can't be read: ${ex?.message ?? ex}`,
                            invalid ? "invalid-response" : "network-error", { cause: ex, fetchResponse, url }));
                    }
                }
                if (!response && !recovery)
                    return Promise.reject(reason(`Received empty response from service fetch to '${url}'!`,
                        "empty-response", { fetchResponse, url }));

                if (recovery) {
                    // the error of the failed request is fixed below
                }
                else if (response.Error) {
                    // a function may fix the error, e.g. ask for the password, after the UI is unblocked below
                    recovery = tryRecover(response.Error, options);
                    if (!recovery) {
                        handleError(response, { status: fetchResponse.status, statusText: fetchResponse.statusText }, options);
                        return Promise.reject(reason(`Service fetch to '${url}' resulted in error: ${response.Error.Message ?? response.Error.Code}!`,
                            "service-error", { response, fetchResponse, url }));
                    }
                    failed = { response, fetchResponse };
                }
                else {
                    options.onSuccess?.(response);
                    return response;
                }
            }
            catch (ex) {
                // it was aborted as the body of the response was read
                if (ex?.name === "AbortError" && options.signal?.aborted)
                    return Promise.reject(aborted(url, ex));

                throw ex;
            }
            finally {
                options.blockUI && blockUndo();
                // the call that is made again cleans up instead
                !recovery && options.onCleanup && options.onCleanup();
            }
        }
        finally {
            leavingEvents.forEach(x => window.removeEventListener(x, leaving));
            requestFinished();
        }

        let again = false;
        try {
            again = !!(await recovery);
        }
        catch {
            again = false;
        }

        if (again)
            return serviceFetch<TResponse>({ ...input, [recoveredKey]: true } as ServiceOptions<TResponse>);

        options.onCleanup && options.onCleanup();
        return Promise.reject(reason(`Service fetch to '${url}' resulted in error: ${failed.response.Error.Message ?? failed.response.Error.Code}!`,
            "service-error", { response: failed.response, fetchResponse: failed.fetchResponse, url }));
    })();
}

function aborted(url: string, cause: any) {
    return reason(`Service fetch to '${url}' was aborted!`, "abort", { cause, url });
}

function reason(message: string, kind: string, extra?: any) {
    let error: Error;
    if (extra?.cause != null) {
        error = (Error as any)(message, { cause: extra.cause });
    }
    else {
        error = Error(message);
    }
    if (kind != null) {
        (error as any).kind = kind;
    }
    (error as any).origin = "serviceCall";
    if (extra != null) {
        if ((error as any).cause)
            delete extra.cause;
        Object.assign(error, extra);
    }

    return error;
}

/**
 * Executes a Serenity service call.
 * Prefers `fetch` (async) when `options.async` is `true` (default); falls back to synchronous `XMLHttpRequest` when `async` is `false` (blocks the UI — avoid in new code).
 * Handles CSRF headers, `blockUI`, redirect handling, and delegates error display to the global error handler unless suppressed via `errorMode` or `onError`.
 * @typeParam TResponse - Service response type (extends {@link ServiceResponse}).
 * @param options - Service options including `service`/`url`, `request` payload and callbacks.
 * @returns A `PromiseLike` that resolves with the parsed response on success or rejects with an enriched `Error` (with `kind` and `origin === "serviceCall"`) on failure.
 */
export function serviceCall<TResponse extends ServiceResponse>(options: ServiceOptions<TResponse>): PromiseLike<TResponse> {

    if (options?.async ?? true)
        return serviceFetch(options);

    let url: string;
    return new Promise((resolve, reject) => {
        try {
            options = getServiceOptions(options);
            url = options.url;

            const xhr = new XMLHttpRequest();
            xhr.open(options.method, url, false);

            if (options.cache == "no-store")
                options.headers["Cache-Control"] ??= "no-cache, no-store, max-age=0";
            else if (options.cache === "no-cache")
                options.headers["Cache-Control"] ??= "no-cache";

            for (const x in options.headers) {
                xhr.setRequestHeader(x, options.headers[x]);
            }

            requestStarting();
            try {
                if (options.signal) {
                    options.signal.addEventListener("abort", () => {
                        xhr.abort();
                    }, { once: true });
                }

                options.blockUI && blockUI();
                try {
                    try {
                        xhr.send(JSON.stringify(options.request));
                    }
                    catch (exception) {
                        handleError(null, { status: 0, statusText: options.signal?.aborted ? "abort" : "" }, options);
                        throw exception;
                    }

                    if (xhr.status !== 200) {
                        handleXHRError(xhr, options);
                        return reject(reason(`Service call to '${url}' resulted in HTTP ${xhr.status} error: ${xhr.statusText}!`,
                            "http-error", { status: xhr.status, statusText: xhr.statusText, url }));
                    }

                    let response: TResponse;
                    try {
                        response = JSON.parse(xhr.responseText) as TResponse;
                    }
                    catch (exception) {
                        handleError(null, { status: xhr.status, statusText: xhr.statusText }, options);
                        throw exception;
                    }

                    if (!response)
                        return reject(reason(`Empty response received on service call to '${url}'!`,
                            "empty-response", { url }));

                    if (response.Error) {
                        handleError(response, { status: xhr.status, statusText: xhr.statusText }, options);
                        return reject(reason(`Service call to '${url}' resulted in error: ${response.Error.Message ?? response.Error.Code}!`,
                            "service-error", { response, url }));
                    }

                    options.onSuccess?.(response);
                    return resolve(response);
                }
                finally {
                    options.blockUI && blockUndo();
                    options.onCleanup && options.onCleanup();
                }
            }
            finally {
                requestFinished();
            }
        }
        catch (exception) {
            reject(reason(`Service call to '${url}' thrown exception: ${exception.toString()}`,
                "exception", { cause: exception, url }));
        }
    });
}

/**
 * Convenience wrapper around {@link serviceCall} that takes a service key as the first argument.
 * @typeParam TResponse - Service response type.
 * @param service - Service endpoint key (e.g. `"Administration/User/List"`) or full URL.
 * @param request - Request DTO serialized as the POST body.
 * @param onSuccess - Optional success callback invoked with the response before the promise resolves.
 * @param options - Additional {@link ServiceOptions} merged with the above (e.g. `errorMode`, `blockUI`, `signal`).
 * @returns A `PromiseLike` resolving to the service response.
 */
export function serviceRequest<TResponse extends ServiceResponse>(service: string, request?: any,
    onSuccess?: (response: TResponse) => void, options?: ServiceOptions<TResponse>): PromiseLike<TResponse> {
    return serviceCall(Object.assign({
        service: service,
        request: request,
        onSuccess: onSuccess
    }, options));
}

function handleError(response: any, errorInfo: RequestErrorInfo, options: ServiceOptions<any>) {

    if (Config.notLoggedInHandler != null &&
        response &&
        response.Error &&
        response.Error.Code == 'NotLoggedIn' &&
        Config.notLoggedInHandler(options, response)) {
        return;
    }

    if (options?.onError?.(response, errorInfo) ||
        options?.errorMode === 'none')
        return;

    ErrorHandling.showServiceError(response?.Error, errorInfo, options?.errorMode);
};

function handleRedirect(getHeader: (key: string) => string): boolean {
    let l: any = null;
    try {
        l = getHeader('Location');
    }
    catch ($t1) {
        l = null;
    }
    if (l) {
        getWindowLocation({ top: true }).href = l;
        return true;
    }
}

/** Reads the service response of a failed fetch, if it is JSON, from a clone, so it can still be read to handle it. */
async function peekErrorResponse(response: Response): Promise<ServiceResponse | null> {
    if (!errorRecoveries.length || (response.headers.get('content-type') || '').toLowerCase().indexOf('json') < 0)
        return null;
    try {
        return await response.clone().json() as ServiceResponse;
    }
    catch {
        return null;
    }
}

async function handleFetchError(response: Response, options: ServiceOptions<any>): Promise<void> {

    if (response.status === 403 && options.allowRedirect && handleRedirect(response.headers.get.bind(response.headers)))
        return;

    if ((response.headers.get('content-type') || '').toLowerCase().indexOf('json') >= 0) {
        const json = (await response.json()) as ServiceResponse;
        if (json && json.Error) {
            handleError(json, {
                status: response.status,
                statusText: response.statusText
            }, options);
            return;
        }
    }

    handleError(null, {
        status: response.status,
        statusText: response.statusText,
        responseText: await response.text()
    }, options);
}

function handleXHRError(xhr: XMLHttpRequest, options: ServiceOptions<any>) {
    if (xhr.status === 403 && options.allowRedirect && handleRedirect(xhr.getResponseHeader.bind(xhr)))
        return;

    if ((xhr.getResponseHeader('content-type') || '')
        .toLowerCase().indexOf('application/json') >= 0) {
        const json = JSON.parse(xhr.responseText);
        if (json && json.Error) {
            handleError(json, { status: xhr.status, statusText: xhr.statusText }, options);
            return;
        }
    }

    handleError(null, { status: xhr.status, statusText: xhr.statusText, responseText: xhr.responseText }, options);
}