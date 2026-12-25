import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Fluent, PropertyItem, TranslationConfig } from "../../base";
import { PropertyGridMode } from "../widgets/propertygrid";
import { EntityLocalizer, EntityLocalizerOptions } from "./entitylocalizer";
// Import StringEditor to register it in the editor registry, needed by PropertyGrid
import "../editors/stringeditor";

function createMockOptions(overrides?: Partial<EntityLocalizerOptions>): EntityLocalizerOptions {
    const pgDiv = document.createElement("div");
    const button = document.createElement("button");
    const fluentButton = Fluent(button);

    return {
        byId: vi.fn((id: string) => Fluent(document.createElement("input"))),
        idPrefix: "Test_",
        isNew: vi.fn(() => true),
        getButton: vi.fn(() => fluentButton),
        getEntity: vi.fn(() => ({})),
        getLanguages: vi.fn(() => []),
        getPropertyGrid: vi.fn(() => Fluent(pgDiv)),
        getToolButtons: vi.fn(() => []),
        pgOptions: {
            idPrefix: "Test_",
            items: [],
            mode: 0 as any,
            localTextPrefix: "Forms.Test."
        },
        retrieveLocalizations: vi.fn(async () => ({})),
        validateForm: vi.fn(() => true),
        ...overrides
    };
}

describe("EntityLocalizer", () => {
    beforeEach(() => {
        document.body.innerHTML = "";
    });

    afterEach(() => {
        document.body.innerHTML = "";
    });

    describe("constructor", () => {
        it("creates instance without localization grid when no localizable items", () => {
            const opt = createMockOptions();
            const localizer = new EntityLocalizer(opt);
            expect(localizer).toBeInstanceOf(EntityLocalizer);
            expect(localizer.isEnabled()).toBe(false);
        });

        it("creates instance with localization grid when localizable items exist", () => {
            const pgDiv = document.createElement("div");
            pgDiv.id = "pg";

            const items: PropertyItem[] = [
                { name: "Name", title: "Name", localizable: true },
                { name: "Description", title: "Description" }
            ];

            const opt = createMockOptions({
                getPropertyGrid: vi.fn(() => Fluent(pgDiv)),
                pgOptions: {
                    idPrefix: "Test_",
                    items,
                    mode: 0 as any,
                    localTextPrefix: "Forms.Test."
                }
            });

            const localizer = new EntityLocalizer(opt);
            expect(localizer.isEnabled()).toBe(true);
        });

        it("does not create grid when pgDiv has no node", () => {
            const opt = createMockOptions({
                getPropertyGrid: vi.fn(() => null as any)
            });
            const localizer = new EntityLocalizer(opt);
            expect(localizer.isEnabled()).toBe(false);
        });

        it("does not create grid when no items have localizable flag", () => {
            const pgDiv = document.createElement("div");
            const items: PropertyItem[] = [
                { name: "Name", title: "Name" },
                { name: "Description", title: "Description" }
            ];

            const opt = createMockOptions({
                getPropertyGrid: vi.fn(() => Fluent(pgDiv)),
                pgOptions: {
                    idPrefix: "Test_",
                    items,
                    mode: 0 as any,
                    localTextPrefix: "Forms.Test."
                }
            });

            const localizer = new EntityLocalizer(opt);
            expect(localizer.isEnabled()).toBe(false);
        });

        it("handles languages list and creates target language selector", () => {
            const pgDiv = document.createElement("div");

            const items: PropertyItem[] = [
                { name: "Name", title: "Name", localizable: true }
            ];

            const opt = createMockOptions({
                getPropertyGrid: vi.fn(() => Fluent(pgDiv)),
                getLanguages: vi.fn(() => [{ id: "en", text: "English" }, { id: "tr", text: "Turkish" }]),
                pgOptions: {
                    idPrefix: "Test_",
                    items,
                    mode: 0 as any,
                    localTextPrefix: "Forms.Test."
                }
            });

            const localizer = new EntityLocalizer(opt);
            expect(localizer.isEnabled()).toBe(true);
        });
    });

    describe("mapSourceItem", () => {
        it("skips items mapped to localizable false", () => {
            const pgDiv = document.createElement("div");
            const items: PropertyItem[] = [
                { name: "Name", title: "Name", localizable: true }
            ];
            const opt = createMockOptions({
                getPropertyGrid: vi.fn(() => Fluent(pgDiv)),
                getLanguages: vi.fn(() => [{ id: "en", text: "English" }]),
                mapSourceItem: vi.fn(item => ({ ...item, localizable: false })),
                pgOptions: { idPrefix: "Test_", items, mode: 0 as any, localTextPrefix: "Forms.Test." }
            });
            const localizer = new EntityLocalizer(opt);
            expect(localizer.isEnabled()).toBe(false);
        });

        it("uses the mapped item, without forcing insertable/updatable", () => {
            const pgDiv = document.createElement("div");
            const items: PropertyItem[] = [
                { name: "Name", title: "Name", localizable: true, updatable: true }
            ];
            const opt = createMockOptions({
                getPropertyGrid: vi.fn(() => Fluent(pgDiv)),
                getLanguages: vi.fn(() => [{ id: "en", text: "English" }]),
                mapSourceItem: item => ({ ...item, updatable: false, updatePermission: "Translation" }),
                pgOptions: { idPrefix: "Test_", items, mode: 0 as any, localTextPrefix: "Forms.Test." }
            });
            const localizer = new EntityLocalizer(opt);
            expect(localizer.isEnabled()).toBe(true);
            const langItem = opt.pgOptions.items.find(x => x.name === "en$Name");
            expect(langItem).toBeDefined();
            expect(langItem!.updatable).toBe(false);
            expect(langItem!.updatePermission).toBe("Translation");
        });

        it("defaults to the item as is", () => {
            const pgDiv = document.createElement("div");
            const items: PropertyItem[] = [{ name: "Name", title: "Name", localizable: true }];
            const opt = createMockOptions({
                getPropertyGrid: vi.fn(() => Fluent(pgDiv)),
                getLanguages: vi.fn(() => [{ id: "en", text: "English" }]),
                pgOptions: { idPrefix: "Test_", items, mode: 0 as any, localTextPrefix: "Forms.Test." }
            });
            const localizer = new EntityLocalizer(opt);
            const item = { name: "X", localizable: true } as PropertyItem;
            expect((localizer as any).mapSourceItem(item)).toBe(item);
        });
    });

    describe("setMode", () => {
        function createEnabledLocalizer() {
            const pgDiv = document.createElement("div");
            const items: PropertyItem[] = [{ name: "Name", title: "Name", localizable: true }];
            const opt = createMockOptions({
                getPropertyGrid: vi.fn(() => Fluent(pgDiv)),
                getLanguages: vi.fn(() => [{ id: "en", text: "English" }]),
                pgOptions: { idPrefix: "Test_", items, mode: 0 as any, localTextPrefix: "Forms.Test." }
            });
            return new EntityLocalizer(opt);
        }

        it("applies the given mode to the localization grid", () => {
            const localizer = createEnabledLocalizer();
            const setModeSpy = vi.fn();
            localizer["grid"] = { set_mode: setModeSpy, save: vi.fn(), load: vi.fn(), enumerateItems: vi.fn(), destroy: vi.fn() } as any;
            localizer.setMode(PropertyGridMode.update);
            expect(setModeSpy).toHaveBeenCalledWith(PropertyGridMode.update);
        });

        it("does nothing when there is no grid", () => {
            const opt = createMockOptions();
            const localizer = new EntityLocalizer(opt);
            expect(() => localizer.setMode(PropertyGridMode.insert)).not.toThrow();
        });
    });

    describe("destroy", () => {
        it("destroys the grid and sets to null", () => {
            const pgDiv = document.createElement("div");
            const items: PropertyItem[] = [
                { name: "Name", title: "Name", localizable: true }
            ];

            const opt = createMockOptions({
                getPropertyGrid: vi.fn(() => Fluent(pgDiv)),
                getLanguages: vi.fn(() => [{ id: "en", text: "English" }]),
                pgOptions: {
                    idPrefix: "Test_",
                    items,
                    mode: 0 as any,
                    localTextPrefix: "Forms.Test."
                }
            });

            const localizer = new EntityLocalizer(opt);
            const destroySpy = vi.fn();
            localizer["grid"] = { destroy: destroySpy } as any;

            localizer.destroy();
            expect(destroySpy).toHaveBeenCalled();
            expect(localizer["grid"]).toBeNull();
        });
    });

    describe("clearValue", () => {
        it("clears pending and last values", () => {
            const opt = createMockOptions();
            const localizer = new EntityLocalizer(opt);
            localizer["pendingValue"] = { some: "value" };
            localizer["lastValue"] = { some: "value" };

            localizer.clearValue();
            expect(localizer["pendingValue"]).toBeNull();
            expect(localizer["lastValue"]).toBeNull();
        });
    });

    describe("isEnabled", () => {
        it("returns false when grid is not initialized", () => {
            const opt = createMockOptions();
            const localizer = new EntityLocalizer(opt);
            expect(localizer.isEnabled()).toBe(false);
        });
    });

    describe("buttonClick", () => {
        it("handles click when not in localization mode", () => {
            const pgDiv = document.createElement("div");
            const button = document.createElement("button");

            const items: PropertyItem[] = [
                { name: "Name", title: "Name", localizable: true }
            ];

            const opt = createMockOptions({
                getPropertyGrid: vi.fn(() => Fluent(pgDiv)),
                getButton: vi.fn(() => Fluent(button)),
                getLanguages: vi.fn(() => []),
                pgOptions: {
                    idPrefix: "Test_",
                    items,
                    mode: 0 as any,
                    localTextPrefix: "Forms.Test."
                }
            });

            const localizer = new EntityLocalizer(opt);
            // Should not throw
            expect(() => localizer.buttonClick()).not.toThrow();
        });

        it("returns early when validateForm fails in localization mode", () => {
            const pgDiv = document.createElement("div");
            const button = document.createElement("button");
            button.classList.add("pressed"); // Already in localization mode

            const items: PropertyItem[] = [
                { name: "Name", title: "Name", localizable: true }
            ];

            const opt = createMockOptions({
                getPropertyGrid: vi.fn(() => Fluent(pgDiv)),
                getButton: vi.fn(() => Fluent(button)),
                getLanguages: vi.fn(() => []),
                pgOptions: {
                    idPrefix: "Test_",
                    items,
                    mode: 0 as any,
                    localTextPrefix: "Forms.Test."
                },
                validateForm: vi.fn(() => false)
            });

            const localizer = new EntityLocalizer(opt);
            expect(() => localizer.buttonClick()).not.toThrow();
        });
    });

    describe("editSaveRequest", () => {
        it("adds localizations when pendingValue is set", () => {
            const opt = createMockOptions({
                getLanguages: vi.fn(() => [{ id: "en", text: "English" }])
            });
            const localizer = new EntityLocalizer(opt);

            localizer["pendingValue"] = { "en$Name": "English Name" };

            const req: any = {};
            localizer.editSaveRequest(req);
            expect(req.Localizations).toBeDefined();
            expect(req.Localizations.en).toBeDefined();
            expect(req.Localizations.en.Name).toBe("English Name");
        });

        it("does not modify request when pendingValue is null", () => {
            const opt = createMockOptions();
            const localizer = new EntityLocalizer(opt);

            localizer["pendingValue"] = null;

            const req: any = { Entity: {} };
            localizer.editSaveRequest(req);
            expect(req.Localizations).toBeUndefined();
        });
    });

    describe("updateInterface", () => {
        it("returns early when not enabled", () => {
            const opt = createMockOptions();
            const localizer = new EntityLocalizer(opt);

            expect(() => localizer.updateInterface()).not.toThrow();
        });
    });

    describe("getPendingLocalizations", () => {
        it("returns null when pendingValue is null", () => {
            const opt = createMockOptions({
                getLanguages: vi.fn(() => [{ id: "en", text: "English" }, { id: "tr", text: "Turkish" }])
            });
            const localizer = new EntityLocalizer(opt);
            localizer["pendingValue"] = null;
            expect((localizer as any).getPendingLocalizations()).toBeNull();
        });

        it("splits pendingValue by language prefix", () => {
            const opt = createMockOptions({
                getLanguages: vi.fn(() => [{ id: "en", text: "English" }, { id: "tr", text: "Turkish" }])
            });
            const localizer = new EntityLocalizer(opt);
            localizer["pendingValue"] = {
                "en$Name": "English Name",
                "en$Description": "English Desc",
                "tr$Name": "Turkish Name",
                "NonLocalized": "Should be ignored"
            };
            const result = (localizer as any).getPendingLocalizations();
            expect(result.en).toEqual({ Name: "English Name", Description: "English Desc" });
            expect(result.tr).toEqual({ Name: "Turkish Name" });
        });
    });

    describe("isLocalizationMode", () => {
        function createEnabledLocalizer() {
            const pgDiv = document.createElement("div");
            const button = document.createElement("button");
            const items: PropertyItem[] = [
                { name: "Name", title: "Name", localizable: true }
            ];
            const opt = createMockOptions({
                getPropertyGrid: vi.fn(() => Fluent(pgDiv)),
                getButton: vi.fn(() => Fluent(button)),
                getLanguages: vi.fn(() => []),
                pgOptions: { idPrefix: "Test_", items, mode: 0 as any, localTextPrefix: "Forms.Test." }
            });
            const localizer = new EntityLocalizer(opt);
            return { localizer, button };
        }

        it("returns true when button has pressed class", () => {
            const { localizer, button } = createEnabledLocalizer();
            button.classList.add("pressed");
            expect((localizer as any).isLocalizationMode()).toBe(true);
        });

        it("returns false when button does not have pressed class", () => {
            const { localizer } = createEnabledLocalizer();
            expect((localizer as any).isLocalizationMode()).toBe(false);
        });
    });

    describe("isLocalizationModeAndChanged", () => {
        it("returns false when not in localization mode", () => {
            const button = document.createElement("button");
            const opt = createMockOptions({
                getButton: vi.fn(() => Fluent(button))
            });
            const localizer = new EntityLocalizer(opt);
            expect((localizer as any).isLocalizationModeAndChanged()).toBe(false);
        });
    });

    describe("getLocalizationGridValue", () => {
        it("invokes grid.save and filters non-translation keys", () => {
            const pgDiv = document.createElement("div");
            const items: PropertyItem[] = [
                { name: "Name", title: "Name", localizable: true }
            ];
            const opt = createMockOptions({
                getPropertyGrid: vi.fn(() => Fluent(pgDiv)),
                getLanguages: vi.fn(() => [{ id: "en", text: "English" }]),
                pgOptions: { idPrefix: "Test_", items, mode: 0 as any, localTextPrefix: "Forms.Test." }
            });
            const localizer = new EntityLocalizer(opt);
            // Mock grid.save
            const saveSpy = vi.fn((value: any) => {
                value["en$Name"] = "English Value";
                value["NormalField"] = "Should be removed";
            });
            localizer["grid"] = { save: saveSpy, destroy: vi.fn() } as any;
            const result = (localizer as any).getLocalizationGridValue();
            expect(result["en$Name"]).toBe("English Value");
            expect(result["NormalField"]).toBeUndefined();
        });
    });

    describe("loadLocalization", () => {
        function createEnabledLocalizer() {
            const pgDiv = document.createElement("div");
            const button = document.createElement("button");
            const items: PropertyItem[] = [
                { name: "Name", title: "Name", localizable: true }
            ];
            const retrieveLocs = vi.fn(async () => ({}));
            const opt = createMockOptions({
                getPropertyGrid: vi.fn(() => Fluent(pgDiv)),
                getButton: vi.fn(() => Fluent(button)),
                getLanguages: vi.fn(() => [{ id: "en", text: "English" }]),
                isNew: vi.fn(() => true),
                pgOptions: { idPrefix: "Test_", items, mode: 0 as any, localTextPrefix: "Forms.Test." },
                retrieveLocalizations: retrieveLocs
            });
            const localizer = new EntityLocalizer(opt);
            return { localizer, retrieveLocs, button };
        }

        it("loads empty when new and no lastValue", () => {
            const { localizer } = createEnabledLocalizer();
            localizer["lastValue"] = null;
            const gridLoadSpy = vi.fn();
            // Use a grid mock that also has enumerateItems and save
            localizer["grid"] = { load: gridLoadSpy, save: vi.fn(), enumerateItems: vi.fn(), destroy: vi.fn() } as any;
            (localizer as any).loadLocalization();
            expect(gridLoadSpy).toHaveBeenCalledWith({});
        });

        it("loads from lastValue when available", () => {
            const { localizer } = createEnabledLocalizer();
            const lastVal = { "en$Name": "Stored Value" };
            localizer["lastValue"] = lastVal;
            const gridLoadSpy = vi.fn();
            localizer["grid"] = { load: gridLoadSpy, save: vi.fn(), enumerateItems: vi.fn(), destroy: vi.fn() } as any;
            (localizer as any).loadLocalization();
            expect(gridLoadSpy).toHaveBeenCalledWith(lastVal);
        });

        it("retrieves localizations when not new and no lastValue", async () => {
            const pgDiv = document.createElement("div");
            const button = document.createElement("button");
            const items: PropertyItem[] = [
                { name: "Name", title: "Name", localizable: true }
            ];
            const retrieveLocs = vi.fn(async () => ({
                en: { Name: "Retrieved Name" }
            }));
            const opt = createMockOptions({
                getPropertyGrid: vi.fn(() => Fluent(pgDiv)),
                getButton: vi.fn(() => Fluent(button)),
                getLanguages: vi.fn(() => [{ id: "en", text: "English" }]),
                isNew: vi.fn(() => false),
                getEntity: vi.fn(() => ({ Name: "Original" })),
                pgOptions: { idPrefix: "Test_", items, mode: 0 as any, localTextPrefix: "Forms.Test." },
                retrieveLocalizations: retrieveLocs
            });
            const localizer = new EntityLocalizer(opt);
            localizer["lastValue"] = null;
            const gridLoadSpy = vi.fn();
            localizer["grid"] = { load: gridLoadSpy, save: vi.fn(), destroy: vi.fn(), enumerateItems: vi.fn() } as any;
            await (localizer as any).loadLocalization();
            expect(retrieveLocs).toHaveBeenCalled();
            expect(gridLoadSpy).toHaveBeenCalled();
            // Should contain the merged localization
            const callArg = gridLoadSpy.mock.calls[0][0];
            expect(callArg["en$Name"]).toBe("Retrieved Name");
        });
    });

    describe("buttonClick full flow", () => {
        function createEnabledLocalizer(overrides?: any) {
            const pgDiv = document.createElement("div");
            const button = document.createElement("button");
            const items: PropertyItem[] = [
                { name: "Name", title: "Name", localizable: true }
            ];
            const opt = createMockOptions({
                getPropertyGrid: vi.fn(() => Fluent(pgDiv)),
                getButton: vi.fn(() => Fluent(button)),
                getLanguages: vi.fn(() => [{ id: "en", text: "English" }]),
                isNew: vi.fn(() => true),
                pgOptions: { idPrefix: "Test_", items, mode: 0, localTextPrefix: "Forms.Test." },
                ...overrides
            });
            return new EntityLocalizer(opt);
        }

        it("enters localization mode when clicked outside mode", () => {
            const localizer = createEnabledLocalizer();
            const loadLocSpy = vi.fn();
            localizer["loadLocalization"] = loadLocSpy;
            localizer.buttonClick();
            // Button should have 'pressed' class now
            expect((localizer as any).isLocalizationMode()).toBe(true);
        });

        it("exits localization mode when clicked inside mode", () => {
            const localizer = createEnabledLocalizer();
            // First enter mode
            localizer.buttonClick();
            expect((localizer as any).isLocalizationMode()).toBe(true);
            // Then exit
            localizer.buttonClick();
            expect((localizer as any).isLocalizationMode()).toBe(false);
        });
    });
});

describe("EntityLocalizer target language", () => {
    afterEach(() => {
        localStorage.removeItem("EntityLocalizer.TargetLanguage");
    });

    it("sets targetLanguage value from localStorage when valid", () => {
        localStorage.setItem("EntityLocalizer.TargetLanguage", "en");
        const pgDiv = document.createElement("div");
        const items: PropertyItem[] = [{ name: "Name", title: "Name", localizable: true }];
        const opt = createMockOptions({
            getPropertyGrid: () => Fluent(pgDiv),
            getLanguages: () => [{ id: "en", text: "English" }, { id: "tr", text: "Turkish" }],
            pgOptions: { idPrefix: "Test_", items, mode: 0 as any, localTextPrefix: "Forms.Test." }
        });
        const localizer = new EntityLocalizer(opt);
        expect(localizer["targetLanguage"].value).toBe("en");
        localizer.destroy();
    });

    it("change event on targetLanguage updates and stores selection", () => {
        const pgDiv = document.createElement("div");
        const items: PropertyItem[] = [{ name: "Name", title: "Name", localizable: true }];
        const opt = createMockOptions({
            getPropertyGrid: () => Fluent(pgDiv),
            getLanguages: () => [{ id: "en", text: "English" }],
            pgOptions: { idPrefix: "Test_", items, mode: 0 as any, localTextPrefix: "Forms.Test." }
        });
        const localizer = new EntityLocalizer(opt);
        localizer["targetLanguage"].value = "en";
        localizer["targetLanguage"].dispatchEvent(new Event("change"));
        expect(localStorage.getItem("EntityLocalizer.TargetLanguage")).toBe("en");
        localizer.destroy();
    });
});

describe("EntityLocalizer.buttonClick", () => {
    it("stores grid value when localization changed", () => {
        const pgDiv = document.createElement("div");
        const button = document.createElement("button");
        button.classList.add("pressed");
        const items: PropertyItem[] = [{ name: "Name", title: "Name", localizable: true }];
        const opt = createMockOptions({
            getPropertyGrid: () => Fluent(pgDiv),
            getButton: () => Fluent(button),
            getLanguages: () => [{ id: "en", text: "English" }],
            pgOptions: { idPrefix: "Test_", items, mode: 0 as any, localTextPrefix: "Forms.Test." }
        });
        const localizer = new EntityLocalizer(opt);
        localizer["lastValue"] = {};
        localizer["grid"] = {
            save: vi.fn((v: any) => { v["en$Name"] = "Changed"; }),
            load: vi.fn(),
            enumerateItems: vi.fn(),
            destroy: vi.fn()
        } as any;
        const updateInterfaceSpy = vi.fn();
        localizer["updateInterface"] = updateInterfaceSpy;
        const loadLocSpy = vi.fn();
        localizer["loadLocalization"] = loadLocSpy;
        localizer.buttonClick();
        expect(localizer["lastValue"]).toEqual({ "en$Name": "Changed" });
        expect(localizer["pendingValue"]).toEqual({ "en$Name": "Changed" });
        localizer.destroy();
    });
});

describe("EntityLocalizer.setLocalizationGridCurrentValues", () => {
    it("sets hint attributes", () => {
        const pgDiv = document.createElement("div");
        const items: PropertyItem[] = [{ name: "Name", title: "Name", localizable: true }];
        const baseInput = document.createElement("input");
        baseInput.value = "Hint";
        const opt = createMockOptions({
            getPropertyGrid: () => Fluent(pgDiv),
            getLanguages: () => [{ id: "en", text: "English" }],
            byId: () => Fluent(baseInput),
            pgOptions: { idPrefix: "Test_", items, mode: 0 as any, localTextPrefix: "Forms.Test." }
        });
        const localizer = new EntityLocalizer(opt);
        const attrSpy = vi.fn(() => transElement);
        const transElement = { attr: attrSpy };
        const baseWidget = { domNode: document.createElement("input"), element: { val: vi.fn(() => "Hint") } };
        const transWidget = { domNode: document.createElement("input"), element: transElement };
        let pass = 0;
        localizer["grid"] = {
            enumerateItems: vi.fn((cb: any) => {
                if (pass === 0)
                    cb({ name: "Name" }, baseWidget);
                else
                    cb({ name: "en$Name" }, transWidget);
                pass++;
            }),
            save: vi.fn(),
            destroy: vi.fn()
        } as any;
        const isInputSpy = vi.spyOn(Fluent, "isInputLike").mockReturnValue(true);
        (localizer as any).setLocalizationGridCurrentValues();
        expect(attrSpy).toHaveBeenCalled();
        isInputSpy.mockRestore();
        localizer.destroy();
    });
});

describe("EntityLocalizer.updateInterface", () => {
    it("hides tool buttons in localization mode", () => {
        const pgDiv = document.createElement("div");
        const button = document.createElement("button");
        button.classList.add("pressed");
        const otherBtn = document.createElement("button");
        const items: PropertyItem[] = [{ name: "Name", title: "Name", localizable: true }];
        const opt = createMockOptions({
            getPropertyGrid: () => Fluent(pgDiv),
            getButton: () => Fluent(button),
            getToolButtons: () => [button, otherBtn],
            getLanguages: () => [{ id: "en", text: "English" }],
            pgOptions: { idPrefix: "Test_", items, mode: 0 as any, localTextPrefix: "Forms.Test." }
        });
        const localizer = new EntityLocalizer(opt);
        localizer.updateInterface();
        expect(otherBtn.hidden).toBe(true);
        expect(otherBtn.classList.contains("localization-hidden")).toBe(true);
        localizer.destroy();
    });

    it("keeps the tool buttons that were hidden before localization mode hidden after it", () => {
        const pgDiv = document.createElement("div");
        const button = document.createElement("button");
        button.classList.add("pressed");
        const visibleBtn = document.createElement("button");
        const hiddenBtn = document.createElement("button");
        hiddenBtn.hidden = true;
        const items: PropertyItem[] = [{ name: "Name", title: "Name", localizable: true }];
        const opt = createMockOptions({
            getPropertyGrid: () => Fluent(pgDiv),
            getButton: () => Fluent(button),
            getToolButtons: () => [button, visibleBtn, hiddenBtn],
            getLanguages: () => [{ id: "en", text: "English" }],
            pgOptions: { idPrefix: "Test_", items, mode: 0 as any, localTextPrefix: "Forms.Test." }
        });
        const localizer = new EntityLocalizer(opt);

        localizer.updateInterface();
        expect(visibleBtn.hidden).toBe(true);
        expect(hiddenBtn.classList.contains("localization-hidden")).toBe(false);

        // back to the form
        button.classList.remove("pressed");
        localizer.updateInterface();
        expect(visibleBtn.hidden).toBe(false);
        expect(visibleBtn.classList.contains("localization-hidden")).toBe(false);
        expect(hiddenBtn.hidden).toBe(true);
        localizer.destroy();
    });

    it("hides a tool button the dialog showed again while in localization mode", () => {
        const pgDiv = document.createElement("div");
        const button = document.createElement("button");
        button.classList.add("pressed");
        const otherBtn = document.createElement("button");
        const items: PropertyItem[] = [{ name: "Name", title: "Name", localizable: true }];
        const opt = createMockOptions({
            getPropertyGrid: () => Fluent(pgDiv),
            getButton: () => Fluent(button),
            getToolButtons: () => [button, otherBtn],
            getLanguages: () => [{ id: "en", text: "English" }],
            pgOptions: { idPrefix: "Test_", items, mode: 0 as any, localTextPrefix: "Forms.Test." }
        });
        const localizer = new EntityLocalizer(opt);

        localizer.updateInterface();
        // e.g. the toolbar updating its buttons after a change
        otherBtn.hidden = false;
        localizer.updateInterface();

        expect(otherBtn.hidden).toBe(true);
        localizer.destroy();
    });

    it("updateInterface restores tool buttons outside localization mode", () => {
        const pgDiv = document.createElement("div");
        const button = document.createElement("button");
        const otherBtn = document.createElement("button");
        otherBtn.classList.add("localization-hidden");
        otherBtn.hidden = true;
        const items: PropertyItem[] = [{ name: "Name", title: "Name", localizable: true }];
        const opt = createMockOptions({
            getPropertyGrid: () => Fluent(pgDiv),
            getButton: () => Fluent(button),
            getToolButtons: () => [button, otherBtn],
            getLanguages: () => [{ id: "en", text: "English" }],
            pgOptions: { idPrefix: "Test_", items, mode: 0 as any, localTextPrefix: "Forms.Test." }
        });
        const localizer = new EntityLocalizer(opt);
        localizer.updateInterface();
        expect(otherBtn.hidden).toBe(false);
        expect(otherBtn.classList.contains("localization-hidden")).toBe(false);
        localizer.destroy();
    });
});

describe("EntityLocalizer translateTexts", () => {
    it("wraps translation editors and translates", async () => {
        const pgDiv = document.createElement("div");
        const button = document.createElement("button");
        const items: PropertyItem[] = [{ name: "Name", title: "Name", localizable: true }];
        const translateTexts = vi.fn(() => Promise.resolve({ Translations: [{ TranslatedText: "Translated" }] }));
        const orig = (TranslationConfig as any).translateTexts;
        (TranslationConfig as any).translateTexts = translateTexts;
        let localizer: EntityLocalizer;
        try {
            const opt = createMockOptions({
                getPropertyGrid: () => Fluent(pgDiv),
                getButton: () => Fluent(button),
                getLanguages: () => [{ id: "en", text: "English" }],
                pgOptions: { idPrefix: "Test_", items, mode: 0 as any, localTextPrefix: "Forms.Test." }
            });
            localizer = new EntityLocalizer(opt);
            expect(localizer.isEnabled()).toBe(true);
            const translateButtons = localizer["grid"].element.findAll("button");
            expect(translateButtons.length).toBeGreaterThan(0);
            translateButtons[0].dispatchEvent(new Event("click"));
            await Promise.resolve();
            expect(translateTexts).toHaveBeenCalled();
        }
        finally {
            (TranslationConfig as any).translateTexts = orig;
            localizer?.destroy();
        }
    });
});

describe("EntityLocalizer.recordLoaded", () => {
    it("loads the translations of the new record only while they are shown", async () => {
        const pgDiv = document.body.appendChild(document.createElement("div")).appendChild(document.createElement("div"));
        const retrieveLocalizations = vi.fn(async () => ({ tr: { Name: "Ad " + retrieveLocalizations.mock.calls.length } } as any));
        const opt = createMockOptions({
            isNew: () => false,
            getLanguages: () => [{ id: "tr", text: "Turkish" }] as any,
            getPropertyGrid: () => Fluent(pgDiv),
            pgOptions: { idPrefix: "Test_", items: [{ name: "Name", title: "Name", localizable: true }], mode: 0 as any, localTextPrefix: "" },
            retrieveLocalizations
        });
        const localizer = new EntityLocalizer(opt);
        localizer.recordLoaded();
        expect(retrieveLocalizations).not.toHaveBeenCalled();

        localizer.buttonClick();
        const input = () => document.querySelector<HTMLInputElement>("[name='tr$Name']");
        await vi.waitFor(() => expect(input().value).toBe("Ad 1"));

        localizer.clearValue();
        localizer.recordLoaded();
        expect(input().value).toBe("");
        await vi.waitFor(() => expect(input().value).toBe("Ad 2"));
        input().value = "changed";
        expect(localizer.hasPendingChanges()).toBe(true);
        localizer.destroy();
    });
});
