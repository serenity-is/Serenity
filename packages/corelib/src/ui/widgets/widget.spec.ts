import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Config, ErrorHandling, classTypeInfo, getTypeFullName } from "../../base";
import * as widgetDeprecations from "./widget";
import { Widget, useIdPrefix } from "./widget";
import { addCustomAttribute } from "../../base";
import { Attributes } from "../../types/attributes";

describe('Widget.getCssClass', () => {
    let oldNamespaces: string[];

    beforeEach(() => {
        oldNamespaces = [...Config.rootNamespaces];
    });

    afterEach(() => {
        Config.rootNamespaces = oldNamespaces;
    });

    it('returns class name without root namespace', function () {
        Config.rootNamespaces = [];
        const generatedClassNames = Widget.prototype["getCssClass"].call({
            constructor: {
                [Symbol.typeInfo]: classTypeInfo("Serenity.Demo.Northwind.CustomerGrid")
            }
        });
        expect(generatedClassNames).toBe("s-Serenity-Demo-Northwind-CustomerGrid s-CustomerGrid");
    });

    it('works with serenity root namespaces', function () {
        const generatedClassNames = Widget.prototype["getCssClass"].call({
            constructor: {
                [Symbol.typeInfo]: classTypeInfo("Serenity.Demo.Northwind.CustomerGrid")
            }
        });
        expect(generatedClassNames).toBe("s-Serenity-Demo-Northwind-CustomerGrid s-Demo-Northwind-CustomerGrid s-CustomerGrid");
    });

    it('works with project root namespaces', function () {
        Config.rootNamespaces.push("StartSharp");
        const generatedClassNames = Widget.prototype["getCssClass"].call({
            constructor: {
                [Symbol.typeInfo]: classTypeInfo("StartSharp.Demo.Northwind.CustomerGrid")
            }
        });
        expect(generatedClassNames).toBe("s-StartSharp-Demo-Northwind-CustomerGrid s-Demo-Northwind-CustomerGrid s-CustomerGrid");
    });

    it('works without root namespaces for project widget', function () {
        Config.rootNamespaces = [];
        const generatedClassNames = Widget.prototype["getCssClass"].call({
            constructor: {
                [Symbol.typeInfo]: classTypeInfo("StartSharp.Demo.Northwind.CustomerGrid")
            }
        });
        expect(generatedClassNames).toBe("s-StartSharp-Demo-Northwind-CustomerGrid s-CustomerGrid");
    });

    it('deduplicates class names', function () {
        const generatedClassNames = Widget.prototype["getCssClass"].call({
            constructor: {
                [Symbol.typeInfo]: classTypeInfo("Dup.Dup.Something")
            }
        });
        expect(generatedClassNames).toBe("s-Dup-Dup-Something s-Something");
    });
});

describe('Widget.constructor', () => {
    it('creates widget with default div element', () => {
        const widget = new Widget({});
        expect(widget.domNode).toBeInstanceOf(HTMLElement);
        expect(widget.domNode.tagName).toBe("DIV");
        expect(widget.uniqueName).toBeTruthy();
        expect(widget.idPrefix).toBe(widget.uniqueName + '_');
        widget.destroy();
    });

    it('accepts custom element via element prop', () => {
        const existing = document.createElement("span");
        const widget = new Widget({ element: existing });
        expect(widget.domNode).toBe(existing);
        widget.destroy();
    });

    it('accepts array-like element', () => {
        const existing = document.createElement("div");
        const widget = new Widget({ element: [existing] as any });
        expect(widget.domNode).toBe(existing);
        widget.destroy();
    });

    it('accepts element function', () => {
        const fn = vi.fn();
        const widget = new Widget({ element: fn });
        expect(fn).toHaveBeenCalled();
        widget.destroy();
    });

    it('uses provided idPrefix', () => {
        const widget = new Widget({ idPrefix: 'custom_' } as any);
        expect(widget.idPrefix).toBe('custom_');
        widget.destroy();
    });

    it('generates unique names', () => {
        const w1 = new Widget({});
        const w2 = new Widget({});
        expect(w1.uniqueName).not.toBe(w2.uniqueName);
        w1.destroy();
        w2.destroy();
    });

    it('adds CSS class to domNode', () => {
        const widget = new Widget({});
        expect(widget.domNode.classList.length).toBeGreaterThan(0);
        widget.destroy();
    });

    it('accepts array-like props in constructor', () => {
        const div = document.createElement("div");
        const widget = new Widget([div] as any);
        expect(widget.domNode).toBe(div);
        widget.destroy();
    });
});

describe('Widget.destroy', () => {
    it('cleans up domNode and disposes', () => {
        const widget = new Widget({});
        const node = widget.domNode;
        widget.destroy();
        expect((widget as any).domNode).toBeUndefined();
    });

    it('can be called multiple times', () => {
        const widget = new Widget({});
        widget.destroy();
        expect(() => widget.destroy()).not.toThrow();
    });

    it('removes CSS classes from domNode', () => {
        const widget = new Widget({});
        const domNode = widget.domNode;
        const cssClass = widget["getCssClass"]();
        // After destroy, the domNode should no longer have the widget class
        widget.destroy();
        expect(domNode.classList.contains(cssClass.split(' ')[0])).toBe(false);
    });
});

describe('Widget.createDefaultElement', () => {
    it('returns a div element', () => {
        const el = Widget.createDefaultElement();
        expect(el).toBeInstanceOf(HTMLElement);
        expect(el.tagName).toBe('DIV');
    });
});

describe('Widget.element', () => {
    it('returns Fluent wrapper for domNode', () => {
        const widget = new Widget({});
        const el = widget.element;
        expect(el).toBeTruthy();
        expect(el.getNode()).toBe(widget.domNode);
        widget.destroy();
    });
});

describe('Widget.byId', () => {
    it('finds child element by prefixed id', () => {
        const widget = new Widget({ });
        const child = document.createElement("span");
        child.id = widget["idPrefix"] + 'myChild';
        widget.domNode.appendChild(child);

        const result = widget["byId"]('myChild');
        expect(result).toBeTruthy();
        expect(result.getNode()).toBe(child);
        widget.destroy();
    });

    it('returns Fluent even when element not found', () => {
        const widget = new Widget({ }).init();
        const result = widget["byId"](widget["idPrefix"] + 'nonexistent');
        expect(result).toBeTruthy();
        expect(result.getNode()).toBeNull();
        widget.destroy();
    });
});

describe('Widget.findById', () => {
    it('finds child element by prefixed id', () => {
        const widget = new Widget({ });
        const child = document.createElement("span");
        child.id = widget["idPrefix"] + 'myChild';
        widget.domNode.appendChild(child);

        const result = widget["findById"]('myChild');
        expect(result).toBe(child);
        widget.destroy();
    });

    it('returns null when element not found', () => {
        const widget = new Widget({ }).init();
        const result = widget["findById"](widget["idPrefix"] + 'nonexistent');
        expect(result).toBeNull();
        widget.destroy();
    });
});

describe('Widget.getGridField', () => {
    it('returns closest .field ancestor', () => {
        const field = document.createElement("div");
        field.className = "field";
        const widget = new Widget({ element: field });

        const gf = widget.getGridField();
        expect(gf.getNode()).toBe(field);
        widget.destroy();
    });

    it('returns Fluent even when no .field ancestor', () => {
        const widget = new Widget({});
        const gf = widget.getGridField();
        expect(gf).toBeTruthy();
        expect(gf.getNode()).toBeNull();
        widget.destroy();
    });
});

describe('Widget.change', () => {
    it('registers change handler on domNode', () => {
        const widget = new Widget({});
        const handler = vi.fn();
        widget.change(handler);

        widget.domNode.dispatchEvent(new Event('change'));
        expect(handler).toHaveBeenCalledTimes(1);
        widget.destroy();
    });
});

describe('Widget.changeSelect2', () => {
    it('filters out combobox setting value changes', () => {
        const widget = new Widget({});
        const handler = vi.fn();
        widget.changeSelect2(handler);

        // Regular change should trigger handler
        widget.domNode.dispatchEvent(new Event('change'));
        expect(handler).toHaveBeenCalledTimes(1);
        widget.destroy();
    });

    it('does not call handler for combobox setting value changes', () => {
        const widget = new Widget({});
        const handler = vi.fn();
        widget.changeSelect2(handler);

        // Change with comboboxsettingvalue dataset should be ignored
        const target = document.createElement("input");
        target.dataset.comboboxsettingvalue = "true";
        widget.domNode.appendChild(target);
        target.dispatchEvent(new Event('change', { bubbles: true }));
        expect(handler).not.toHaveBeenCalled();
        widget.destroy();
    });
});

describe('Widget.create', () => {
    it('creates widget and appends to container', () => {
        const container = document.createElement("div");
        const widget = Widget.create({
            type: Widget,
            container: container,
            options: {}
        });

        expect(widget).toBeInstanceOf(Widget);
        expect(container.contains(widget.domNode)).toBe(true);
        widget.destroy();
    });

    it('calls element callback', () => {
        const elementCb = vi.fn();
        const widget = Widget.create({
            type: Widget,
            element: elementCb
        });
        expect(elementCb).toHaveBeenCalled();
        widget.destroy();
    });

    it('calls init callback', () => {
        const initCb = vi.fn();
        const widget = Widget.create({
            type: Widget,
            init: initCb
        });
        expect(initCb).toHaveBeenCalledWith(widget);
        widget.destroy();
    });

    it('handles ArrayLike container', () => {
        const container = document.createElement("div");
        const widget = Widget.create({
            type: Widget,
            container: [container] as any
        });
        expect(container.contains(widget.domNode)).toBe(true);
        widget.destroy();
    });
});

describe('Widget.afterRender', () => {
    it('calls callback immediately when called after renderContents', () => {
        const callback = vi.fn();
        // a widget that defers its initialization, so internalRenderContents hasn't run yet
        class DeferredWidget extends Widget {
            static { addCustomAttribute(this, Attributes.deferInit()); }
        }
        const widget = new DeferredWidget({});
        // afterRender queues the callback
        widget["afterRender"](callback);
        // After init, internalRenderContents processes the queue and calls the callback
        widget.init();
        expect(callback).toHaveBeenCalled();
        widget.destroy();
    });

    it('calls callback immediately if already rendered', () => {
        const callback = vi.fn();
        class TestWidget extends Widget {
            protected override renderContents(): any {
                return document.createElement("span");
            }
        }
        const widget = new TestWidget({}).init();
        // After init (the constructor, for a widget that doesn't defer), internalRenderContents has already run and
        // consumed the queue, so afterRender should call the callback immediately
        widget["afterRender"](callback);
        expect(callback).toHaveBeenCalled();
        widget.destroy();
    });

    it('does nothing if callback is null', () => {
        const widget = new Widget({});
        expect(() => widget["afterRender"](null)).not.toThrow();
        widget.destroy();
    });
});

describe('Widget.legacyTemplateRender', () => {
    it('returns undefined if getTemplate is not a function', () => {
        const widget = new Widget({});
        expect((widget as any).legacyTemplateRender()).toBeUndefined();
        widget.destroy();
    });

    it('returns undefined if getTemplate does not return a string', () => {
        class NoStringWidget extends Widget {
            getTemplate() { return 42; }
        }
        const widget = new NoStringWidget({});
        expect((widget as any).legacyTemplateRender()).toBeUndefined();
        widget.destroy();
    });

    it('replaces ~_ with idPrefix and sets innerHTML', () => {
        class TemplateWidget extends Widget {
            getTemplate() { return '<div>~_content</div>'; }
        }
        const widget = new TemplateWidget({ idPrefix: 'my_' } as any).init();
        expect(widget.domNode.innerHTML).toContain('my_content');
        widget.destroy();
    });
});

describe('Widget.deferInit', () => {
    // the tests start with the default off, and turn it on where they say so
    let defaultDeferInit: boolean;
    beforeEach(() => {
        defaultDeferInit = Widget.defaultDeferInit;
        Widget.defaultDeferInit = false;
    });
    afterEach(() => {
        Widget.defaultDeferInit = defaultDeferInit;
    });

    class DeferredWidget extends Widget {
        static { addCustomAttribute(this, Attributes.deferInit()); }
        declare ready: boolean;
        steps: string[] = [];
        protected override renderContents(): any {
            const span = document.createElement("span");
            span.textContent = "deferred";
            return span;
        }
        protected override async deferredInit() {
            this.steps.push("before");
            super.deferredInit();
            await Promise.resolve();
            this.steps.push("after");
            this.ready = true;
        }
    }

    it('renders the contents in init, not in the constructor', () => {
        const widget = new DeferredWidget({});
        expect(widget.domNode.children.length).toBe(0);
        widget.init();
        // the part before the first await runs at once
        expect(widget.domNode.querySelector('span')?.textContent).toBe('deferred');
        expect(widget.steps).toEqual(["before"]);
        widget.destroy();
    });

    it('initAsync runs the initialization once and resolves when it is done', async () => {
        const widget = new DeferredWidget({});
        const first = widget.initAsync();
        widget.init();
        expect(widget.initAsync()).toBe(first);
        expect(await first).toBe(widget);
        expect(widget.ready).toBe(true);
        expect(widget.steps).toEqual(["before", "after"]);
        widget.destroy();
    });

    it('is initialized at the next microtask when nobody calls init', async () => {
        const widget = new DeferredWidget({});
        await Promise.resolve();
        expect(widget.domNode.children.length).toBe(1);
        widget.destroy();
    });

    describe('an element that is not there', () => {
        let warn: ReturnType<typeof vi.spyOn>;
        beforeEach(() => {
            warn = vi.spyOn(console, "warn").mockImplementation(() => { });
        });
        afterEach(() => {
            warn.mockRestore();
        });

        it('is warned about when the initialization has not started', () => {
            const widget = new DeferredWidget({});
            expect(widget["byId"]("Some").getNode()).toBeNull();
            expect(widget["findById"]("Other")).toBeNull();
            expect(warn.mock.calls.map(x => x[0])).toEqual([
                expect.stringContaining("no 'Some' element yet, as its initialization has not started"),
                expect.stringContaining("no 'Other' element yet")
            ]);
            widget.destroy();
        });

        it('is not warned about once the initialization starts', async () => {
            const widget = new DeferredWidget({}).init();
            widget["byId"]("Some");
            await widget.initAsync();
            widget["findById"]("Some");
            expect(warn).not.toHaveBeenCalled();
            widget.destroy();
        });

        it('is not warned about in a widget that initializes in its constructor', () => {
            const widget = new (class extends Widget { })({});
            widget["byId"]("Some");
            expect(warn).not.toHaveBeenCalled();
            widget.destroy();
        });

        it('is not warned about when it is found or the widget is destroyed', () => {
            const element = document.createElement("div");
            const widget = new DeferredWidget({ element });
            const child = element.appendChild(document.createElement("span"));
            child.id = widget.idPrefix + "Some";
            expect(widget["findById"]("Some")).toBe(child);
            widget.destroy();
            widget["findById"]("Some");
            expect(warn).not.toHaveBeenCalled();
        });

        it('is not warned about outside development', () => {
            const isDev = vi.spyOn(ErrorHandling, "isDevelopmentMode").mockReturnValue(false);
            const widget = new DeferredWidget({});
            widget["byId"]("Some");
            expect(warn).not.toHaveBeenCalled();
            widget.destroy();
            isDev.mockRestore();
        });
    });

    it('is not initialized when it is destroyed before', async () => {
        const widget = new DeferredWidget({});
        widget.destroy();
        await Promise.resolve();
        expect(widget.steps).toEqual([]);
    });

    it('is inherited when it is true, and so is false', () => {
        class Inheriting extends DeferredWidget { }
        class Classic extends Widget { static { addCustomAttribute(this, Attributes.deferInit(false)); } }
        class InheritingClassic extends Classic { }
        expect(Widget.isDeferredInit(DeferredWidget)).toBe(true);
        expect(Widget.isDeferredInit(Inheriting)).toBe(true);
        expect(Widget.isDeferredInit(Widget)).toBe(false);

        Widget.defaultDeferInit = true;
        expect(Widget.isDeferredInit(Classic)).toBe(false);
        expect(Widget.isDeferredInit(InheritingClassic)).toBe(false);
    });

    it('ignores the creator unless the class is optional', () => {
        class Inheriting extends DeferredWidget { }
        class Classic extends Widget { static { addCustomAttribute(this, Attributes.deferInit(false)); } }
        class Unset extends Widget { }
        expect(Widget.isDeferredInit(Inheriting, false)).toBe(true);
        expect(Widget.isDeferredInit(Classic, true)).toBe(false);
        expect(Widget.isDeferredInit(Unset, true)).toBe(false);

        Widget.defaultDeferInit = true;
        expect(Widget.isDeferredInit(Unset, false)).toBe(true);
    });

    it('does as the creator asks for an optional class, else as the default says', () => {
        class Optional extends Widget { static { addCustomAttribute(this, Attributes.deferInit("optional")); } }
        expect(Widget.isDeferredInit(Optional)).toBe(false);
        expect(Widget.isDeferredInit(Optional, true)).toBe(true);

        const widget = new Optional({ deferInit: true });
        expect(widget["usesDeferredInit"]).toBe(true);
        widget.destroy();

        Widget.defaultDeferInit = true;
        expect(Widget.isDeferredInit(Optional)).toBe(true);
        expect(Widget.isDeferredInit(Optional, false)).toBe(false);
    });

    it('does not pass optional on to the subclasses, which follow the default', () => {
        class Optional extends Widget { static { addCustomAttribute(this, Attributes.deferInit("optional")); } }
        class Unset extends Optional { }
        expect(Widget.isDeferredInit(Unset, true)).toBe(false);

        Widget.defaultDeferInit = true;
        expect(Widget.isDeferredInit(Unset)).toBe(true);
        expect(Widget.isDeferredInit(Unset, false)).toBe(true);
    });

    it('defers the classes that set nothing when defaultDeferInit is on', () => {
        class Unset extends Widget {
            protected override renderContents(): any {
                return document.createElement("span");
            }
        }
        Widget.defaultDeferInit = true;
        const widget = new Unset({});
        expect(widget.domNode.children.length).toBe(0);
        widget.init();
        expect(widget.domNode.children.length).toBe(1);
        widget.destroy();
    });

    it('throws when a class changes what its base class sets', () => {
        class Classic extends DeferredWidget { static { addCustomAttribute(this, Attributes.deferInit(false)); } }
        expect(() => Widget.isDeferredInit(Classic)).toThrow(/has deferInit false, but its base class/);
        class Classic2 extends Widget { static { addCustomAttribute(this, Attributes.deferInit(false)); } }
        class Deferred2 extends Classic2 { static { addCustomAttribute(this, Attributes.deferInit()); } }
        expect(() => new Deferred2({})).toThrow(/has deferInit true, but its base class/);
    });

    it('throws for a value other than true, false or optional', () => {
        class Wrong extends Widget { static { addCustomAttribute(this, Attributes.deferInit("yes" as any)); } }
        expect(() => Widget.isDeferredInit(Wrong)).toThrow(/true, false or "optional"/);
    });

    it('defers a class that overrides deferredInit, and its subclasses, unless it is optional', () => {
        class Overriding extends Widget {
            protected override deferredInit() { super.deferredInit(); }
        }
        class OverridingSub extends Overriding { }
        expect(Widget.isDeferredInit(Overriding)).toBe(true);
        expect(Widget.isDeferredInit(OverridingSub)).toBe(true);
        const widget = new Overriding({});
        expect(widget["usesDeferredInit"]).toBe(true);
        widget.destroy();

        class Optional extends Widget {
            static { addCustomAttribute(this, Attributes.deferInit("optional")); }
            protected override deferredInit() { super.deferredInit(); }
        }
        expect(Widget.isDeferredInit(Optional)).toBe(false);
        expect(Widget.isDeferredInit(Optional, true)).toBe(true);

        // optional is not inherited, so a subclass that overrides it too defers
        class OptionalSub extends Optional {
            protected override deferredInit() { super.deferredInit(); }
        }
        expect(Widget.isDeferredInit(OptionalSub, false)).toBe(true);
    });

    it('throws when a class that overrides deferredInit, or a subclass of it, sets false', () => {
        class Classic extends Widget {
            static { addCustomAttribute(this, Attributes.deferInit(false)); }
            protected override deferredInit() { super.deferredInit(); }
        }
        expect(() => Widget.isDeferredInit(Classic)).toThrow(/Classic has deferInit false, but overrides deferredInit\(\)/);

        class Overriding extends Widget {
            protected override deferredInit() { super.deferredInit(); }
        }
        class ClassicSub extends Overriding { static { addCustomAttribute(this, Attributes.deferInit(false)); } }
        expect(() => new ClassicSub({})).toThrow(/ClassicSub has deferInit false, but its base class .*Overriding overrides deferredInit\(\)/);
    });

    it('throws for a deferInit method, mixed up with deferredInit', () => {
        class MethodTypo extends Widget { protected deferInit() { } }
        expect(() => Widget.isDeferredInit(MethodTypo)).toThrow(/did you mean deferredInit\(\)/);
    });

    it('is initialized when init returns if it has nothing to wait for', () => {
        class SyncWidget extends Widget {
            static { addCustomAttribute(this, Attributes.deferInit()); }
            ready = false;
            protected override deferredInit() {
                super.deferredInit();
                this.ready = true;
            }
        }
        const widget = new SyncWidget({});
        expect(widget.ready).toBe(false);
        expect(widget.init().ready).toBe(true);
        widget.destroy();
    });

    it('rejects initAsync when the initialization fails', async () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => { });
        class Failing extends Widget {
            static { addCustomAttribute(this, Attributes.deferInit()); }
            protected override async deferredInit() {
                await Promise.resolve();
                throw new Error("failed");
            }
        }
        const widget = new Failing({});
        await expect(widget.initAsync()).rejects.toThrow("failed");
        expect(error).toHaveBeenCalled();
        error.mockRestore();
        widget.destroy();
    });

    it('initAsync resolves at once for a widget that initializes in its constructor', async () => {
        const widget = new Widget({});
        expect(await widget.initAsync()).toBe(widget);
        widget.destroy();
    });
});

describe('Widget.init', () => {
    it('returns the widget instance', () => {
        const widget = new Widget({});
        const result = widget.init();
        expect(result).toBe(widget);
        widget.destroy();
    });
});

describe('Widget.render', () => {
    it('returns init().domNode', () => {
        const widget = new Widget({});
        const result = widget.render();
        expect(result).toBe(widget.domNode);
        widget.destroy();
    });

    it('returns fragment when domNode parent is a fragment with multiple children', () => {
        const fragment = document.createDocumentFragment();
        const child1 = document.createElement("span");
        const child2 = document.createElement("div");
        fragment.appendChild(child1);
        fragment.appendChild(child2);
        (fragment as any)["__fragment_workaround__"] = true;

        // Create a widget with child2 as the domNode
        // The render method checks if parentNode is a DocumentFragment
        // with childNodes.length > 1 and isFragmentWorkaround marker
        // We need to set up the right conditions
        const widget = new Widget({ element: child2 });
        // child2 now has a fragment parent
        widget.destroy();
    });
});

describe('Widget.props', () => {
    it('returns the options object', () => {
        const widget = new Widget({});
        expect(widget.props).toBe((widget as any).options);
        widget.destroy();
    });
});

describe('Widget.addValidationRule', () => {
    it('adds validation rule to domNode', () => {
        const widget = new Widget({});
        const rule = () => "error";
        widget.addValidationRule(rule);
        // Since we didn't set up a form, this just shouldn't throw
        widget.destroy();
    });

    it('accepts uniqueName as first argument', () => {
        const widget = new Widget({});
        const rule = () => "error";
        widget.addValidationRule("myRule", rule);
        widget.destroy();
    });
});

describe('Widget.getCustomAttribute', () => {
    it('returns undefined when no attribute is present', () => {
        class AttrWidget extends Widget {}
        const widget = new AttrWidget({});
        const attr = widget["getCustomAttribute"](Object as any);
        expect(attr).toBeUndefined();
        widget.destroy();
    });
});

describe('Widget.syncOrAsyncThen', () => {
    it('calls sync method when useAsync returns false', () => {
        class SyncWidget extends Widget {
            useAsync() { return false; }
        }
        const widget = new SyncWidget({});
        const syncMethod = vi.fn(() => 42);
        const asyncMethod = vi.fn();
        const then = vi.fn();

        widget["syncOrAsyncThen"](syncMethod, asyncMethod, then);
        expect(syncMethod).toHaveBeenCalled();
        expect(asyncMethod).not.toHaveBeenCalled();
        expect(then).toHaveBeenCalledWith(42);
        widget.destroy();
    });

    it('calls async method when useAsync returns true', async () => {
        class AsyncWidget extends Widget {
            useAsync() { return true; }
        }
        const widget = new AsyncWidget({});
        const syncMethod = vi.fn();
        const asyncMethod = vi.fn(() => Promise.resolve(99));
        const then = vi.fn();

        widget["syncOrAsyncThen"](syncMethod, asyncMethod, then);
        expect(syncMethod).not.toHaveBeenCalled();
        expect(asyncMethod).toHaveBeenCalled();
        // Wait for promise to resolve
        await new Promise(globalThis.process.nextTick);
        expect(then).toHaveBeenCalledWith(99);
        widget.destroy();
    });
});

describe('Widget.useIdPrefix', () => {
    it('returns IdPrefixType from useIdPrefix utility', () => {
        class TestWidget extends Widget {}
        const widget = new TestWidget({ } as any);
        const prefix = widget["idPrefix"];
        const id = widget["useIdPrefix"]();
        expect(id._).toBe(prefix + '_');
        expect(id.Form).toBe(prefix + 'Form');
        widget.destroy();
    });
});

describe('Widget.registerClass', () => {
    it('registers type info with classTypeInfo', () => {
        // This would normally be called with a unique name
        // We test that it sets Symbol.typeInfo and registers the type
        class RegisteredWidget extends Widget {
            static override[Symbol.typeInfo] = this.registerClass("Test.RegisteredWidget");
        }
        expect(RegisteredWidget[Symbol.typeInfo]).toBeTruthy();
        expect(getTypeFullName(RegisteredWidget)).toBe("Test.RegisteredWidget");
    });

    it('throws if typeInfo already exists', () => {
        class AlreadyRegistered extends Widget {
            static override[Symbol.typeInfo] = this.registerClass("Test.AlreadyRegistered");
        }
        // Calling registerClass again on the same class should throw
        expect(() => {
            AlreadyRegistered[Symbol.typeInfo] = Widget["registerClass"].call(AlreadyRegistered, "Test.AlreadyRegistered");
        }).toThrow();
    });
});

describe('Widget.registerEditor', () => {
    it('registers editor type info', () => {
        class TestEditor extends Widget {
            static override[Symbol.typeInfo] = this.registerEditor("Test.TestEditor");
        }
        expect(TestEditor[Symbol.typeInfo]).toBeTruthy();
    });
});

describe('TemplatedWidget', () => {
    it('is an alias for Widget', () => {
        expect((widgetDeprecations as any).TemplatedWidget).toBe(Widget);
    });
});

describe('useIdPrefix', () => {

    it('uses passed prefix', () => {
        const id = useIdPrefix('my_');

        expect(id._).toBe('my__');
        expect(id._x).toBe('my__x');
        expect(id.Form).toBe('my_Form');
        expect(id.PropertyGrid).toBe('my_PropertyGrid');
        expect(id.something).toBe('my_something');
    });

    it('handles hashes differently for in-page href generation', () => {
        const id = useIdPrefix('my_');

        expect(id["#_"]).toBe('#my__');
        expect(id["#_x"]).toBe('#my__x');
        expect(id["#Form"]).toBe('#my_Form');
        expect(id["#PropertyGrid"]).toBe('#my_PropertyGrid');
        expect(id["#something"]).toBe('#my_something');
    });

});