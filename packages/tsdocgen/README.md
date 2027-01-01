# tsdocgen

Generates Markdown API docs for a TypeScript package with the TypeScript 7 native API. It has the
same page layout as typedoc with `typedoc-plugin-markdown`, so the links to the docs stay valid.

```
tsdocgen src/index.ts --out ../docs/api --source-link-template "https://github.com/me/repo/blob/master/{path}"
```

See `tsdocgen --help` for the options. It removes the other Markdown files in the output folder.

The `doc` scripts of corelib, domwise and sleekgrid use it, which also write the commit of the source to
`source-commits.json` at the root of the docs repository. The docs site points the source links to that commit.

## How it works

- `index.ts` creates the program for the entry file, and writes the pages that change.
- `generator.ts` collects the exports of the entry and their members, then writes a page for each.
- `type-writer.ts` writes the types, from the source when they are written there, and from the checker when they are inferred.
- `comments.ts` parses the JSDoc comments. It doesn't use the JSDoc nodes of TypeScript, as these have the decorators in
  code blocks as tags.

## Differences from typedoc

- Inherited members are a list of links to the page of the type that declares them, instead of a copy of their docs in each
  type. A change in a base type only changes its own page.
- The members of a base type that is not exported are written on the pages of the types that extend it.
- Types are written as they are in the source, e.g. `keyof HTMLElementTagNameMap`, not the list of its values, and with
  their `null` and `undefined` even when the package is not compiled with `strict`.
- There is one source link per page, without the line, and one for each other file that the members come from.
- An implicit constructor is left out.

## Not done

- The type arguments of the base type are not applied, as the inherited members are only links.
- The object literals in inferred types are written inline.
