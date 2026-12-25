import { expect, it } from "vitest";
import { BigIntFormatter } from "./bigintformatter";

it("formats a large integer with an exponent", () => {
    expect(BigIntFormatter.formatBigInt(12345678901234567890n, "E2")).toBe(BigIntFormatter.formatBigInt(12300000000000000000n, "E2"));
    expect(BigIntFormatter.formatBigInt(12345678901234567890n, "E2")).toMatch(/^1\.23E\+0*19$/);
});
