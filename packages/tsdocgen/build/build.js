import esbuild from "esbuild";
import { resolve } from 'node:path';
import process from 'process';
import { writeIfChanged } from "../../../build/write-if-changed.mjs";

const defaults = {
    // the doc scripts of the other packages run it in their own folder
    absWorkingDir: resolve(import.meta.dirname, '..'),
    bundle: true,
    color: true,
    format: 'esm',
    logLevel: 'info',
    minify: false,
    platform: 'node',
    target: 'es2022',
    outdir: 'dist',
    plugins: [writeIfChanged()],
    sourcemap: false,
    external: [
        // provided by the consumer, not bundled
        'typescript'
    ]
}

const esmIndex = {
    ...defaults,
    entryPoints: [{
        in: './src/index.ts', out: 'index'
    }],
}

const esmCli = {
    ...defaults,
    entryPoints: [{
        // the `#!` line is kept from the source, so no banner is needed here
        in: './src/cli.ts', out: 'cli'
    }],
}

const buildList = [];

buildList.push(
    esmIndex,
    esmCli
)

for (const buildItem of buildList) {
    await esbuild.build({
        ...buildItem,
    }).catch(() => process.exit(1));
}