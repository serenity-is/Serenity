import esbuild from "esbuild";
export declare const defaultEntryPointGlobs: string[];
/**
 * Default mapping for importing modules as globals. corelib, domwise, extensions, pro.extensions, sleekgrid
 * are all mapped to Serenity global namespace */
export declare const importAsGlobalsMapping: Record<string, string>;
/** Safely performs a glob search, preventing path traversal and returns matching file paths.
 * @param options The arguments passed to the glob engine (currently tinyglobby)
 */
export declare function safeGlobSync(globs: string[], options?: any): string[];
/** Default esbuild options used by TSBuild */
export declare const tsbuildDefaults: Partial<import("esbuild").BuildOptions>;
export interface TSBuildOptions extends Partial<import("esbuild").BuildOptions> {
    /** Enable building of global iife bundles from Modules/Common/esm/bundles/*-bundle(.css|.ts) files to wwwroot/esm/bundles/. Default is false.
      * If set to an object, uses the passed options for building global bundles. The compress, minify, npmCopy and
      * sourcemap options of the build are used for the bundles too, unless the object has its own. */
    buildGlobalBundles?: boolean | TSBuildOptions;
    /** Enable bundling of dependencies, default is true */
    bundle?: boolean;
    /** Chunk names to generate when code splitting is enabled. Default is '_chunks/[name]-[hash]' */
    chunkNames?: string;
    /** True to enable the clean plugin, which deletes the files in the output directory that the build didn't create.
     * Default is true if splitting is enabled and the last folder of the output directory is esm, e.g. wwwroot/esm. */
    clean?: boolean | CleanPluginOptions;
    /** Options for compressing output files. If specified, enables compression. Currently only available when writeIfChanged plugin is enabled.
     * The .br and .gz files of an output file that changes are deleted if they are not enabled here. */
    compress?: CompressOptions;
    /**
     * Determines the set of entry points that should be passed to the esbuild.
     * Only use to specify full paths of entry points manually if you calculated them yourself.
     * Prefer specifying entry point globs in sergen.json under TSBuild:EntryPoints which supports
     * globs and defaults to ['Modules/** /*Page.ts', 'Modules/** /*Page.tsx', 'Modules/** /ScriptInit.ts'] */
    entryPoints?: string[];
    /**
     * True to write build.esm-manifest to the output directory, which lists the entry points and the entry
     * points that reach each output file, for the server side ESM access control. Default is true for ESM
     * format builds with metafile enabled whose output directory is under an esm folder, e.g. wwwroot/esm. */
    esmManifest?: boolean;
    /**
     * A set of mappings to pass to the importAsGlobalsPlugin. If this is undefined or any object and the plugins
     * is not specified, importAsGlobals plugin is enabled */
    importAsGlobals?: Record<string, string> | null;
    /**
     * True to enable metafile generation by esbuild. Default is true.
     * If this is false, clean plugin won't work properly.
     */
    metafile?: boolean;
    /** True to enable minification. Default is true. */
    minify?: boolean;
    /** False to not call npmCopy automatically for entries in appsettings.bundles.json that start with `~/npm/`. Default is true.*/
    npmCopy?: boolean;
    /** Base directory for calculating output file locations in output directory. Default is "./" */
    outbase?: string;
    /** Base output directory. Default is wwwroot/esm */
    outdir?: string;
    /** True to enable code splitting. Default is true unless --nosplit is passed in process arguments. */
    splitting?: boolean;
    /** Should source maps be generated. Default is true. */
    sourcemap?: boolean;
    target?: string;
    /** True to watch, default is calculated from process args and true if it contains --watch.
     * If the SERENITY_EXIT_ON_STDIN_CLOSE environment variable is "1", which NodeScriptRunner sets except on Windows,
     * the process exits when its standard input closes, so it does not outlive the application. */
    watch?: boolean;
    /** Write output files only if contents have changed. Default is true. */
    writeIfChanged?: boolean;
}
/** Processes passed TSBuildOptions options and converts it to options suitable for esbuild */
export declare const esbuildOptions: (opt: TSBuildOptions) => import("esbuild").BuildOptions;
/** Default options for global iife bundle builds which is used when buildGlobalBundles is true or is an object */
export declare const tsbuildGlobalBundleDefaults: Partial<TSBuildOptions>;
/** Calls esbuild with passed options. By default, this is used to generate files under wwwroot/esm/ from entry points under Modules/
 * but this can be changed by passing outdir and outbase, and other options. */
export declare const build: (opt: TSBuildOptions) => Promise<void>;
/** Plugin for importing modules as globals */
export declare function importAsGlobalsPlugin(mapping: Record<string, string>): {
    name: string;
    setup(build: esbuild.PluginBuild): void;
};
/** Default options for cleanPlugin */
export declare const cleanPluginDefaults: {
    globs: string[];
    logDeletedFiles: boolean;
};
/** Options for cleanPlugin */
export interface CleanPluginOptions {
    /** Glob patterns to include for cleaning. Default is the css, js, map, image (jpg, png, gif, svg) and
     * font (woff, woff2, ttf, eot) files in the output directory and its subfolders. */
    globs?: string[];
    /** Whether to log deleted files to console. Default is true */
    logDeletedFiles?: boolean;
}
/** Plugin for cleaning output directory based on passed globs */
export declare function cleanPlugin(opt: CleanPluginOptions): {
    name: string;
    setup(build: esbuild.PluginBuild): void;
};
export interface CompressOptions {
    /** Creates .br files. The quality is 0 to 11, default is 9. */
    brotli?: boolean | {
        quality?: number;
    };
    /** Creates .gz files. The level is 0 to 9, default is 7. */
    gzip?: boolean | {
        level?: number;
    };
    /** Extensions of the files to compress. Default is .css, .js, .svg and .json */
    extensions?: string[];
}
/** File name of the ESM manifest written to the output directory */
export declare const esmManifestFileName: string;
export interface EsmManifest {
    version: number;
    /** Entry point output paths, relative to the output directory */
    entries: string[];
    /** Output paths relative to the output directory, mapped to the indexes of the entries that reach them */
    files: Record<string, number[]>;
}
/** Builds the ESM manifest from an esbuild metafile */
export declare function buildEsmManifest(metafile: import("esbuild").Metafile, outdir: string, workDir: string,
    entryPoints?: (string | { in: string; out: string })[]): EsmManifest;
/** Plugin that writes build.esm-manifest to the output directory */
export declare function esmManifestPlugin(): {
    name: string;
    setup(build: esbuild.PluginBuild): void;
};
/** Plugin for writing files only if changed */
export declare function writeIfChanged(opt?: CompressOptions): {
    name: string;
    setup(build: esbuild.PluginBuild): void;
};
/** Copies files from node_modules to outdir (wwwroot/npm by default). Paths are relative to node_modules. */
export declare function npmCopy(paths: string[]): void;
