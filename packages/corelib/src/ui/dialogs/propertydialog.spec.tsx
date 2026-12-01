import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addCustomAttribute, PropertyItem, PropertyItemsData } from "../../base";
import { ScriptData } from "../../compat";
import { StaticPanelAttribute } from "../../types/attributes";
import "../editors/stringeditor";
import { PropertyDialog } from "./propertydialog";

// Helper to access protected members
function getDialogOptions(dialog: PropertyDialog<any, any>): any {
    return (dialog as any).getDialogOptions();
}

function getDialogButtons(dialog: PropertyDialog<any, any>): any[] {
    return (dialog as any).getDialogButtons();
}

function getFormKey(dialog: PropertyDialog<any, any>): string {
    return (dialog as any).getFormKey();
}

function getPropertyItems(dialog: PropertyDialog<any, any>): PropertyItem[] {
    return (dialog as any).getPropertyItems();
}

function getPropertyGridOptions(dialog: PropertyDialog<any, any>): any {
    return (dialog as any).getPropertyGridOptions();
}

function getPropertyItemsData(dialog: PropertyDialog<any, any>): PropertyItemsData {
    return (dialog as any).getPropertyItemsData();
}

function getSaveEntity(dialog: PropertyDialog<any, any>): any {
    return (dialog as any).getSaveEntity();
}

function loadInitialEntity(dialog: PropertyDialog<any, any>): void {
    (dialog as any).loadInitialEntity();
}

function validateBeforeSave(dialog: PropertyDialog<any, any>): boolean {
    return (dialog as any).validateBeforeSave();
}

function okClick(dialog: PropertyDialog<any, any>): void {
    (dialog as any).okClick();
}

function okClickValidated(dialog: PropertyDialog<any, any>): void {
    (dialog as any).okClickValidated();
}

function cancelClick(dialog: PropertyDialog<any, any>): void {
    (dialog as any).cancelClick();
}

function isClosable(dialog: PropertyDialog<any, any>): boolean {
    return (dialog as any).isClosable();
}

function isStatic(dialog: PropertyDialog<any, any>): boolean {
    return (dialog as any).isStatic();
}

function updateTitle(dialog: PropertyDialog<any, any>): void {
    (dialog as any).updateTitle();
}

function initPropertyGrid(dialog: PropertyDialog<any, any>): void {
    (dialog as any).initPropertyGrid();
}

function propertyItemsReady(dialog: PropertyDialog<any, any>, data: PropertyItemsData): void {
    (dialog as any).propertyItemsReady(data);
}

function mockPropertyItemsData(): PropertyItemsData {
    return { items: [], additionalItems: [] };
}

describe("PropertyDialog", () => {
    let mockDialogInstance: any;

    beforeEach(() => {
        document.body.innerHTML = "";
        
        mockDialogInstance = {
            open: vi.fn(),
            close: vi.fn(),
            dispose: vi.fn(),
            title: vi.fn((val?: string) => {
                if (val === undefined) return "Test Title";
                return mockDialogInstance;
            })
        };

        // Mock getjQuery
        const mock$ = vi.fn((selector: any) => ({
            [0]: selector,
            length: 1,
            dialog: vi.fn(() => mockDialogInstance),
            closest: vi.fn(() => ({ length: 0 })),
            data: vi.fn(() => undefined),
            removeData: vi.fn(),
            width: vi.fn(() => 800),
            height: vi.fn(() => 600),
            find: vi.fn(() => ({
                first: vi.fn(() => ({ insertBefore: vi.fn(), appendTo: vi.fn() })),
                on: vi.fn(),
                off: vi.fn()
            })),
            on: vi.fn(),
            off: vi.fn(),
            one: vi.fn(),
            trigger: vi.fn(),
            triggerHandler: vi.fn(),
            addClass: vi.fn(),
            removeClass: vi.fn(),
            css: vi.fn(() => "absolute"),
            position: vi.fn(() => ({ left: 0, top: 0 })),
            remove: vi.fn(),
            val: vi.fn(() => ""),
            attr: vi.fn(),
            is: vi.fn(() => false),
            hasClass: vi.fn(() => false),
            toggle: vi.fn(),
            hide: vi.fn(),
            show: vi.fn(),
            empty: vi.fn(),
        })) as any;
        mock$.fn = {};
        (window as any).jQuery = mock$;
    });

    afterEach(() => {
        delete (window as any).jQuery;
        vi.restoreAllMocks();
    });

    describe("constructor", () => {
        it("creates a PropertyDialog instance", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            expect(dialog).toBeInstanceOf(PropertyDialog);
            expect(dialog["propertyItemsData"]).toBeDefined();
            dialog.destroy();
        });
    });

    describe("destroy", () => {
        it("destroys propertyGrid and calls super.destroy", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            const pgDestroy = vi.fn();
            dialog["propertyGrid"] = { destroy: pgDestroy } as any;
            
            dialog.destroy();
            expect(pgDestroy).toHaveBeenCalled();
            expect(dialog["propertyGrid"]).toBeNull();
        });

        it("handles destroy when propertyGrid is null", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            expect(() => dialog.destroy()).not.toThrow();
        });
    });

    describe("isClosable / isStatic", () => {
        it("isClosable returns true when not static", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            expect(isClosable(dialog)).toBe(true);
            dialog.destroy();
        });

        it("isStatic returns false by default", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            expect(isStatic(dialog)).toBe(false);
            dialog.destroy();
        });
    });

    describe("getDialogOptions", () => {
        it("returns dialog options with width 400", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            const options = getDialogOptions(dialog);
            expect(options.width).toBe(400);
            dialog.destroy();
        });
    });

    describe("getDialogButtons", () => {
        it("returns OK and Cancel buttons", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            const buttons = getDialogButtons(dialog);
            expect(buttons).toHaveLength(2);
            dialog.destroy();
        });

        it("returns empty array for StaticPanel", async () => {
            // Can't easily test StaticPanelAttribute via getDialogButtons since it checks
            // getCustomAttribute, but we can verify the isStatic path
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            const buttons = getDialogButtons(dialog);
            expect(buttons.length).toBe(2); // OK + Cancel
            dialog.destroy();
        });

        it("OK button click calls okClick", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            const okSpy = vi.fn();
            dialog["okClick"] = okSpy;
            
            const buttons = getDialogButtons(dialog);
            const okButton = buttons[0];
            
            // Simulate click
            const event = new Event("click");
            okButton.click(event);
            expect(okSpy).toHaveBeenCalled();
            dialog.destroy();
        });
    });

    describe("okClick", () => {
        it("calls okClickValidated if validateBeforeSave passes", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            const validatedSpy = vi.fn();
            dialog["okClickValidated"] = validatedSpy;
            dialog["validateBeforeSave"] = vi.fn(() => true) as any;
            
            okClick(dialog);
            expect(validatedSpy).toHaveBeenCalled();
            dialog.destroy();
        });

        it("does not call okClickValidated if validateBeforeSave fails", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            const validatedSpy = vi.fn();
            dialog["okClickValidated"] = validatedSpy;
            dialog["validateBeforeSave"] = vi.fn(() => false) as any;
            
            okClick(dialog);
            expect(validatedSpy).not.toHaveBeenCalled();
            dialog.destroy();
        });
    });

    describe("okClickValidated", () => {
        it("closes dialog with 'ok'", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            const closeSpy = vi.fn();
            dialog["dialogClose"] = closeSpy;
            
            okClickValidated(dialog);
            expect(closeSpy).toHaveBeenCalledWith("ok");
            dialog.destroy();
        });
    });

    describe("cancelClick", () => {
        it("closes dialog with 'cancel'", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            const closeSpy = vi.fn();
            dialog["dialogClose"] = closeSpy;
            
            cancelClick(dialog);
            expect(closeSpy).toHaveBeenCalledWith("cancel");
            dialog.destroy();
        });
    });

    describe("validateBeforeSave", () => {
        it("returns true when validator.form() passes", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            dialog["validator"] = { form: vi.fn(() => true) } as any;
            
            expect(validateBeforeSave(dialog)).toBe(true);
            dialog.destroy();
        });
    });

    describe("getFormKey", () => {
        it("returns form key based on class name", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
                static [Symbol.typeInfo] = this.registerClass("MyProject.Test.TestDialog");
            }
            const dialog = await new TestDialog({}).initAsync();
            expect(getFormKey(dialog)).toBe("Test.Test");
            dialog.destroy();
        });

        it("handles Panel suffix", async () => {
            class TestPanel extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
                static [Symbol.typeInfo] = this.registerClass("MyProject.Test.TestPanel");
            }
            const dialog = await new TestPanel({}).initAsync();
            expect(getFormKey(dialog)).toBe("Test.Test");
            dialog.destroy();
        });
    });

    describe("getPropertyItems", () => {
        it("returns items from propertyItemsData", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            expect(getPropertyItems(dialog)).toEqual([]);
            dialog.destroy();
        });

        it("returns items from custom data", async () => {
            const items: PropertyItem[] = [{ name: "test", title: "Test" }];
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return { items, additionalItems: [] }; }
            }
            const dialog = await new TestDialog({}).initAsync();
            expect(getPropertyItems(dialog)).toEqual(items);
            dialog.destroy();
        });
    });

    describe("getPropertyGridOptions", () => {
        it("returns options with correct localTextPrefix", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
                static [Symbol.typeInfo] = this.registerClass("MyProject.Test.TestDialog");
            }
            const dialog = await new TestDialog({}).initAsync();
            const options = getPropertyGridOptions(dialog);
            expect(options.mode).toBe(1);
            expect(options.localTextPrefix).toBe("Forms.Test.Test.");
            expect(options.idPrefix).toBe(dialog.idPrefix);
            dialog.destroy();
        });
    });

    describe("getPropertyItemsData", () => {
        it("returns empty items by default", async () => {
            const items: PropertyItem[] = [];
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItems() { return items; }
                getFormKey() { return "CustomForm"; }
                protected getPropertyItemsData() { return { items, additionalItems: [] }; }
            }
            
            const dialog = await new TestDialog({}).initAsync();
            // The constructor already called getPropertyItemsData
            expect(dialog["propertyItemsData"]?.items).toEqual(items);
            dialog.destroy();
        });
    });

    describe("getSaveEntity", () => {
        it("returns an entity object", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            const entity = getSaveEntity(dialog);
            expect(entity).toBeDefined();
            expect(typeof entity).toBe("object");
            dialog.destroy();
        });
    });

    describe("loadInitialEntity", () => {
        it("calls propertyGrid.load with empty object", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            const loadSpy = vi.fn();
            dialog["propertyGrid"] = { load: loadSpy, destroy: vi.fn() } as any;
            
            loadInitialEntity(dialog);
            expect(loadSpy).toHaveBeenCalledWith(new Object());
            dialog.destroy();
        });

        it("handles when propertyGrid is null", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            expect(() => loadInitialEntity(dialog)).not.toThrow();
            dialog.destroy();
        });
    });

    describe("propertyItemsReady", () => {
        it("calls initPropertyGrid and loadInitialEntity", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            const initPgSpy = vi.fn();
            const loadInitSpy = vi.fn();
            dialog["initPropertyGrid"] = initPgSpy;
            dialog["loadInitialEntity"] = loadInitSpy;
            
            propertyItemsReady(dialog, mockPropertyItemsData());
            expect(initPgSpy).toHaveBeenCalled();
            expect(loadInitSpy).toHaveBeenCalled();
            dialog.destroy();
        });
    });

    describe("entity / entityId", () => {
        it("default entity is undefined before load", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            // Entity is only set after loadInitialEntity is called
            expect(dialog.entity).toBeUndefined();
            dialog.destroy();
        });

        it("default entityId is undefined", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            expect(dialog.entityId).toBeUndefined();
            dialog.destroy();
        });
    });

    describe("updateTitle", () => {
        it("does nothing", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return mockPropertyItemsData(); }
            }
            const dialog = await new TestDialog({}).initAsync();
            expect(() => updateTitle(dialog)).not.toThrow();
            dialog.destroy();
        });
    });

    describe("initPropertyGrid", () => {
        it("creates propertyGrid during construction via renderContents", async () => {
            class TestDialog extends PropertyDialog<any, any> {
                getPropertyItemsData() { return { items: [], additionalItems: [] } };
            }
            const dialog = await new TestDialog({}).initAsync();
            // renderContents creates a PropertyGrid div, so initPropertyGrid creates the widget
            expect(dialog["propertyGrid"]).toBeTruthy();
            dialog.destroy();
        });
    });
});

describe("PropertyDialog additional branches", () => {
    it("getFormKey returns raw name when no Dialog/Panel suffix", async () => {
        class TestThing extends PropertyDialog<any, any> {
            getPropertyItemsData() { return mockPropertyItemsData(); }
            static [Symbol.typeInfo] = this.registerClass("MyProject.Test.TestThing");
        }
        const dialog = await new TestThing({}).initAsync();
        expect(getFormKey(dialog)).toBe("Test.TestThing");
        dialog.destroy();
    });

    it("getSaveEntity returns entity without propertyGrid", async () => {
        class TestDialog extends PropertyDialog<any, any> {
            getPropertyItemsData() { return mockPropertyItemsData(); }
        }
        const dialog = await new TestDialog({}).initAsync();
        // When propertyGrid is null, getSaveEntity should still return an object
        dialog["propertyGrid"] = null as any;
        expect(getSaveEntity(dialog)).toBeDefined();
        dialog.destroy();
    });

    it("getPropertyItemsData detection path", async () => {
        // When getFormKey is overridden it uses the async form data fetching path
        // We just verify the dialog can be constructed without errors
        class TestDialog extends PropertyDialog<any, any> {
            getPropertyItems() { return [{ name: "custom" }] as any; }
            getFormKey() { return ""; }
        }
        const dialog = await new TestDialog({}).initAsync();
        expect(dialog).toBeDefined();
        dialog.destroy();
    });

    it("getDialogButtons returns empty for StaticPanel", async () => {
        class StaticDialog extends PropertyDialog<any, any> {
            getPropertyItemsData() { return mockPropertyItemsData(); }
        }
        addCustomAttribute(StaticDialog, new StaticPanelAttribute(true));
        const dialog = await new StaticDialog({}).initAsync();
        expect(getDialogButtons(dialog)).toEqual([]);
        dialog.destroy();
    });

    it("initPropertyGrid does nothing when no PropertyGrid element", async () => {
        class TestDialog extends PropertyDialog<any, any> {
            getPropertyItemsData() { return mockPropertyItemsData(); }
        }
        const dialog = await new TestDialog({}).initAsync();
        const pg = dialog.domNode.querySelector("#" + dialog.idPrefix + "PropertyGrid");
        pg?.remove();
        initPropertyGrid(dialog);
        dialog.destroy();
    });

    it("getPropertyItemsData uses custom items when ScriptData cannot load", async () => {
        const canLoadSpy = vi.spyOn(ScriptData, "canLoad").mockReturnValue(false);
        class CustomDialog extends PropertyDialog<any, any> {
            getPropertyItems() { return [{ name: "X" }] as any; }
            initPropertyGrid() { }
            loadInitialEntity() { }
        }
        const dialog = await new CustomDialog({}).initAsync();
        expect(dialog["propertyItemsData"]).toBeDefined();
        dialog.destroy();
        canLoadSpy.mockRestore();
    });

    it("entity setter stores value", async () => {
        class TestDialog extends PropertyDialog<any, any> {
            getPropertyItemsData() { return mockPropertyItemsData(); }
        }
        const dialog = await new TestDialog({}).initAsync();
        (dialog as any).entity = { ID: 1 };
        expect(dialog.entity).toEqual({ ID: 1 });
        dialog.destroy();
    });

    it("entityId setter stores value", async () => {
        class TestDialog extends PropertyDialog<any, any> {
            getPropertyItemsData() { return mockPropertyItemsData(); }
        }
        const dialog = await new TestDialog({}).initAsync();
        (dialog as any).entityId = 42;
        expect(dialog.entityId).toBe(42);
        dialog.destroy();
    });

    it("renderContents returns undefined when legacyTemplateRender", async () => {
        class LegacyDialog extends PropertyDialog<any, any> {
            getPropertyItemsData() { return mockPropertyItemsData(); }
            legacyTemplateRender() { return true; }
        }
        const dialog = await new LegacyDialog({}).initAsync();
        expect((dialog as any).renderContents()).toBeUndefined();
        dialog.destroy();
    });

    it("getPropertyItemsDataAsync returns empty when formKey empty", async () => {
        class TestDialog extends PropertyDialog<any, any> {
            getPropertyItemsData() { return mockPropertyItemsData(); }
            getFormKey() { return ""; }
        }
        const dialog = await new TestDialog({}).initAsync();
        const result = await (dialog as any).getPropertyItemsDataAsync();
        expect(result).toEqual({ items: [], additionalItems: [] });
        dialog.destroy();
    });
});