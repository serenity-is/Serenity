import { beforeAll, expect, it, vi } from "vitest";

const shown = vi.fn();

beforeAll(() => { window.alert = shown; });

it.each([1, 2])("keeps the mock that is set for all tests of a file", n => {
    window.alert("Message " + n);
    expect(shown).toHaveBeenLastCalledWith("Message " + n);
});
