import { describe, expect, it, vi } from "vitest";
import { Segmented, setSegmentedCount } from "./segmented";

describe("Segmented", () => {
    it("renders radio buttons with labels that look like buttons, the one with the value on", () => {
        const onChange = vi.fn();
        const el = Segmented({
            name: "status", label: "Status", value: "on", onChange, size: "sm", class: "extra",
            items: [
                { value: "all", text: "All", count: 24 },
                { value: "on", text: "On", icon: "fa fa-check", count: 0, countColor: "success" },
                { value: "off", text: "Off", disabled: true },
                { value: "x", hint: "Others", icon: "fa fa-star" }]
        });
        document.body.append(el);
        try {
            expect(el.className).toBe("btn-group s-segmented btn-group-sm extra");
            expect(el.getAttribute("role")).toBe("radiogroup");
            expect(el.getAttribute("aria-label")).toBe("Status");
            const inputs = Array.from(el.querySelectorAll<HTMLInputElement>("input.btn-check"));
            expect(inputs.map(x => x.id)).toEqual(["status_all", "status_on", "status_off", "status_x"]);
            expect(inputs.map(x => x.checked)).toEqual([false, true, false, false]);
            expect(inputs[2].disabled).toBe(true);
            expect(inputs[3].getAttribute("aria-label")).toBe("Others");
            expect(el.querySelector("label[for=status_on] i").className).toBe("fa fa-check");
            expect(el.querySelector("label[for=status_all] .s-segmented-count").textContent).toBe("24");
            expect(el.querySelector("label[for=status_all] .s-segmented-count").className).not.toContain("text-bg-");
            // a count of zero is shown
            expect(el.querySelector("label[for=status_on] .s-segmented-count").className).toContain("text-bg-success");
            expect(el.querySelector("label[for=status_off] .s-segmented-count")).toBeNull();

            inputs[0].click();
            expect(onChange).toHaveBeenCalledWith("all", expect.anything());
        }
        finally {
            el.remove();
        }
    });

    it("sets and removes the count of an item later", () => {
        const el = Segmented({ name: "s2", items: [{ value: "a", text: "A" }] });
        const label = el.querySelector("label");
        setSegmentedCount(label, 5, "danger");
        expect(label.querySelector(".s-segmented-count").textContent).toBe("5");
        expect(label.querySelector(".s-segmented-count").className).toContain("text-bg-danger");
        setSegmentedCount(label, 7);
        expect(label.querySelectorAll(".s-segmented-count").length).toBe(1);
        expect(label.querySelector(".s-segmented-count").className).not.toContain("text-bg-");
        setSegmentedCount(label, null);
        expect(label.querySelector(".s-segmented-count")).toBeNull();
    });
});
