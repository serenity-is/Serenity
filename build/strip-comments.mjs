// esbuild can only remove comments together with the whitespace, so this removes the comments that take up
// whole lines from its output. The build scripts of corelib, domwise and sleekgrid use it.

// license comments, the ones that tools act on, and the file names that esbuild writes, e.g. // src/base/index.ts
const keep = /[@#]__|@license|@preserve|^\s*\/\*!|@vite-ignore|webpack|[@#] source(Mapping)?URL|^\/\/ (\.{1,2}\/|src\/|node_modules\/|[\w-]+:)/;

/** Returns the code without its comment lines, and the zero based indexes of the lines removed */
export function stripCommentLines(code) {
    const lines = code.split("\n"), out = [], removed = new Set();
    for (let i = 0; i < lines.length; i++) {
        let end = -1;
        if (/^\s*\/\//.test(lines[i]))
            end = i;
        else if (/^\s*\/\*/.test(lines[i])) {
            for (end = i; end < lines.length && !lines[end].includes("*/"); end++);
            // code after the comment on the same line, e.g. /* @__PURE__ */ x()
            if (end >= lines.length || !/\*\/\s*$/.test(lines[end])) end = -1;
        }
        if (end >= 0 && !keep.test(lines.slice(i, end + 1).join("\n"))) {
            for (; i <= end; i++) removed.add(i);
            i--;
            continue;
        }
        out.push(lines[i]);
    }
    return { code: out.join("\n"), removed };
}

const digits = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function decode(segment) {
    const values = [];
    for (let i = 0, value = 0, shift = 0; i < segment.length; i++) {
        const digit = digits.indexOf(segment[i]);
        value += (digit & 31) << shift;
        shift += 5;
        if (!(digit & 32)) {
            values.push(value & 1 ? -(value >> 1) : value >> 1);
            value = shift = 0;
        }
    }
    return values;
}

function encode(values) {
    return values.map(x => {
        let value = x < 0 ? (-x << 1) | 1 : x << 1, s = "";
        do {
            const digit = value & 31;
            value >>= 5;
            s += digits[value ? digit | 32 : digit];
        } while (value);
        return s;
    }).join("");
}

/**
 * Removes lines from the mappings of a source map. The source positions in it are relative to the previous
 * entry, also across lines, so the offsets of the removed entries are added to the next entry that is kept.
 */
export function removeMapLines(mappings, removed) {
    const carry = [0, 0, 0, 0, 0];
    const kept = [];
    mappings.split(";").forEach((line, i) => {
        const segments = line ? line.split(",") : [];
        if (removed.has(i)) {
            for (const segment of segments)
                decode(segment).forEach((x, k) => { if (k) carry[k] += x; });
            return;
        }
        kept.push(segments.map(segment => {
            if (!carry.some(x => x)) return segment;
            return encode(decode(segment).map((x, k) => {
                if (k) { x += carry[k]; carry[k] = 0; }
                return x;
            }));
        }).join(","));
    });
    return kept.join(";");
}

/** esbuild plugin that removes comment lines. It only changes the output in memory, so put it before writeIfChanged(). */
export function stripComments() {
    return {
        name: "strip-comments",
        setup(build) {
            // the code without any comments and whitespace, to check that nothing else is removed
            const bare = async code => (await build.esbuild.transform(code, {
                legalComments: "none",
                minifyWhitespace: true,
                target: "esnext"
            })).code;

            build.onEnd(async result => {
                if (result.errors.length)
                    return;

                if (!result.outputFiles)
                    throw new Error("strip-comments needs the output in memory, add writeIfChanged() after it");

                for (const file of result.outputFiles) {
                    if (!file.path.endsWith(".js"))
                        continue;

                    const { code, removed } = stripCommentLines(file.text);
                    if (!removed.size)
                        continue;

                    const [before, after] = await Promise.all([bare(file.text), bare(code)]);
                    if (before !== after)
                        throw new Error(`strip-comments would change the code in ${file.path}`);

                    const map = result.outputFiles.find(x => x.path === file.path + ".map");
                    if (map) {
                        const json = JSON.parse(map.text);
                        json.mappings = removeMapLines(json.mappings, removed);
                        map.contents = Buffer.from(JSON.stringify(json, null, 2) + "\n");
                    }
                    file.contents = Buffer.from(code);
                }
            });
        }
    };
}
