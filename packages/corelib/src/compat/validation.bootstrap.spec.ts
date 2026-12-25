// with the real Bootstrap, as this is about what it leaves on the input
import bootstrapLib from "../../../assets/node_modules/bootstrap/dist/js/bootstrap.bundle.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Tooltip, Validator } from "../base";
import { validateOptions } from "./validation";

beforeEach(() => {
    (globalThis as any).bootstrap = bootstrapLib;
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as any).bootstrap;
    document.body.replaceChildren();
});

it("the message of a failed save doesn't stay as the title of the input, also when it fails again", () => {
    const form = document.body.appendChild(document.createElement("form"));
    const input = form.appendChild(document.createElement("input"));
    input.name = "a";
    input.required = true;
    const validator = new Validator(form, validateOptions({}));
    const save = () => form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));

    save();
    expect(Tooltip.getInstance(input)).toBeTruthy();
    vi.advanceTimersByTime(3000);
    save();
    // the first one's time is over
    vi.advanceTimersByTime(3000);
    expect(Tooltip.getInstance(input)).toBeTruthy();
    vi.advanceTimersByTime(3000);
    expect(Tooltip.getInstance(input)).toBeNull();
    expect(input.getAttribute("aria-label")).toBeNull();
    expect(input.getAttribute("title")).toBeNull();
    validator.destroy();
});
