import esbuild from "esbuild";
import { SourceMap } from "node:module";
import { describe, expect, it } from "vitest";
import { stripCommentLines, stripComments } from "../../../build/strip-comments.mjs";

async function build(contents, options) {
    const result = await esbuild.build({
        stdin: { contents, sourcefile: "src/test.ts", loader: "ts" },
        bundle: true,
        format: "esm",
        logLevel: "silent",
        outfile: "out/index.js",
        sourcemap: true,
        write: false,
        plugins: [stripComments()],
        ...options
    });
    return {
        code: result.outputFiles.find(x => x.path.endsWith(".js")).text,
        map: JSON.parse(result.outputFiles.find(x => x.path.endsWith(".map")).text)
    };
}

describe("stripCommentLines", () => {
    it("removes line and block comments that take up whole lines", () => {
        const { code, removed } = stripCommentLines("/**\n * Doc\n */\na();\n  // note\n  b(); // end\n/* one */\nc();");
        expect(code).toBe("a();\n  b(); // end\nc();");
        expect([...removed]).toEqual([0, 1, 2, 4, 6]);
    });

    it("keeps the comments that tools act on", () => {
        const code = [
            "// src/base/index.ts",
            "/*! legal */",
            "/** @license MIT */",
            "/* @__PURE__ */",
            "/* @vite-ignore */",
            "/* @__PURE__ */ a();",
            "//# sourceMappingURL=index.js.map"
        ].join("\n");
        expect(stripCommentLines(code).code).toBe(code);
    });
});

describe("stripComments", () => {
    const source = "/** Doc of a */\nexport function a() {\n    // first\n    return 1;\n}\n\n/**\n * Doc of b\n */\nexport function b() {\n    // second\n    return a() + 2;\n}\n";

    it("keeps the source map correct after removed lines", async () => {
        const { code, map } = await build(source);
        expect(code).not.toContain("Doc of");
        expect(code).not.toContain("first");

        const lines = code.split("\n");
        const sourceMap = new SourceMap(map);
        for (const text of ["function a()", "return 1;", "function b()", "return a() + 2;"]) {
            const line = lines.findIndex(x => x.includes(text));
            const entry = sourceMap.findEntry(line, lines[line].search(/\S/));
            expect(source.split("\n")[entry.originalLine]).toContain(text);
        }
    });

    it("fails instead of removing text that looks like a comment in a string", async () => {
        await expect(build("export const x = `\n// not a comment\n`;")).rejects.toThrow(/would change the code/);
    });

    it("fails if the output is not in memory", async () => {
        let onEnd;
        stripComments().setup({ onEnd: callback => onEnd = callback });
        await expect(onEnd({ errors: [] })).rejects.toThrow(/writeIfChanged/);
    });
});
