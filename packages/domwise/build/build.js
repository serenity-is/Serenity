
import esbuild from "esbuild";
import process from 'process';
import { stripComments } from "../../../build/strip-comments.mjs";
import { writeIfChanged } from "../../../build/write-if-changed.mjs";

const defaults = {
    bundle: true,
    color: true,
    format: 'esm',
    jsxSideEffects: true,
    logLevel: 'info',
    minify: false,
    target: 'es2022',
    outdir: 'dist',
    plugins: [stripComments(), writeIfChanged()],
    sourcemap: true,
    sourceRoot: "https://packages.serenity.is/domwise/src/"
}

const esmIndex = {
    ...defaults,
    entryPoints: [{
        in: './src/index.ts', out: 'index'
    }],
}

const esmJsxRuntime = {
    ...defaults,
    bundle: false,
    entryPoints: [{
        in: './src/jsx-runtime.ts', out: 'jsx-runtime'
    }]
}

const buildList = [];

buildList.push(
    esmIndex,
    esmJsxRuntime
)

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

for (const buildItem of buildList) {
    await run({
        ...buildItem,
    }).catch(() => process.exit(1));
}
