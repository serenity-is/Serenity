import * as corelib from "@serenity-is/corelib";
import { mockFetch, unmockFetch } from "test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import pageInit from "../../../Modules/Membership/PasswordActions/SetPasswordPage";

beforeEach(() => {
    document.body.innerHTML = '<div id="PanelDiv"></div>';
    mockFetch({ "*": () => ({}) });
});

afterEach(() => {
    document.body.innerHTML = "";
    unmockFetch();
    vi.restoreAllMocks();
});

describe("SetPasswordPage", () => {
    it("renders the set password form", async () => {
        await pageInit();
        const panelDiv = document.getElementById("PanelDiv");
        expect(panelDiv.querySelector(".s-container-tight > .s-Panel > h5")).toBeTruthy();
        // in the middle of the page, as tall as its content, not stretched to the height of the page
        expect(panelDiv.classList.contains("align-items-center")).toBe(true);
        expect(panelDiv.querySelector("form")).toBeTruthy();
        expect(panelDiv.querySelector("button")).toBeTruthy();
    });

    it("renders the elevate message when reason is elevate", async () => {
        corelib.getWindowHistory().pushState({}, "", "?reason=elevate");
        await pageInit();
        const panelDiv = document.getElementById("PanelDiv");
        expect(panelDiv.querySelector("p")).toBeTruthy();
        corelib.getWindowHistory().pushState({}, "", "/");
    });

    it("submits the send reset password request", async () => {
        await pageInit();
        const serviceCall = vi.spyOn(corelib, "serviceCall").mockImplementation((opt: any) => {
            opt.onSuccess?.({});
            return { then: () => { } } as any;
        });
        vi.spyOn(corelib, "informationDialog").mockReturnValue({} as any);
        (document.querySelector("button") as HTMLElement).click();
        expect(serviceCall).toHaveBeenCalledTimes(1);
        expect((serviceCall.mock.calls[0][0] as any).url).toContain("Account/SendResetPassword");
    });

    it("shows the demo link when provided", async () => {
        await pageInit();
        const serviceCall = vi.spyOn(corelib, "serviceCall").mockImplementation((opt: any) => {
            opt.onSuccess?.({ DemoLink: "~/Account/ResetPassword?token=x" });
            return { then: () => { } } as any;
        });
        const infoSpy = vi.spyOn(corelib, "informationDialog").mockReturnValue({} as any);
        (document.querySelector("button") as HTMLElement).click();
        expect(serviceCall).toHaveBeenCalled();
        expect(infoSpy).toHaveBeenCalled();
    });
});

