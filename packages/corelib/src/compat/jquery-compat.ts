import { invokeDisposingListeners } from "@serenity-is/domwise";
import { isMobileView } from ".";
import { Fluent, commonIcons, getCookie, getjQuery } from "../base";

function applyJQueryUIFixes($: any): boolean {
    if (!$ || !$.ui || !$.ui.dialog || !$.ui.dialog.prototype)
        return false;

    $.ui.dialog.prototype._allowInteraction = function (event: any) {
        if (event.target?.closest?.(".ui-dialog")) {
            return true;
        }
        return !!(event.target?.closest?.(".dropdown-menu, .s-dropdown-menu, .ui-datepicker, .select2-drop, .cke, .cke_dialog, .modal, #support-modal"));
    };

    (function (orig) {
        $.ui.dialog.prototype._focusTabbable = function () {
            if (isMobileView()) {
                this.uiDialog && this.uiDialog.focus();
                return;
            }
            orig.call(this);
        }
    })($.ui.dialog.prototype._focusTabbable);

    (function (orig) {
        $.ui.dialog.prototype._createTitlebar = function () {
            orig.call(this);
            this.uiDialogTitlebar.find('.ui-dialog-titlebar-close').html(`<i class="${commonIcons.close}" />`);
        }
    })($.ui.dialog.prototype._createTitlebar);
}

/**
 * Disposes the comments and texts directly in an element, which jQuery doesn't clean up as it only looks at elements.
 * A signal in a fragment, a list or a `Show` has its subscription on a comment.
 */
function disposeCommentsAndTexts(element: Node) {
    // the list is taken first, as a listener may change the contents
    for (const child of Array.from(element?.childNodes ?? [])) {
        if (child.nodeType !== Node.ELEMENT_NODE)
            invokeDisposingListeners(child);
    }
}

function applyCleanDataPatch($: any) {
    if (!$ || !$.fn || $.isMock)
        return;

    // for backward compatibility
    if (!$.toJSON)
        $.toJSON = JSON.stringify;
    if (!$.parseJSON)
        $.parseJSON = JSON.parse;

    $.cleanData = (function (orig) {
        return function (elements: any[]) {
            let events, element, i;
            const cloned = elements;
            for (i = 0; (element = cloned[i]) != null; i++) {
                try {
                    invokeDisposingListeners(element);
                    disposeCommentsAndTexts(element);
                    events = ($ as any)._data(element, "events");
                    if (events && events.disposing) {
                        let handlers = events.disposing;
                        delete events.disposing;
                        for (const x of handlers) {
                            if (x && typeof x.handler === "function") {
                                try {
                                    x.handler.call(element, ({ target: element }));
                                }
                                catch {
                                }
                            }
                        }
                    }
                } catch (e) { }
            }
            orig(elements);
        };
    })(($ as any).cleanData);

    // these don't tell cleanData about the element itself, as it stays, so its own comments and texts are not found there
    for (const name of ["empty", "html"]) {
        const orig = $.fn[name];
        if (typeof orig !== "function")
            continue;
        $.fn[name] = function (this: ArrayLike<Node>, ...args: any[]) {
            // html() and html(undefined) only read the contents
            if (name === "empty" || args[0] !== undefined)
                Array.from(this).forEach(disposeCommentsAndTexts);
            return orig.apply(this, args);
        };
    }
}

function applyAjaxCSRFToken($: any) {
    $?.ajaxSetup?.({
        beforeSend: function (xhr: XMLHttpRequest, opt: any) {
            if (!opt || !opt.crossDomain) {
                const token = getCookie('CSRF-TOKEN');
                if (token)
                    xhr.setRequestHeader('X-CSRF-TOKEN', token);
            }
        }
    });
}

/**
 * Applies legacy jQuery compatibility patches to the globally registered jQuery instance.
 *
 * Patches applied (when applicable):
 * - **jQuery UI Dialog fixes** — allows interaction with overlays such as dropdowns,
 *   datepickers, Select2, CKEditor and modals; suppresses tabbable focusing in mobile
 *   view; injects a FontAwesome close icon into the title bar.
 * - **cleanData patch** — invokes {@link invokeDisposingListeners} and any `disposing`
 *   event handlers before the original `$.cleanData`, also for the comments and texts that
 *   jQuery removes with `remove`, `empty` and `html`, then polyfills `$.toJSON` /
 *   `$.parseJSON` when missing.
 * - **CSRF token hook** — registers a global `beforeSend` via `$.ajaxSetup` that
 *   attaches the `CSRF-TOKEN` cookie as `X-CSRF-TOKEN` on same-origin requests.
 *
 * This is a compatibility shim for legacy pages that still load jQuery / jQuery UI.
 * New code should avoid a jQuery dependency.
 * @returns `true` if a jQuery instance was found and patches were applied; `false` if no jQuery is registered.
 */
export function jQueryPatch(): boolean {
    let $ = getjQuery();
    if (!$)
        return false;
    applyJQueryUIFixes($);
    applyCleanDataPatch($);
    applyAjaxCSRFToken($);
    return true;
}


!jQueryPatch() && Fluent.ready(jQueryPatch);