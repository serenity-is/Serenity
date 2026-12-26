import { addLocalText, registerEnum } from "@serenity-is/corelib";
import { beforeEach, describe, expect, it } from "vitest";
import { EnumSelectFormatter } from "../../Modules/Formatters/EnumSelectFormatter";

enum TestEnum {
    Value1 = 1,
    Value2 = 2
}

const TestStringEnum = { Charts: "charts", Tables: "tables" } as const;

describe("EnumSelectFormatter", () => {
    beforeEach(() => {
        registerEnum(TestEnum, "My.TestEnum", "TestEnum");
        registerEnum(TestStringEnum, "My.TestStringEnum", "TestStringEnum");
    });

    it("has allowClear true by default", () => {
        const formatter = new EnumSelectFormatter();
        expect(formatter.allowClear).toBe(true);
        expect(formatter.props.allowClear).toBe(true);
    });

    it("renders an option for each enum value and marks selected", () => {
        const select = new EnumSelectFormatter({ enumKey: "TestEnum" }).format({ value: 2 } as any) as HTMLElement;
        expect(select.tagName).toBe("SELECT");
        const options = Array.from(select.querySelectorAll("option"));
        expect(options.length).toBe(3);
        expect(options[0].value).toBe("");
        expect(options[1].value).toBe("1");
        expect(options[2].value).toBe("2");
        expect(options[2].selected).toBe(true);
    });

    it("renders an option for each string enum value in declaration order and marks selected", () => {
        const select = new EnumSelectFormatter({ enumKey: "TestStringEnum" }).format({ value: "tables" } as any) as HTMLElement;
        const options = Array.from(select.querySelectorAll("option"));
        expect(options.map(x => x.value)).toStrictEqual(["", "charts", "tables"]);
        expect(options.map(x => x.textContent)).toStrictEqual([options[0].textContent, "Charts", "Tables"]);
        expect(options.map(x => x.selected)).toStrictEqual([false, false, true]);
    });

    it("uses the member text keys and texts of the enum", () => {
        const KeyedEnum = { Draft: "draft", Final: "final", Other: "other" } as const;
        registerEnum(KeyedEnum, "My.KeyedEnum", {
            enumKey: "KeyedEnum",
            enumTextKeys: { draft: "My.Draft.Key", other: "" },
            enumTexts: { other: "Something Else" }
        });
        addLocalText({ "My.Draft.Key": "Taslak", "Enums.KeyedEnum.Final": "Son" });
        const select = new EnumSelectFormatter({ enumKey: "KeyedEnum", allowClear: false }).format({ value: "final" } as any) as HTMLElement;
        const options = Array.from(select.querySelectorAll("option"));
        expect(options.map(x => x.textContent)).toStrictEqual(["Taslak", "Son", "Something Else"]);
    });

    it("shows the text of the empty item as it is", () => {
        const select = new EnumSelectFormatter({ enumKey: "TestEnum", emptyItemText: "R&D <none>" }).format({ value: 1 } as any) as HTMLElement;
        expect(select.querySelector("option").textContent).toBe("R&D <none>");
    });

    it("omits clear option when allowClear is false", () => {
        const select = new EnumSelectFormatter({ enumKey: "TestEnum", allowClear: false }).format({ value: 1 } as any) as HTMLElement;
        const options = Array.from(select.querySelectorAll("option"));
        expect(options.length).toBe(2);
        expect(options[0].value).toBe("1");
    });

    it("uses custom empty item text", () => {
        const select = new EnumSelectFormatter({ enumKey: "TestEnum", emptyItemText: "Pick" }).format({ value: 1 } as any) as HTMLElement;
        expect(select.querySelector("option").textContent).toBe("Pick");
    });

    it("supports property accessors", () => {
        const formatter = new EnumSelectFormatter();
        formatter.enumKey = "TestEnum";
        formatter.allowClear = false;
        formatter.emptyItemText = "Choose";
        expect(formatter.enumKey).toBe("TestEnum");
        expect(formatter.allowClear).toBe(false);
        expect(formatter.emptyItemText).toBe("Choose");
    });

    it("throws when enum key is not specified", () => {
        expect(() => new EnumSelectFormatter().format({ value: 1 } as any)).toThrow();
    });
});
