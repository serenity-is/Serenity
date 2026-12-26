import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { API } from "typescript/sync";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { bundleDts, type DtsBundlerOptions } from "../src/index";

/** Packages that the sources of the tests import. */
const packages: Record<string, Record<string, string>> = {
    ext: { "index.d.ts": "export interface Foo { e: string }\nexport default class Def { d: string }\n" },
    ext2: { "index.d.ts": "export interface Foo { e2: string }\n" },
    deep: { "index.d.ts": 'export { Deep } from "./inner";\n', "inner.d.ts": "export interface Deep { d: Part }\nexport interface Part { p: number }\n" },
    equals: { "index.d.ts": "declare namespace Q { interface Opt { a: string } }\ndeclare function Q(): void;\nexport = Q;\n" },
    "@types/globals": { "index.d.ts": "interface FromGlobals { g: 1 }\n" }
};

describe("bundled syntax", () => {
    let dir: string;

    function write(file: string, content: string) {
        mkdirSync(dirname(join(dir, file)), { recursive: true });
        writeFileSync(join(dir, file), content);
    }

    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), "dtsbundler-syntax-"));
        for (const [name, files] of Object.entries(packages)) {
            write(`node_modules/${name}/package.json`, JSON.stringify({ name, version: "1.0.0", types: "index.d.ts" }));
            Object.entries(files).forEach(([file, content]) => write(`node_modules/${name}/${file}`, content));
        }
        write("tsconfig.json", JSON.stringify({
            compilerOptions: { target: "esnext", module: "esnext", moduleResolution: "bundler", strict: true, types: [], resolveJsonModule: true }
        }));
    });

    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    function bundle(files: Record<string, string>, options?: Partial<DtsBundlerOptions>) {
        Object.entries(files).forEach(([file, content]) => write(`src/${file}`, content));
        return bundleDts({ entry: join(dir, "src/index.ts"), ...options }).dts;
    }

    /** Compiles the code with the bundle, which is the module "./bundle". */
    function compile(dts: string, use = "") {
        write("out/bundle.d.ts", dts + "\n");
        write("out/use.ts", use + "\nexport {};\n");
        write("out/tsconfig.json", JSON.stringify({ extends: "../tsconfig.json", compilerOptions: { noEmit: true, skipLibCheck: false } }));
const api = new API({});
        try {
            const { options } = api.parseConfigFile(join(dir, "out/tsconfig.json"));
            const program = api.createProgram([join(dir, "out/use.ts")], options);
            return [...program.getSyntacticDiagnostics(), ...program.getSemanticDiagnostics()]
                .map((x) => `${x.fileName}: ${x.text}`).join("\n");
        }
        finally {
            api.close();
        }
    }

    // [name, sources, code that uses the bundle, texts that the bundle has]
    const cases: Array<[string, Record<string, string>, string, string[]]> = [
        ["a local import with another name", {
            "index.ts": 'import { Foo as Bar } from "./a"; export function f(): Bar { return null!; }',
            "a.ts": "export interface Foo { a: number }"
        }, 'import { f } from "./bundle"; const n: number = f().a;', ["f(): Foo;"]],
        ["an external import with another name", {
            "index.ts": 'import { Foo as Bar } from "ext"; export function f(): Bar { return null!; }'
        }, 'import { f } from "./bundle"; const s: string = f().e;', ["import { Foo } from 'ext';", "f(): Foo;"]],
        ["an external import whose name is also declared", {
            "index.ts": 'import { Foo as Bar } from "ext"; export class Foo { b?: Bar }'
        }, 'import { Foo } from "./bundle"; const s: string = new Foo().b!.e;', ["import { Foo as Bar } from 'ext';"]],
        ["an external import and an unrelated declaration with one name", {
            "index.ts": 'import { Foo } from "ext"; export { X } from "./a"; export function f(): Foo { return null!; }',
            "a.ts": "interface Foo { local: number } export interface X { f: Foo }"
        }, 'import { f, X } from "./bundle"; const s: string = f().e; const n: number = (null! as X).f.local;', ["Foo as Foo2"]],
        ["one name of two packages", {
            "index.ts": 'import { Foo } from "ext"; export { g } from "./a"; export function f(): Foo { return null!; }',
            "a.ts": 'import { Foo } from "ext2"; export function g(): Foo { return null!; }'
        }, 'import { f, g } from "./bundle"; const a: string = f().e; const b: string = g().e2;', []],
        ["an external default import", {
            "index.ts": 'import Def from "ext"; export function f(): Def { return null!; }'
        }, 'import { f } from "./bundle"; const s: string = f().d;', ["import Def from 'ext';"]],
        ["an external namespace import", {
            "index.ts": 'import * as E from "ext"; export function f(): E.Foo { return null!; }'
        }, 'import { f } from "./bundle"; const s: string = f().e;', ["import * as E from 'ext';", "f(): E.Foo;"]],
        ["an import of a module with export =", {
            "index.ts": 'import Q = require("equals"); export function f(): Q.Opt { return null!; }'
        }, 'import { f } from "./bundle"; const s: string = f().a;', ["import Q = require('equals');"]],
        ["a name that a package has from its own files", {
            "index.ts": 'import type { Deep } from "deep"; export function f(): Deep { return null!; }'
        }, 'import { f } from "./bundle"; const n: number = f().d.p;', ["import { Deep } from 'deep';"]],
        ["exports of a package", {
            "index.ts": 'export { Foo as Bar } from "ext"; export type { Foo } from "ext"; export { default } from "ext"; export { Deep } from "deep";'
        }, 'import Def, { Bar, Foo, Deep } from "./bundle"; const s: string = new Def().d; const f: Foo = null! as Bar;', []],
        ["all exports of a package", {
            "index.ts": 'export * from "./a"; export const x = 1;',
            "a.ts": 'export * from "ext"; export const y = 2;'
        }, 'import { Foo, x, y } from "./bundle"; const s: string = (null! as Foo).e;', ["export * from 'ext';"]],
        ["a name that comes from all exports of a package", {
            "index.ts": 'import { Foo } from "./a"; import * as all from "./a"; export function f(): Foo { return null!; } export function g(): all.Foo { return null!; }',
            "a.ts": 'export * from "ext"; export const y = 2;'
        }, 'import { f, g } from "./bundle"; const s: string = f().e + g().e;', ["import { Foo } from 'ext';"]],
        ["a package as a namespace", {
            "index.ts": 'export * as E from "ext";'
        }, 'import { E } from "./bundle"; const s: string = (null! as E.Foo).e;', []],
        ["a file as a namespace", {
            "index.ts": 'import * as ns from "./a"; export const y: typeof ns = ns; export { ns }; export function f(i: ns.I): ns.I { return i; }',
            "a.ts": 'export const x = 1; export interface I { a: number } export { Foo } from "ext"; export default class D { d = 1; }'
        }, 'import { ns, y, f } from "./bundle"; const n: number = y.x + f({ a: 1 }).a + new ns.default().d; const s: string = (null! as ns.Foo).e;', ["f(i: I): I;"]],
        ["namespaces that have members with one name", {
            "index.ts": 'export * as a from "./a"; export * as b from "./b";',
            "a.ts": "export interface I { a: number }",
            "b.ts": 'export interface I { b: string } export * as inner from "./a";'
        }, 'import { a, b } from "./bundle"; const n: number = (null! as a.I).a; const s: string = (null! as b.I).b; const m: number = (null! as b.inner.I).a;', []],
        ["a file that is imported dynamically", {
            "index.ts": 'export const load = () => import("./some-file");',
            "some-file.ts": "export default class A { x = 1; } export const v = 1;"
        }, 'import { load } from "./bundle"; load().then((m) => { const n: number = new m.default().x + m.v; });', ["typeof some_file"]],
        ["import types", {
            "index.ts": 'export function f(): import("./a").A { return null!; } export function g(): import("./a").G<import("./a").N.B> { return null!; } export let h: typeof import("./a").v;',
            "a.ts": "export interface A { a: 1 } export interface G<T> { g: T } export const v = 1; export namespace N { export interface B { b: number } }"
        }, 'import { f, g, h } from "./bundle"; const n: number = f().a + g().g.b + h;', ["f(): A;", "g(): G<N.B>;", "h: typeof v;"]],
        ["a default export", {
            "index.ts": "export default class Foo { a = 1; } export const x = 1;"
        }, 'import Foo, { x } from "./bundle"; const n: number = new Foo().a + x;', ["declare class Foo", "Foo as default"]],
        ["a default export without a name", {
            "index.ts": 'export { default } from "./a"; export { default as F } from "./b"; export { default as O } from "./c"; export const _default = "";',
            "a.ts": "export default class { a = 1; }",
            "b.ts": "export default function (a: string): string; export default function (a: number): number; export default function (a: any) { return a; }",
            "c.ts": "export default { o: 1 };"
        }, 'import D, { F, O, _default } from "./bundle"; const n: number = new D().a + F(1) + O.o; const s: string = F("") + _default;', []],
        ["an import of a default export", {
            "index.ts": 'import cfg, { T } from "./a"; export const c: T = cfg; export type C = typeof cfg;',
            "a.ts": "const config = { a: 1 }; export type T = { a: number }; export default config;"
        }, 'import { C } from "./bundle"; const n: number = (null! as C).a;', ["typeof config"]],
        ["exports whose declarations have one name", {
            "index.ts": 'export { T } from "./a"; export { T as T2 } from "./b"; export { U } from "./c";',
            "a.ts": "export interface T { a: number }",
            "b.ts": "export interface T { b: string }",
            "c.ts": "interface T2 { c: number } export interface U { t: T2 }"
        }, 'import { T, T2, U } from "./bundle"; const a: T = { a: 1 }; const b: T2 = { b: "" }; const c: U = { t: { c: 1 } };', []],
        ["a declaration with the name of a global that is used", {
            "index.ts": 'export { X } from "./a"; export function target(): Event { return null!; }',
            "a.ts": "interface Event { mine: number } export interface X { e: Event }"
        }, 'import { target, X } from "./bundle"; const t: EventTarget | null = target().target; const n: number = (null! as X).e.mine;', []],
        ["an export with the name of a global that is used", {
            "index.ts": 'export { Event } from "./a"; export function target(): globalThis.Event { return null!; } export * from "./b";',
            "a.ts": "export interface Event { mine: number }",
            "b.ts": "export function other(): Event { return null!; }"
        }, 'import { other, Event } from "./bundle"; const t: EventTarget | null = other().target; const n: number = (null! as Event).mine;', []],
        ["declare global with types of the file", {
            "index.ts": 'import "./a"; export const x = 1;',
            "a.ts": "interface Loc { a: number } declare global { interface Window { loc: Loc } }"
        }, 'import "./bundle"; const n: number = window.loc.a;', []],
        ["declare module with types of the file", {
            "index.ts": 'import type { Loc } from "./a"; import type { Foo } from "ext"; import "ext"; declare module "ext" { interface Foo { loc: Loc; me: Foo } } export const x = 1;',
            "a.ts": "export interface Loc { a: number }"
        }, 'import "./bundle"; import { Foo } from "ext"; const n: number = (null! as Foo).me.loc.a;', []],
        ["an alias in extends and implements", {
            "index.ts": 'import { Base as B } from "./a"; import * as m from "./a"; export class C extends B<string> { } export class D extends m.Base<number> implements m.I { }',
            "a.ts": "export class Base<T> { t?: T } export interface I { }"
        }, 'import { C, D } from "./bundle"; const s: string = new C().t!; const n: number = new D().t!;', []],
        ["a reference to types", {
            "index.ts": '/// <reference types="globals" preserve="true" />\nimport { Foo } from "ext"; export function f(): FromGlobals & Foo { return null!; }'
        }, 'import { f } from "./bundle"; const n: 1 = f().g;', ['/// <reference types="globals" />\n\nimport']]
    ];

    it.each(cases)("supports %s", (_name, files, use, texts) => {
        const dts = bundle(files);
        for (const text of texts) {
            expect(dts).toContain(text);
        }
        expect(compile(dts, use)).toBe("");
    });

    it("exports only the names that the entry exports", () => {
        const dts = bundle({
            "index.ts": 'export { foo as bar, a } from "./a";',
            "a.ts": "export function foo() { return 1; } export const a = 1, b = 2;"
        });
        expect(compile(dts, 'import { a, bar } from "./bundle"; const n: number = bar() + a;')).toBe("");
        expect(compile(dts, 'import { foo } from "./bundle";')).toContain("'foo'");
        expect(compile(dts, 'import { b } from "./bundle";')).toContain("'b'");
    });

    it("inlines all files of the packages in externalInlines", () => {
        const dts = bundle({ "index.ts": 'export { Deep } from "deep";' }, { externalInlines: ["deep"] });
        expect(dts).not.toContain("import");
        expect(compile(dts, 'import { Deep } from "./bundle"; const n: number = (null! as Deep).d.p;')).toBe("");
    });

    it("counts the positions right for a file with a byte order mark", () => {
        const dts = bundle({
            "index.ts": '\uFEFFimport { Foo as Bar } from "./a"; export function f(a: Bar): Array<Bar> { return [a]; }',
            "a.ts": "\uFEFFexport interface Foo { a: number }"
        });
        expect(dts).toContain("f(a: Foo): Array<Foo>;");
    });

    it("keeps what is only exported as a type a type", () => {
        const dts = bundle({
            "index.ts": 'export type * from "ext"; export type { A } from "./a"; import type { B } from "./a"; export { B }; export { C } from "./a"; ' +
                'export type { Def } from "./b"; export type { I } from "./a";',
            "a.ts": "export class A { a = 1 } export class B { b = 1 } export class C { c = 1 } export interface I { i: 1 }",
            "b.ts": 'export { default as Def } from "ext";'
        });
        expect(dts).toContain("export type * from 'ext';");
        expect(dts).toContain("export declare class C");
        expect(dts).toContain("export interface I");
        expect(compile(dts, 'import { A, B, C, Foo, Def, I } from "./bundle"; const a: A = null!, b: B = null!, f: Foo = null!, d: Def = null!, i: I = null!; new C();')).toBe("");
        for (const name of ["A", "B", "Def"])
            expect(compile(dts, `import { ${name} } from "./bundle"; new ${name}();`)).toContain("cannot be used as a value");
    });

    it("exports a package only as types if all of its exports are types", () => {
        const dts = bundle({ "index.ts": 'export type * from "./a"; export * from "./b";', "a.ts": 'export * from "ext"; export * from "ext2";', "b.ts": 'export * from "ext";' });
        expect(dts).toContain("export * from 'ext';");
        expect(dts).toContain("export type * from 'ext2';");
    });

    it("only looks for names that hide another one around a reference", () => {
        const dts = bundle({
            "index.ts": 'import { Foo as Bar } from "ext"; export interface Api { get(): Bar; set(Foo: string): void; map<Foo>(x: Foo): Foo; }'
        });
        expect(dts).toContain("get(): Foo;");
        expect(compile(dts, 'import { Api } from "./bundle"; const s: string = (null! as Api).get().e;')).toBe("");
    });

    it.each<[string, Record<string, string>, string, string]>([
        ["export =", { "index.ts": "class A { x = 1; } export = A;" }, "`export =` is not supported", "export = A;"],
        ["a JSON file", { "index.ts": 'import d from "./x.json"; export const y: typeof d = d;', "x.json": '{ "a": 1 }' },
            "A JSON file can't be included", "export declare const y: typeof d;"],
        ["an alias of a member of a namespace", {
            "index.ts": 'import { N } from "./a"; import B = N.B; export function f(): B { return null!; }',
            "a.ts": "export namespace N { export interface B { c: number } }"
        }, '"B" can\'t be included', "export declare function f(): B;"],
        ["a namespace with all exports of a package", { "index.ts": 'export * as ns from "./a";', "a.ts": 'export * from "ext";' },
            "can't be used as a namespace", 'export * as ns from "./a";'],
        ["a name that a type parameter hides", {
            "index.ts": 'import { Foo as Bar } from "./a"; export function f<Foo>(x: Foo): Bar { return null!; }',
            "a.ts": "export interface Foo { a: 1 }"
        }, '"Bar" is "Foo" in the bundle', "export declare function f<Foo>(x: Foo): Bar;"],
        ["a name that doesn't exist", { "index.ts": 'import { Nope } from "./a"; export function f(): Nope { return null!; }', "a.ts": "export const x = 1;" },
            'Can\'t find what "Nope" stands for', "export declare function f(): Nope;"]
    ])("fails for %s, and tells where it is", (_name, files, message, statement) => {
        let error = "";
        try {
            bundle(files);
        }
        catch (e) {
            error = (e as Error).message;
        }
        expect(error).toContain(message);
        expect(error).toMatch(/src\/index\.d\.ts \(line \d+\)/);
        expect(error).toContain(statement);
    });
});
