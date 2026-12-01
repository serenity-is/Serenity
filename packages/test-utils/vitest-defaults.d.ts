// import.meta.dirname and import.meta.filename, for the vitest configs
import "./node";

export function serenityTestOptions(projectRoot?: string): {
    fsModuleCachePath: string,
    testTimeout: number,
    hookTimeout: number,
};

export default function vitestDefaults(opt?: {
    name?: string,
    projectRoot?: string,
    dynamicData?: boolean,
    /**
     * Runs the tests with Widget.defaultDeferInit on, as an application whose script init turns it on, which the
     * templates do. True by default. SERENITY_DEFER_INIT=0 or 1 in the environment overrides it for a run.
     */
    deferInit?: boolean,
}): any;