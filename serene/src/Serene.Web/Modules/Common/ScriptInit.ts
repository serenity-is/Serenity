import { Config, ErrorHandling, TranslationConfig, Widget } from "@serenity-is/corelib";
import { gridDefaults } from "@serenity-is/sleekgrid";
import flatpickr from "flatpickr";
import "flatpickr/dist/l10n";
import { getLanguageList } from "./Helpers/LanguageList";
import DOMPurify from "dompurify";

Config.rootNamespaces.push('Serene');
// the widgets initialize after their constructors, in deferredInit(), where they may wait, e.g. load their forms
// and lookups asynchronously, unless a class says otherwise with Attributes.deferInit(false)
Widget.defaultDeferInit = true;
TranslationConfig.getLanguageList = getLanguageList;
gridDefaults.sanitizer = (globalThis.DOMPurify = DOMPurify).sanitize;

let culture = (document.documentElement?.lang || 'en').toLowerCase();
if (flatpickr.l10ns[culture]) {
    flatpickr.localize(flatpickr.l10ns[culture]);
} else {
    culture = culture.split('-')[0];
    flatpickr.l10ns[culture] && flatpickr.localize(flatpickr.l10ns[culture]);
}

window.onerror = ErrorHandling.runtimeErrorHandler;
window.addEventListener('unhandledrejection', ErrorHandling.unhandledRejectionHandler);

// The skip link of the layout moves the focus to the content without changing the hash of the address, which can be the
// route of a page or a dialog
document.addEventListener("click", e => {
    const link = (e.target as Element)?.closest?.<HTMLAnchorElement>("a.s-skip-link");
    const target = link ? document.getElementById(link.hash.slice(1)) : null;
    if (target) {
        e.preventDefault();
        target.focus();
    }
});

// a dark theme prints in light colors, as printers leave out the backgrounds; a theme that is only dark is left out
let printed: { scheme: string, themes: string[] } | null = null;
window.addEventListener("beforeprint", () => {
    const html = document.documentElement;
    const scheme = html.getAttribute("data-bs-theme");
    if (!scheme || scheme === "light")
        return;
    const themes = Array.from(html.classList).filter(x => /^theme-.*-dark$/.test(x));
    printed = { scheme, themes };
    html.setAttribute("data-bs-theme", "light");
    html.classList.remove(...themes);
});
window.addEventListener("afterprint", () => {
    if (!printed)
        return;
    document.documentElement.setAttribute("data-bs-theme", printed.scheme);
    document.documentElement.classList.add(...printed.themes);
    printed = null;
});
