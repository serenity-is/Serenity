import * as corelib from "@serenity-is/corelib";
import { mockDynamicData, typeText } from "test-utils";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import pageInit from "../../../../Modules/Membership/Account/Login/LoginPage";
import { LoginForm } from "../../../../Modules/ServerTypes/Membership";
import { SignUpFormTexts } from "../../../../Modules/ServerTypes/Texts/SignUpFormTexts";

let calls: any[];
let location: { href: string };

beforeAll(() => {
    mockDynamicData();
});

beforeEach(() => {
    document.body.innerHTML = '<div id="LoginPanel"></div>';
    calls = [];
    // jsdom cannot navigate; capture the redirect target instead
    location = { href: "" };
    vi.spyOn(corelib, "getWindowLocation").mockReturnValue(location as any);
    vi.spyOn(corelib, "serviceCall").mockImplementation(((options: any) => {
        calls.push(options);
        return { then: () => void 0 } as any;
    }) as any);
});

afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
});

function getForm() {
    const input = document.querySelector('#LoginPanel input[id$="Username"]') as HTMLInputElement;
    const prefix = input.id.substring(0, input.id.length - "Username".length);
    return new LoginForm(prefix);
}

function loginButton() {
    return document.querySelector('#LoginPanel [id$="LoginButton"]') as HTMLElement;
}

describe("LoginPage", () => {
    it("renders and pre-fills the activated user", async () => {
        await pageInit({ activated: "john" });
        expect(getForm().Username.value).toBe("john");
    });

    it("sends the token of the activation link with the password", async () => {
        await pageInit({ activated: "john", activationToken: "act" });
        const form = getForm();
        expect(form.Username.value).toBe("john");
        expect(document.querySelector("#LoginPanel").textContent).toContain(SignUpFormTexts.ActivateWithPassword);
        typeText(form.Password, "secret");
        loginButton().click();
        expect(calls[0].request).toEqual({ Username: "john", Password: "secret", ActivationToken: "act" });
    });

    it("does not call the service when the form is invalid", async () => {
        await pageInit();
        loginButton().click();
        expect(calls.length).toBe(0);
    });

    it("calls the service on valid login and redirects on success", async () => {
        await pageInit();
        const form = getForm();
        typeText(form.Username, "john");
        typeText(form.Password, "secret");
        loginButton().click();
        expect(calls.length).toBe(1);
        expect(calls[0].url).toContain("Account/Login");
        expect(() => calls[0].onSuccess?.()).not.toThrow();
        expect(location.href).not.toBe("");
    });

    it("handles RedirectUserTo errors", async () => {
        await pageInit();
        const form = getForm();
        typeText(form.Username, "john");
        typeText(form.Password, "secret");
        loginButton().click();
        expect(() => calls[0].onError?.({ Error: { Code: "RedirectUserTo", Arguments: "/somewhere" } })).not.toThrow();
        expect(location.href).toBe("/somewhere");
    });

    it("notifies on message errors", async () => {
        const notify = vi.spyOn(corelib, "notifyError").mockImplementation(() => void 0);
        await pageInit();
        const form = getForm();
        typeText(form.Username, "john");
        typeText(form.Password, "secret");
        loginButton().click();
        calls[0].onError?.({ Error: { Message: "bad credentials" } });
        expect(notify).toHaveBeenCalled();
    });

    it("leaves other errors to the default message, also when the server can't be reached", async () => {
        const notify = vi.spyOn(corelib, "notifyError").mockImplementation(() => void 0);
        await pageInit();
        const form = getForm();
        typeText(form.Username, "john");
        typeText(form.Password, "secret");
        loginButton().click();
        expect(calls[0].onError?.({ Error: {} })).toBeFalsy();
        expect(calls[0].onError?.(null)).toBeFalsy();
        expect(notify).not.toHaveBeenCalled();
    });
});


