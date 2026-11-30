import { serenityTestOptions } from "../test-utils/vitest-defaults.js";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        name: "corelib",
        ...serenityTestOptions(import.meta.dirname),
        environment: "jsdom",
        // SERENITY_DEFER_INIT=1 runs the tests with Widget.defaultDeferInit on
        setupFiles: (globalThis as any).process.env.SERENITY_DEFER_INIT === "1" ? ["src/test/deferinit-setup.ts"] : [],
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
        pool: "vmThreads"
    }
})