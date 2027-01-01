import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

/**
 * Writes the commit that the docs are generated from to source-commits.json at the root of the docs repository.
 * The links in the docs point to the master branch, so that they don't change with every release, and the docs
 * site replaces the branch with this commit. Does nothing when the output is not in the docs repository.
 * The .NET API docs generator writes the same file.
 */
function writeSourceCommit(outputDir) {
    let docsRoot = resolve(outputDir);
    while (!existsSync(join(docsRoot, "SUMMARY.md"))) {
        const parent = dirname(docsRoot);
        if (parent === docsRoot)
            return;
        docsRoot = parent;
    }

    const file = join(docsRoot, "source-commits.json");
    const commits = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
    commits["serenity-is/Serenity"] = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    writeFileSync(file, JSON.stringify(commits, null, 2) + "\n");
}

/**
 * Keeps the first "Defined in" link of a page (the type itself), and the first link to any other file that
 * declares the type's own members, e.g. for an interface that is declared in several files. Inherited members
 * have no link, as the page of their base type has it. Links have no line numbers, as these change too often.
 */
export function load(app) {
    app.renderer.on("endPage", page => {
        const seen = new Set();
        // a section is the type itself, or one of its members with its signatures
        page.contents = page.contents?.split(/^(?=#{1,3} )/m).map(section => {
            const inherited = /^#+ Inherited from\r?$/m.test(section);
            return section.replace(/^Defined in: .*\r?\n(\r?\n)?/gm, text => {
                const link = text
                    .replace(/:\d+(?=\]\()/, "")
                    .replace(/#L\d+(?=\))/, "");
                const key = link.trim();
                if (seen.size && (inherited || seen.has(key) || !key.includes("](")))
                    return "";
                seen.add(key);
                return link;
            });
        }).join("");
    }, -1000);

    app.renderer.on("endRender", event => writeSourceCommit(event.outputDirectory));
}
