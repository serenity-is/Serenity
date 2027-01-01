import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseComment, replaceInlineLinks } from "../src/comments";
import { generate, writeDocs, writeSourceCommit } from "../src/index";
import { slug } from "../src/markdown";

const fixture = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "basic");

describe("parseComment", () => {
    it("separates the summary and the tags", () => {
        expect(parseComment("/**\n * Some text\n * in two lines.\n * @param a - First\n * @param [b=1] Second\n * @returns {string} The result\n */")).toEqual({
            summary: "Some text\nin two lines.",
            tags: [
                { name: "param", param: "a", text: "First" },
                { name: "param", param: "b", text: "Second" },
                { name: "returns", text: "The result" },
            ],
        });
    });

    it("finds the tags after a text in the same line, but not in code or an email address", () => {
        expect(parseComment("/** Gets it. @returns The `@param` of a@returns.com */")).toEqual({
            summary: "Gets it.",
            tags: [{ name: "returns", text: "The `@param` of a@returns.com" }],
        });
    });

    it("leaves the tags in code blocks as they are", () => {
        const comment = parseComment("/**\n * Text\n * ```ts\n * @decorator\n * class A { }\n * ```\n * @see B\n */");
        expect(comment.summary).toBe("Text\n```ts\n@decorator\nclass A { }\n```");
        expect(comment.tags).toEqual([{ name: "see", text: "B" }]);
    });

    it("replaces the links outside of the code", () => {
        expect(replaceInlineLinks("{@link A}, {@link B.c | text} and `{@link D}`", (target, label) => `<${target}:${label ?? ""}>`))
            .toBe("<A:>, <B.c:text> and `{@link D}`");
    });
});

describe("generate", () => {
    let pages: Map<string, string>;
    const warnings: string[] = [];
    beforeAll(() => {
        pages = generate({ entry: join(fixture, "src", "index.ts"), onWarning: (x) => warnings.push(x) });
    });

    it("has a page for each export, in the folders that typedoc uses", () => {
        expect([...pages.keys()].sort()).toEqual([
            "@sample/namespaces/Tools/README.md",
            "@sample/namespaces/Tools/functions/twice.md",
            "README.md",
            "classes/Base.md",
            "classes/Child.md",
            "classes/FastRunner.md",
            "classes/Inferred.md",
            "enumerations/Kind.md",
            "functions/destructured.md",
            "functions/findNode.md",
            "functions/inferred.md",
            "functions/makeBase.md",
            "functions/over.md",
            "functions/parse.md",
            "functions/written.md",
            "interfaces/Options.md",
            "interfaces/Picked.md",
            "interfaces/Runner.md",
            "type-aliases/Extended.md",
            "type-aliases/Names.md",
            "variables/KIND-1.md",
            "variables/Keys.md",
            "variables/Settings.md",
            "variables/parseText.md",
            "variables/kind.md",
        ].sort());
        expect(warnings).toEqual([]);
    });

    it("lists the exports in the README, with the other names of a type as references", () => {
        const readme = pages.get("README.md")!;
        expect(readme).toContain("# @sample/basic\n\nThe sample package, see [Child](classes/Child.md).");
        expect(readme).toContain("- [~~Names~~](type-aliases/Names.md)");
        expect(readme).toContain("### RenamedBase\n\nRenames and re-exports [Base](classes/Base.md)");
    });

    it("writes the inherited members as links", () => {
        const child = pages.get("classes/Child.md")!;
        expect(child).toContain("### own()");
        expect(child).not.toContain("### hidden");
        expect(child).toMatch(/## Inherited Members\n\nFrom \[`Base`\]\(Base\.md\): .*\[`options`\]\(Base\.md#options\)/);
        expect(child).toContain("#### Overrides\n\n[`Base`](Base.md).[`render`](Base.md#render)");
    });

    it("uses the comment of the base type for a member without one", () => {
        expect(pages.get("classes/Child.md")).toContain("Renders it, with [name](Base.md#name).");
        expect(pages.get("classes/Child.md")).toContain("Gets a longer value.\n\n##### Returns");
    });

    it("writes the members of a base type without a page, and leaves out private and internal ones", () => {
        const base = pages.get("classes/Base.md")!;
        expect(base).toContain("### hidden()");
        expect(base).toContain("> `protected` **name**: `string` = `\"base\"`");
        expect(base).not.toContain("secret");
        expect(base).not.toContain("internalMember");
    });

    it("writes the parameter properties and inferred types", () => {
        const base = pages.get("classes/Base.md")!;
        expect(base).toContain("> `readonly` **options**: [`Options`](../interfaces/Options.md)");
        expect(base).toContain("**value**(): `number`");
        expect(pages.get("functions/makeBase.md")).toContain("(): [`Base`](../classes/Base.md)");
        expect(pages.get("functions/findNode.md")).toContain("(): `HTMLAnchorElement` \\| `null`");
    });

    it("writes the tags of a function", () => {
        const parse = pages.get("functions/parse.md")!;
        expect(parse).toContain("> **parse**(`text`, `options?`): [`Options`](../interfaces/Options.md)");
        expect(parse).toContain("The text, see [Options.title](../interfaces/Options.md#title)");
        expect(parse).toContain("#### strict?\n\n`boolean`\n\nWhether it is strict");
        expect(parse).toContain("## Returns\n\n[`Options`](../interfaces/Options.md)\n\nThe options");
        expect(parse).toContain("## Throws\n\nWhen it is empty");
        expect(parse).toContain("## Example\n\n```ts\n@decorator\nparse(\"x\");\n```");
    });

    it("writes the tags with the same name under one heading", () => {
        expect(pages.get("functions/findNode.md")).toContain(
            "## Examples\n\n```ts\nfindNode()\n```\n\n```ts\nfindNode().href\n```\n\n## See\n\n[parse](parse.md)");
    });

    it("writes the type of this for a callback, but not in its signature", () => {
        const options = pages.get("interfaces/Options.md")!;
        expect(options).toContain("**onEnd**: (`value`) => `void`\n\nCalled at the end.\n\n#### Parameters\n\n" +
            "##### this\n\n[`Base`](../classes/Base.md)\n\n##### value");
        expect(options).toContain("Has no this.\n\n#### Returns");
    });

    it("describes the names that a parameter is destructured to", () => {
        expect(pages.get("functions/destructured.md")).toContain("#### first\n\n`string`\n\nThe first one");
    });

    it("lists the members of a base type that is an alias", () => {
        expect(pages.get("interfaces/Picked.md")).toContain("## Inherited Members\n\n" +
            "From `Pick`\\<[`Options`](Options.md), `\"title\"` \\| `\"size\"`\\>: [`size`](Options.md#size), [`title`](Options.md#title)");
    });

    it("writes the members of an object with as const as readonly", () => {
        expect(pages.get("variables/Keys.md")).toContain("> `readonly` **First**: `\"first\"`");
    });

    it("uses the docs of the parameters in the base type when the comment has none", () => {
        expect(pages.get("classes/FastRunner.md")).toMatch(/Runs it at once\.\n\n#### Parameters\n\n##### speed\n\n`number`\n\nHow fast/);
    });

    it("writes the parameters of a function that is returned", () => {
        expect(pages.get("functions/written.md")).toContain(
            "## Returns\n\n(`kind`) => `void`\n\n### Parameters\n\n#### kind\n\n[`Kind`](../enumerations/Kind.md)");
        expect(pages.get("functions/written.md")).toContain("### opt?\n\n`string` \\| `object`\n\n#### flag?\n\n`boolean`\n\nA flag.");
        expect(pages.get("functions/inferred.md")).toContain("## Example\n\n```ts\ninferred()`a ${1}`;\n```");
        expect(pages.get("functions/inferred.md")).toContain("(`target`, `other?`) => `void`\n\n### Parameters\n\n" +
            "#### target\n\n[`Options`](../interfaces/Options.md)\n\n#### other?\n\n`number`");
    });

    it("leaves out the implementation of an overloaded function", () => {
        const over = pages.get("functions/over.md")!;
        expect(over.match(/## Call Signature/g)).toHaveLength(2);
        expect(over).not.toContain("`any`");
        expect(over).toContain("Has overloads.");
    });

    it("writes interfaces, enums and aliases", () => {
        const options = pages.get("interfaces/Options.md")!;
        expect(options).toContain("# Interface: Options\\<T\\>");
        expect(options).toContain("> `optional` **title**: `string`\n");
        expect(options).toContain("### onChange()?");
        expect(options).toContain("##### width\n\n`number`\n\nIn pixels.");
        expect(pages.get("enumerations/Kind.md")).toContain("> **First**: `1`");
        expect(pages.get("type-aliases/Names.md")).toContain("> **Names** = `\"a\"` \\| `\"b\"` \\| keyof [`Options`](../interfaces/Options.md)");
    });

    it("links an inferred enum member to its enum", () => {
        expect(pages.get("classes/Inferred.md")).toContain("**kind**: [`Kind.First`](../enumerations/Kind.md#first)");
    });

    it("writes the members of an object that a variable or property is", () => {
        const settings = pages.get("variables/Settings.md")!;
        expect(settings).toContain("> `const` **Settings**: `object`");
        expect(settings).toContain("The path.");
        expect(settings).toContain("### get()\n\n> **get**(`key`): `number`\n\nGets a value.");
        expect(settings).toContain("> **kind**: [`Kind`](../enumerations/Kind.md)");
        expect(pages.get("classes/Inferred.md")).toContain("##### width\n\n`number`\n\nThe width.");
    });

    it("writes the members that an alias adds to another type", () => {
        const extended = pages.get("type-aliases/Extended.md")!;
        expect(extended).toContain("> **Extended** = [`Options`](../interfaces/Options.md) & `object`");
        expect(extended).toContain("### more?");
        expect(extended).toContain("More of it.");
    });

    it("writes the docs of a function that has another name", () => {
        const alias = pages.get("variables/parseText.md")!;
        expect(alias).toContain("# Variable: ~~parseText()~~");
        expect(alias).toContain("Another name of parse.\n\nParses a text.");
        expect(alias).toContain("### options?");
        expect(alias).toContain("## Returns\n\n[`Options`](../interfaces/Options.md)\n\nThe options");
        expect(alias).toContain("## Deprecated\n\nUse [parse](../functions/parse.md)");
    });

    it("finds the tags after a text, and the links to the members of variables and namespaces", () => {
        const inferred = pages.get("classes/Inferred.md")!;
        expect(inferred).toContain("Gets the size.\n\n#### Returns\n\n`number`\n\nThe size, see [Settings.path](../variables/Settings.md#path) " +
            "and [Tools.twice](../@sample/namespaces/Tools/functions/twice.md).");
        expect(inferred).toContain("### optional()?");
    });

    it("has no broken links", () => {
        const broken: string[] = [];
        for (const [page, content] of pages) {
            for (const [, target] of content.replace(/```[\s\S]*?```/g, "").matchAll(/\]\((?!https?:)([^)\s]+)\)/g)) {
                const [file, anchor] = target.split("#");
                const path = file ? posix.join(posix.dirname(page), file) : page;
                const anchors = [...(pages.get(path) ?? "").matchAll(/^#+ (.*)$/gm)].map((x) => slug(x[1]));
                if (!pages.has(path) || (anchor !== undefined && !anchors.includes(anchor))) {
                    broken.push(`${page}: ${target}`);
                }
            }
        }
        expect(broken).toEqual([]);
    });
});

describe("writeSourceCommit", () => {
    const folder = mkdtempSync(join(tmpdir(), "tsdocgen-"));
    afterAll(() => rmSync(folder, { recursive: true, force: true }));

    it("writes the commit to the root of the docs, and keeps the other repositories", () => {
        const file = join(folder, "source-commits.json");
        writeSourceCommit(join(folder, "api"), fixture);
        expect(existsSync(file)).toBe(false);

        writeFileSync(join(folder, "SUMMARY.md"), "");
        writeFileSync(file, '{ "other/repo": "1" }');
        writeSourceCommit(join(folder, "api"), fixture);
        expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
            "other/repo": "1",
            "serenity-is/Serenity": expect.stringMatching(/^[0-9a-f]{40}$/),
        });
    });
});

describe("writeDocs", () => {
    const folder = mkdtempSync(join(tmpdir(), "tsdocgen-"));
    afterAll(() => rmSync(folder, { recursive: true, force: true }));

    it("writes only the files that change, and removes the old pages", () => {
        writeFileSync(join(folder, "old.md"), "old");
        writeFileSync(join(folder, "other.txt"), "other");
        const pages = new Map([["a.md", "a"], ["b/c.md", "c"]]);

        expect(writeDocs(pages, folder)).toEqual({ written: 2, removed: 1 });
        expect(writeDocs(pages, folder)).toEqual({ written: 0, removed: 0 });
        expect(writeDocs(new Map([...pages, ["a.md", "changed"]]), folder)).toEqual({ written: 1, removed: 0 });
        expect(readFileSync(join(folder, "a.md"), "utf8")).toBe("changed");
        expect(readdirSync(folder).sort()).toEqual(["a.md", "b", "other.txt"]);
    });
});
