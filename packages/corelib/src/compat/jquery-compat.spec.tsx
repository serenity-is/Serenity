import { addDisposingListener, computed, signal } from "@serenity-is/domwise";
import { afterEach, describe, expect, it, vi } from "vitest";
import { jQueryPatch } from "./jquery-compat";
import { isMobileView } from "./layout";

vi.mock("./layout", async (importOriginal) => {
    const actual: any = await importOriginal();
    return { ...actual, isMobileView: vi.fn(() => false) };
});

afterEach(() => {
    delete (window as any).jQuery;
});

describe("jQuery CSRF-TOKEN integration", () => {
    it("should set the CSRF token in jQuery ajax headers", () => {
        const jQuery = (window as any).jQuery = vi.fn();
        const ajaxSetup = (jQuery as any).ajaxSetup = vi.fn();

        jQueryPatch();

        expect(ajaxSetup).toHaveBeenCalledTimes(1);
        const beforeSend = ajaxSetup.mock.calls[0][0]?.beforeSend;
        expect(beforeSend).toBeDefined();
        const cookieSpy = (jQuery as any).cookie = vi.fn().mockReturnValue("TEST-TOKEN");
        const setRequestHeader = vi.fn();
        beforeSend({ setRequestHeader }, {});
        expect(cookieSpy).toHaveBeenCalledTimes(1);
        expect(cookieSpy).toHaveBeenCalledWith("CSRF-TOKEN");
        expect(setRequestHeader).toHaveBeenCalledTimes(1);
        expect(setRequestHeader).toHaveBeenCalledWith("X-CSRF-TOKEN", "TEST-TOKEN");
    });

    it("should not set the CSRF token for cross origin request", () => {
        const jQuery = (window as any).jQuery = vi.fn();
        const ajaxSetup = (jQuery as any).ajaxSetup = vi.fn();

        jQueryPatch();

        expect(ajaxSetup).toHaveBeenCalledTimes(1);
        const beforeSend = ajaxSetup.mock.calls[0][0]?.beforeSend;
        expect(beforeSend).toBeDefined();
        const cookieSpy = (jQuery as any).cookie = vi.fn().mockReturnValue("TEST-TOKEN");
        const setRequestHeader = vi.fn();
        beforeSend({ setRequestHeader }, { crossDomain: true });
        expect(cookieSpy).not.toHaveBeenCalled();
        expect(setRequestHeader).not.toHaveBeenCalled();
    });
});

describe("jQuery UI Fixes", () => {
    it("should override _allowInteraction method in jQuery UI dialog prototype", () => {
        const jQuery = (window as any).jQuery = vi.fn();
        const ui = (jQuery as any).ui = {
            dialog: {
                prototype: {
                    _allowInteraction: null
                }
            }
        };

        jQueryPatch();

        expect(ui.dialog.prototype._allowInteraction).toBeDefined();
        const allowInteraction = ui.dialog.prototype._allowInteraction;
        expect(allowInteraction({ target: (<div class="s-dropdown-menu"><div></div></div>).firstChild })).toBe(true);
        expect(allowInteraction({ target: (<div class="dropdown-menu"><div></div></div>).firstChild })).toBe(true);
        expect(allowInteraction({ target: (<div class="ui-dialog"><div></div></div>).firstChild })).toBe(true);
        expect(allowInteraction({ target: (<div class="another-div"><div></div></div>).firstChild })).toBe(false);
        expect(allowInteraction({ target: (<div class="ui-datepicker"><div></div></div>).firstChild })).toBe(true);
        expect(allowInteraction({ target: (<div class="select2-drop"><div></div></div>).firstChild })).toBe(true);
        expect(allowInteraction({ target: (<div class="cke"><div></div></div>).firstChild })).toBe(true);
        expect(allowInteraction({ target: (<div class="cke_dialog"><div></div></div>).firstChild })).toBe(true);
        expect(allowInteraction({ target: (<div class="modal"><div></div></div>).firstChild })).toBe(true);
        expect(allowInteraction({ target: (<div id="support-modal"><div></div></div>).firstChild })).toBe(true);
    });

    it("should focus the dialog container on mobile and delegate to original on desktop in _focusTabbable", () => {
        const jQuery = (window as any).jQuery = vi.fn();
        const origFocusTabbable = vi.fn();
        const ui = (jQuery as any).ui = {
            dialog: {
                prototype: {
                    _focusTabbable: origFocusTabbable
                }
            }
        };

        jQueryPatch();

        expect(ui.dialog.prototype._focusTabbable).toBeDefined();
        const focusTabbable = ui.dialog.prototype._focusTabbable;
        const focusMock = vi.fn();
        const ctx = { uiDialog: { focus: focusMock } };

        // desktop: delegate to the original implementation
        (isMobileView as any).mockReturnValue(false);
        focusTabbable.call(ctx);
        expect(origFocusTabbable).toHaveBeenCalledTimes(1);
        expect(focusMock).not.toHaveBeenCalled();

        // mobile: focus the dialog container instead
        (isMobileView as any).mockReturnValue(true);
        origFocusTabbable.mockClear();
        focusTabbable.call(ctx);
        expect(focusMock).toHaveBeenCalledTimes(1);
        expect(origFocusTabbable).not.toHaveBeenCalled();
    });

    it("should override _createTitlebar method in jQuery UI dialog prototype", () => {
        const jQuery = (window as any).jQuery = vi.fn();
        const ui = (jQuery as any).ui = {
            dialog: {
                prototype: {
                    _createTitlebar: vi.fn()
                }
            }
        };

        jQueryPatch();

        expect(ui.dialog.prototype._createTitlebar).toBeDefined();
        const createTitlebar = ui.dialog.prototype._createTitlebar;
        const findMock = vi.fn().mockReturnValue({ html: vi.fn() });
        createTitlebar.call({ uiDialogTitlebar: { find: findMock } });
        expect(findMock).toHaveBeenCalledWith('.ui-dialog-titlebar-close');
    });
});

describe("jQuery Clean Data Patch", () => {
    it("should call disposing event handlers before cleaning data", () => {
        const jQuery = (window as any).jQuery = vi.fn();
        const cleanDataOrig = vi.fn();
        const _dataMock = vi.fn().mockImplementation((element, key) => {
            if (key === "events") {
                return {
                    disposing: [
                        { handler: vi.fn() },
                        { handler: vi.fn() }
                    ]
                };
            }
            return null;
        });

        (jQuery as any).fn = {};
        (jQuery as any).cleanData = cleanDataOrig;
        (jQuery as any)._data = _dataMock;

        jQueryPatch();

        const elements = [{}, {}];
        (jQuery as any).cleanData(elements);

        expect(_dataMock).toHaveBeenCalledTimes(elements.length);
        elements.forEach((element, index) => {
            const events = _dataMock.mock.results[index].value;
            if (events && events.disposing) {
                events.disposing.forEach((handlerObj: any) => {
                    expect(handlerObj.handler).toHaveBeenCalledWith({ target: element });
                });
            }
        });
        expect(cleanDataOrig).toHaveBeenCalledWith(elements);
    });
});

describe("jQuery clean-up of comments and texts", () => {
    /** Has the methods that clean up, which call cleanData with the elements that the real ones do */
    function fakeJQuery() {
        const $ = ((...els: Element[]) => Object.assign(Object.create($.fn), els, { length: els.length })) as any;
        const each = (self: any, fn: (el: HTMLElement) => void) => { Array.from<HTMLElement>(self).forEach(fn); return self; };
        const inside = (el: Element) => Array.from(el.querySelectorAll("*"));
        $.cleanData = vi.fn();
        $._data = vi.fn();
        $.fn = {
            remove() { return each(this, el => { $.cleanData([el, ...inside(el)]); el.remove(); }); },
            empty() { return each(this, el => { $.cleanData(inside(el)); el.textContent = ""; }); },
            html(value?: string) {
                return value === undefined ? this[0].innerHTML : each(this, el => { $.cleanData(inside(el)); el.innerHTML = value; });
            }
        };
        (window as any).jQuery = $;
        jQueryPatch();
        return $;
    }

    function setup() {
        const $ = fakeJQuery();
        const name = signal("Ann");
        let runs = 0;
        const text = computed(() => { runs++; return name.value; });
        const el = <div><>Hello {text}</><p><>Dear {text}</></p></div> as HTMLElement;
        const live = () => {
            const before = runs;
            name.value += "!";
            return runs > before;
        };
        expect(live()).toBe(true);
        // after the change, as it replaces the text
        const disposed = vi.fn();
        el.childNodes.forEach(x => addDisposingListener(x, disposed));
        return { $, el, live, disposed, count: el.childNodes.length };
    }

    it.each([["remove", []], ["empty", []], ["html", ["new"]], ["html", [""]]] as [string, any[]][])("ends the signals in the element with %s", (method, args) => {
        const { $, el, live, disposed, count } = setup();
        $(el)[method](...args);
        expect(disposed).toHaveBeenCalledTimes(count);
        expect(live()).toBe(false);
    });

    it("leaves them when the HTML is only read", () => {
        const { $, el, live, disposed } = setup();
        expect($(el).html()).toContain("Hello");
        $(el).html(undefined);
        expect(disposed).not.toHaveBeenCalled();
        expect(live()).toBe(true);
    });
});
