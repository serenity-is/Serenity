import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getScriptData, peekScriptData, reloadLookupAsync, scriptDataHooks, setScriptData } from "../../base";
import { reloadLookup } from "../../compat";
import { LookupEditor } from "./lookupeditor";

describe("LookupEditor when its lookup is reloaded", () => {
    const loads: string[] = [];
    let editors: LookupEditor[];

    beforeEach(() => {
        loads.length = 0;
        editors = [];
        scriptDataHooks.fetchScriptData = ((_: string, sync?: boolean) => {
            loads.push(sync ? "sync" : "async");
            const data = { Params: { idField: "ID", textField: "Name" }, Items: ["a", "b", "c"].map((x, i) => ({ ID: i, Name: x + loads.length })) };
            return sync ? data : Promise.resolve(data);
        }) as any;
    });

    afterEach(() => {
        editors.forEach(x => x.destroy());
        scriptDataHooks.fetchScriptData = undefined;
        setScriptData("Lookup.ReloadTest", undefined);
        document.body.replaceChildren();
    });

    const create = () => {
        const editor = new LookupEditor({ lookupKey: "ReloadTest", element: el => { document.body.append(el); } });
        editor.init();
        editors.push(editor);
        return editor;
    };
    const texts = () => editors.map(x => x.items.map(y => y.text).join());

    it("has each item once", async () => {
        create();
        create();
        await Promise.all(editors.map(x => x.initAsync()));
        loads.length = 0;
        reloadLookup("ReloadTest");
        expect(loads).toEqual(["sync"]);
        expect(texts()).toEqual(["a1,b1,c1", "a1,b1,c1"]);
    });

    it("keeps its items until the new ones are loaded, and doesn't load them itself", async () => {
        await create().initAsync();
        const before = texts();
        loads.length = 0;
        const reloading = reloadLookupAsync("ReloadTest");
        expect(texts()).toEqual(before);
        await reloading;
        expect(loads).toEqual(["async"]);
        expect(texts()).toEqual(["a1,b1,c1"]);
    });
});

describe("getScriptData", () => {
    it("returns the newer data when it is reloaded while an older one is loading", async () => {
        const answers: ((id: string) => void)[] = [];
        vi.stubGlobal("fetch", () => new Promise(resolve => answers.push(id => resolve({ ok: true, json: async () => ({ id }) }))));
        try {
            const older = getScriptData("RemoteData.RaceTest");
            const newer = getScriptData("RemoteData.RaceTest", true);
            answers[1]("new");
            expect(await newer).toEqual({ id: "new" });
            answers[0]("old");
            expect(await older).toEqual({ id: "new" });
            expect(peekScriptData("RemoteData.RaceTest")).toEqual({ id: "new" });
            expect(answers.length).toBe(2);
        }
        finally {
            vi.unstubAllGlobals();
            setScriptData("RemoteData.RaceTest", undefined);
        }
    });
});
