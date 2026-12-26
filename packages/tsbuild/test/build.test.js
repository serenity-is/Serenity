import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { build, defaultEntryPointGlobs, esbuildOptions, npmCopy } from "../dist/index.js";

const silent = { logLevel: "silent" };

function write(file, content = "") {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content));
}

const read = (file) => readFileSync(file, "utf8");

function filesIn(folder) {
    return existsSync(folder) ? readdirSync(folder, { recursive: true, withFileTypes: true }).filter((x) => x.isFile())
        .map((x) => join(x.parentPath, x.name).replace(/\\/g, "/").substring(folder.length + 1)).sort() : [];
}

describe("build", () => {
    let root;
    let cwd;

    beforeEach(() => {
        cwd = process.cwd();
        root = mkdtempSync(join(realpathSync.native(tmpdir()), "tsbuild-build-"));
        process.chdir(root);
        write("package.json", { name: "test" });
        vi.spyOn(console, "log").mockImplementation(() => { });
        vi.spyOn(console, "warn").mockImplementation(() => { });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        process.chdir(cwd);
        rmSync(root, { recursive: true, force: true });
    });

    describe("clean", () => {
        it("deletes extra files under an esm folder by default", async () => {
            write("Modules/APage.ts", "console.log(1)");
            write("wwwroot/esm/extra.js");
            await build({ ...silent });
            expect(filesIn("wwwroot/esm")).toEqual(["Modules/APage.js", "Modules/APage.js.map", "build.esm-manifest"]);
        });

        it("keeps the other files of an output directory that is not an esm folder", async () => {
            write("Modules/index.ts", "console.log(1)");
            write("wwwroot/Content/site.css");
            write("wwwroot/images/a.png");
            await build({ ...silent, entryPoints: ["Modules/index.ts"], outdir: "wwwroot/", sourcemap: false });
            expect(filesIn("wwwroot")).toEqual(["Content/site.css", "Modules/index.js", "images/a.png"]);
        });

        it.each([
            ["wwwroot/esm", {}, true],
            ["wwwroot/esm/", {}, true],
            ["wwwroot\\esm", {}, true],
            ["wwwroot", {}, false],
            ["wwwroot/esm/bundles", {}, false],
            ["dist/myesm", {}, false],
            ["wwwroot/esm", { splitting: false }, false],
            ["wwwroot/esm", { clean: false }, false],
            ["wwwroot", { clean: true }, true]
        ])("for %s with %o is %s", (outdir, opt, expected) => {
            const { plugins } = esbuildOptions({ outdir, entryPoints: [], ...opt });
            expect(plugins.some((x) => x.name === "clean")).toBe(expected);
        });

        it.each([true, false])("gives the output the new name after a change of case, with writeIfChanged %s", async (writeIfChanged) => {
            write("Modules/foo/aPage.ts", "console.log(1)");
            await build({ ...silent, writeIfChanged, sourcemap: false, compress: { gzip: true, brotli: true } });

            renameSync("Modules/foo", "Modules/temp");
            renameSync("Modules/temp", "Modules/Foo");
            renameSync("Modules/Foo/aPage.ts", "Modules/Foo/temp.ts");
            renameSync("Modules/Foo/temp.ts", "Modules/Foo/APage.ts");
            await build({ ...silent, writeIfChanged, sourcemap: false, compress: { gzip: true, brotli: true } });

            expect(filesIn("wwwroot/esm").filter(x => x.startsWith("Modules")))
                .toEqual(["Modules/Foo/APage.js", ...(writeIfChanged ? ["Modules/Foo/APage.js.br", "Modules/Foo/APage.js.gz"] : [])]);
        });
    });

    describe("compress", () => {
        const page = "wwwroot/esm/Modules/APage.js";
        const compress = { brotli: true, gzip: true };
        const unpacked = () => [brotliDecompressSync(readFileSync(page + ".br")).toString(), gunzipSync(readFileSync(page + ".gz")).toString()];

        it("deletes the compressed files of a file that is written without compression", async () => {
            write("Modules/APage.ts", "console.log('first')");
            await build({ ...silent, compress });
            expect(unpacked()).toEqual([read(page), read(page)]);

            write("Modules/APage.ts", "console.log('second')");
            await build({ ...silent });
            expect(existsSync(page + ".br")).toBe(false);
            expect(existsSync(page + ".gz")).toBe(false);
        });

        it("keeps the compressed files that are up to date", async () => {
            write("Modules/APage.ts", "console.log('first')");
            await build({ ...silent, compress });
            await build({ ...silent });
            expect(unpacked()).toEqual([read(page), read(page)]);
        });

        it("compresses again if a compressed file is older than the file", async () => {
            write("Modules/APage.ts", "console.log('first')");
            await build({ ...silent, compress });
            const old = new Date(Date.now() - 60_000);
            for (const ext of [".br", ".gz"]) {
                write(page + ext, "old");
                utimesSync(page + ext, old, old);
            }

            await build({ ...silent, compress });
            expect(unpacked()).toEqual([read(page), read(page)]);
        });

        it("uses the quality", async () => {
            write("Modules/APage.ts", Array.from({ length: 5000 }, (_, i) => `console.log("${(Math.sin(i) * 1e9 | 0).toString(36)}");`).join("\n"));
            const sizes = [];
            for (const quality of [1, 11]) {
                await build({ ...silent, clean: true, compress: { brotli: { quality } } });
                sizes.push(readFileSync(page + ".br").length);
                rmSync("wwwroot", { recursive: true });
            }
            expect(sizes[1]).toBeLessThan(sizes[0] * 0.95);
        });
    });

    describe("options", () => {
        it("accepts a package.json without a name", async () => {
            write("package.json", { private: true });
            write("Modules/APage.ts", "console.log(1)");
            await build({ ...silent });
            expect(existsSync("wwwroot/esm/Modules/APage.js")).toBe(true);
        });

        it("does not change the options of the caller", async () => {
            write("Modules/APage.ts", "console.log(1)");
            write("Modules/Common/bundles/x-bundle.ts", "console.log(1)");
            const opt = { ...silent, plugins: [], buildGlobalBundles: true, npmCopy: false };
            const globs = [...defaultEntryPointGlobs];
            await build(opt);
            await build(opt);
            expect(opt).toEqual({ ...silent, plugins: [], buildGlobalBundles: true, npmCopy: false });
            expect(defaultEntryPointGlobs).toEqual(globs);
        });

        it("uses the defaults for options that are undefined", async () => {
            write("Modules/APage.ts", "console.log(1)");
            await build({ ...silent, entryPoints: undefined, outdir: undefined, plugins: undefined, sourcemap: undefined });
            expect(filesIn("wwwroot/esm")).toEqual(["Modules/APage.js", "Modules/APage.js.map", "build.esm-manifest"]);
        });

        it("accepts an empty importAsGlobals", async () => {
            write("Modules/b.ts", "export const b = 'from b'");
            write("Modules/APage.ts", "import { b } from './b'; console.log(b)");
            await build({ ...silent, importAsGlobals: {} });
            expect(read("wwwroot/esm/Modules/APage.js")).toContain("from b");
        });

        it("uses npmCopy, compress, minify and sourcemap for the global bundles too", async () => {
            write("Modules/Common/bundles/x-bundle.ts", "const someName = 1; console.log(someName, someName)");
            write("node_modules/z/z.js", "z");
            write("appsettings.bundles.json", { ScriptBundling: { Bundles: { Lib: ["~/npm/z/z.js"] } } });
            await build({ ...silent, buildGlobalBundles: true, npmCopy: false, compress: { gzip: true }, minify: false, sourcemap: false });
            expect(existsSync("wwwroot/npm")).toBe(false);
            expect(filesIn("wwwroot/esm/bundles")).toEqual(["x-bundle.js", "x-bundle.js.gz"]);
            expect(read("wwwroot/esm/bundles/x-bundle.js")).toContain("someName");
        });

        it("prefers the options of the global bundles", async () => {
            write("Modules/Common/bundles/x-bundle.ts", "console.log(1)");
            await build({ ...silent, buildGlobalBundles: { sourcemap: true }, sourcemap: false });
            expect(filesIn("wwwroot/esm/bundles")).toEqual(["x-bundle.js", "x-bundle.js.map"]);
        });

        it("follows all the files that sergen.json extends", () => {
            write("Modules/X.ts");
            write("Modules/APage.ts");
            write("sergen.json", { Extends: "config/first.json" });
            write("config/first.json", { Extends: "second.json" });
            write("config/second.json", { TSBuild: { EntryPoints: ["+", "Modules/X.ts"] } });
            expect(esbuildOptions({}).entryPoints.map((x) => x.replace(/\\/g, "/")).sort()).toEqual(["Modules/APage.ts", "Modules/X.ts"]);
        });

        it("uses the default entry points if sergen.json extends a built-in configuration", () => {
            write("Modules/APage.ts");
            write("sergen.json", { Extends: "defaults@10.8.0" });
            expect(esbuildOptions({}).entryPoints).toHaveLength(1);
        });
    });

    describe("npmCopy", () => {
        it("deletes the minified file if the new version of the package doesn't have it", () => {
            write("node_modules/z/z.js", "v1");
            write("node_modules/z/z.min.js", "v1 min");
            npmCopy(["z/z.js"]);
            expect(filesIn("wwwroot/npm")).toEqual(["z/z.js", "z/z.min.js"]);

            rmSync("node_modules/z/z.min.js");
            write("node_modules/z/z.js", "v2");
            npmCopy(["z/z.js"]);
            expect(filesIn("wwwroot/npm")).toEqual(["z/z.js"]);
        });

        it("keeps a minified file that is not of the package", () => {
            write("node_modules/z/z.js", "v1");
            write("wwwroot/npm/z/z.min.js", "own");
            npmCopy(["z/z.js"]);
            npmCopy(["z/z.js"]);
            expect(read("wwwroot/npm/z/z.min.js")).toBe("own");
        });
    });

    describe("esm manifest", () => {
        async function manifestOf(entryPoints) {
            write("Modules/A/APage.ts", "import('../lazy').then(x => console.log(x))");
            write("Modules/B/index.ts", "console.log('b')");
            write("Modules/lazy.ts", "export const lazy = 1");
            await build({ ...silent, sourcemap: false, entryPoints });
            const { entries, files } = JSON.parse(read("wwwroot/esm/build.esm-manifest"));
            // every file here is needed by an entry point
            expect(Object.values(files).every((x) => x.length > 0)).toBe(true);
            return entries;
        }

        it.each([
            [["Modules/**/*Page.ts"], ["Modules/A/APage.js"]],
            [["./Modules/A/*.ts"], ["Modules/A/APage.js"]],
            [["Modules/**"], ["Modules/A/APage.js", "Modules/B/index.js", "Modules/lazy.js"]],
            [["./Modules/A/APage"], ["Modules/A/APage.js"]],
            [["./Modules/B"], ["Modules/B.js"]],
            [["Modules/A/APage.ts", "./Modules/B"], ["Modules/A/APage.js", "Modules/B.js"]],
            [{ "Modules/A/APage": "Modules/A/APage.ts" }, ["Modules/A/APage.js"]],
            [[{ in: "./Modules/A/APage", out: "Modules/A/APage" }], ["Modules/A/APage.js"]]
        ])("lists the entries of %o", async (entryPoints, expected) => {
            expect(await manifestOf(entryPoints)).toEqual(expected);
        });

        it("lists an entry point that is a package name next to others", async () => {
            write("node_modules/pkg/package.json", { name: "pkg", main: "main.js" });
            write("node_modules/pkg/main.js", "console.log('pkg')");
            expect(await manifestOf(["Modules/A/APage.ts", "pkg"])).toEqual(["Modules/A/APage.js", "pkg.js"]);
        });
    });
});
