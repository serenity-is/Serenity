import { mockFetch, unmockFetch } from "test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { serverDialogAddonSource } from "../../Modules/DialogAddons/ServerDialogAddons";

afterEach(() => unmockFetch());

describe("serverDialogAddonSource", () => {
    it("asks the DialogAddon service for the addons of the entity type", async () => {
        const requests: any[] = [];
        mockFetch({
            "*": info => {
                requests.push({ url: info.url, body: JSON.parse((info.init as RequestInit)?.body as string) });
                return { Addons: [{ Key: "History", Placement: "tab" }] };
            }
        });

        const addons = await serverDialogAddonSource("Northwind.Order");
        expect(addons).toEqual([{ Key: "History", Placement: "tab" }]);
        expect(requests[0].url).toContain("Extensions/DialogAddon/List");
        expect(requests[0].body).toEqual({ EntityType: "Northwind.Order" });
    });

    it("gives no addons when the service fails", async () => {
        mockFetch({ "*": info => { info.status = 500; return { Error: { Message: "x" } }; } });
        expect(await serverDialogAddonSource("Northwind.Order")).toEqual([]);
    });
});
