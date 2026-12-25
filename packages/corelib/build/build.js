import esbuild from "esbuild";
import { join, resolve } from "path";
import { fileURLToPath } from 'url';
import { stripComments } from "../../../build/strip-comments.mjs";
import { writeIfChanged } from "../../../build/write-if-changed.mjs";

const root = resolve(join(fileURLToPath(new URL('.', import.meta.url)), '../'));

const coreLibBase = {
    absWorkingDir: resolve(root),
    bundle: true,
    color: true,
    chunkNames: 'chunks/[name]-[hash]',
    entryPoints: [
        'src/index.ts'
    ],
    jsxSideEffects: true,
    keepNames: true,
    logLevel: 'info',
    minify: false,
    outbase: 'src',
    sourcemap: true,
    sourceRoot: "https://packages.serenity.is/corelib/src/",
    splitting: false,
    target: 'es2022'
}

// https://github.com/evanw/esbuild/issues/337
export function importAsGlobalsPlugin(mapping) {
    const escRe = (s) => s.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&");
    const filter = new RegExp(Object.keys(mapping).map((mod) =>
        `^${escRe(mod)}$`).join("|"));

    return {
        name: "global-imports",
        setup(build) {
            build.onResolve({ filter }, (args) => {
                if (!mapping[args.path])
                    throw new Error("Unknown global: " + args.path);
                return { path: mapping[args.path], namespace: "external-global" };
            });

            build.onLoad({ filter: /.*/, namespace: "external-global" },
                async (args) => {
                    return { contents: `module.exports = ${args.path};`, loader: "js" };
                });
        }
    };
}

const watch = process.argv.includes('--watch');

// NodeScriptRunner sets the variable and holds the other end of the stdin pipe, so that the
// watcher doesn't outlive the application even if it is terminated abruptly
if (watch && process.env.SERENITY_EXIT_ON_STDIN_CLOSE === "1") {
    process.stdin.on("end", () => process.exit(0));
    process.stdin.on("error", () => process.exit(0));
    process.stdin.resume();
}

async function run(options) {
    if (watch)
        await (await esbuild.context(options)).watch();
    else
        await esbuild.build(options);
}

await run({
    ...coreLibBase,
    external: ['@serenity-is/sleekgrid'],
    format: 'esm',
    outdir: 'dist',
    plugins: [stripComments(), writeIfChanged()]
});

const corelibGlobalBase = {
    ...coreLibBase,
    banner: {
        js: 'var Slick = Slick || {};'
    },
    footer: {
        js: `(function (me) { Serenity.initGlobalMappings({ corelib: Serenity, globals: me }) })(this);`
    },
    format: 'iife',
    globalName: 'Serenity',
    outfile: 'wwwroot/index.global.js'
};

await run({
    ...corelibGlobalBase,
    minify: false,
    outfile: 'wwwroot/index.global.js',
    plugins: [importAsGlobalsPlugin({
        "@serenity-is/sleekgrid": "Slick"
    }), stripComments(), writeIfChanged()]
});

await run({
    ...corelibGlobalBase,
    lineLimit: 1000,
    minify: true,
    outfile: 'wwwroot/index.global.min.js',
    plugins: [importAsGlobalsPlugin({
        "@serenity-is/sleekgrid": "Slick"
    }), writeIfChanged()]
});