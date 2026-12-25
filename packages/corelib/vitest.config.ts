import { serenityTestOptions } from "../test-utils/vitest-defaults.js";
import { configDefaults, defineConfig } from "vitest/config";

// the tests run twice, with Widget.defaultDeferInit off (corelib), as in an application that initializes its widgets
// in their constructors, and on (corelib-deferred), as the templates turn it on in their script init; the classes that
// set nothing follow it. SERENITY_DEFER_INIT=0 or 1 runs only one of them.
const mode = (globalThis as any).process.env.SERENITY_DEFER_INIT;
const deferSetup = "src/test/deferinit-setup.ts";
const alertSetup = "../test-utils/vitest-alerts.js";
// the specs that have no widgets, which the mode makes no difference for, run only once
const noWidgets = ["src/base/**", "src/slick/**"];

export default defineConfig({
    test: {
        ...serenityTestOptions(import.meta.dirname),
        environment: "jsdom",
        coverage: {
            exclude: [
                ...(configDefaults?.coverage?.exclude ?? []),
                "build/**",
                "src/test/**",
                "src/index.ts"
            ],
            excludeAfterRemap: true
        },
        execArgv: [
            Number((globalThis as any).process.versions.node.split('.')[0]) >= 25 ? '--no-webstorage' : null
        ].filter(x => x != null),
        pool: "vmThreads",
        projects: [
            ...(mode === "1" ? [] : [{
                extends: true,
                test: { name: "corelib", setupFiles: [alertSetup] }
            }]),
            ...(mode === "0" ? [] : [{
                extends: true,
                test: {
                    name: "corelib-deferred",
                    setupFiles: [alertSetup, deferSetup],
                    exclude: [...configDefaults.exclude, ...noWidgets]
                }
            }])
        ]
    }
})
