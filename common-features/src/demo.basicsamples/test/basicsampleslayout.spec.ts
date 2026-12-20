import { DataGrid } from "@serenity-is/corelib";
import { expect, it } from "vitest";

it("turns off saving the settings of the grids of the samples", async () => {
    DataGrid.defaultPersistenceStorage = window.localStorage;
    await import("../Modules/BasicSamplesLayout.mjs");
    expect(DataGrid.defaultPersistenceStorage).toBeNull();
});
