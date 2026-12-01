import { mockRowLookup } from "test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RoleCheckEditor } from "../../../Modules/Administration/UserRole/RoleCheckEditor";
import { RoleRow } from "../../../Modules/ServerTypes/Administration";

beforeEach(() => {
    mockRowLookup(RoleRow, [{ RoleId: 1, RoleName: "Admin" }, { RoleId: 2, RoleName: "Editor" }] as any);
});

afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

describe("RoleCheckEditor", () => {
    it("builds tree items from the role lookup and has no buttons", async () => {
        const editor = await new RoleCheckEditor({}).initAsync();
        expect(editor["getButtons"]()).toEqual([]);
        expect(editor["getTreeItems"]().map((x: any) => x.text)).toEqual(["Admin", "Editor"]);
        editor.destroy();
    });

    it("filters items by search text", async () => {
        const editor = await new RoleCheckEditor({}).initAsync();
        editor["searchText"] = "ADM";
        expect(editor["onViewFilter"]({ id: "1", text: "Admin" })).toBe(true);
        expect(editor["onViewFilter"]({ id: "2", text: "Editor" })).toBe(false);
        editor.destroy();
    });

    it("reacts to quick search input", async () => {
        const editor = await new RoleCheckEditor({}).initAsync();
        const input = editor.domNode.querySelector(".s-QuickSearchBar input") as HTMLInputElement;
        expect(input).toBeTruthy();
        // the search runs after the type delay
        vi.useFakeTimers();
        try {
            input.value = "Admin";
            input.dispatchEvent(new Event("input", { bubbles: true }));
            expect(editor["searchText"]).toBeUndefined();
            vi.advanceTimersByTime(500);
        }
        finally {
            vi.useRealTimers();
        }
        expect(editor["searchText"]).toBe("ADMIN");
        editor.destroy();
    });
});
