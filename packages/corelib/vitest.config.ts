import { serenityTestOptions } from "../test-utils/vitest-defaults.js";
import { configDefaults, defineConfig } from "vitest/config";

// SERENITY_DEFER_INIT=1 runs all the tests with Widget.defaultDeferInit on
const deferAll = (globalThis as any).process.env.SERENITY_DEFER_INIT === "1";
const deferSetup = "src/test/deferinit-setup.ts";

// the specs of the classes that support both modes, Attributes.deferInit("optional"), and of the ones that follow
// Widget.defaultDeferInit through them, e.g. EntityGrid, which run with it off and on, as the corelib tests run with
// it off, as in an application that initializes its widgets in their constructors, while the templates turn it on
const bothModes = [
    "src/ui/datagrid/datagrid.spec.ts",
    "src/ui/datagrid/datagrid-internal.spec.ts",
    "src/ui/datagrid/datagrid-persistence.spec.ts",
    "src/ui/datagrid/entitygrid.spec.ts",
    "src/ui/datagrid/resetsettings.spec.tsx",
    "src/ui/dialogs/basedialog.spec.tsx",
    "src/ui/dialogs/basedialog-internal.spec.ts",
    "src/ui/dialogs/entitydialog.spec.tsx",
    "src/ui/dialogs/propertydialog.spec.tsx",
    "src/ui/editors/checktreeeditor.spec.tsx",
    "src/ui/editors/lookupeditor.spec.tsx",
    "src/ui/filtering/filterdialog.spec.tsx",
    "src/ui/filtering/filterpanel.spec.tsx",
    "src/ui/widgets/basepanel.spec.ts",
    "src/ui/widgets/propertypanel.spec.ts"
];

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
        projects: [{
            extends: true,
            test: {
                name: "corelib",
                setupFiles: deferAll ? [deferSetup] : []
            }
        }, ...(deferAll ? [] : [{
            extends: true,
            test: {
                name: "corelib-deferred",
                include: bothModes,
                setupFiles: [deferSetup]
            }
        }])]
    }
})
