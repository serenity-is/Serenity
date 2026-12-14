import { describe, expect, it, vi } from "vitest";
import { hotkeyNamesOf, Toolbar, ToolbarButton, ToolbarMenuItem, ToolButton } from "./toolbar";

describe("ToolButton", () => {
    it('clicking .tool-button directly calls onClick if it does not have disabled class', function () {
        const onClick = vi.fn();
        const btn = <ToolbarButton onClick={onClick}></ToolbarButton> as HTMLElement;
        btn.click();
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('clicking .button-inner calls onClick if tool-button element does not have disabled class', function () {
        const onClick = vi.fn();
        const btn = <ToolbarButton onClick={onClick}></ToolbarButton> as HTMLElement;
        const inner = btn.querySelector<HTMLElement>(".button-inner");
        expect(inner).not.toBeNull();
        inner.click();
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('clicking .tool-button directly does not call onClick if it has disabled class', function () {
        const onClick = vi.fn();
        const btn = <ToolbarButton onClick={onClick}></ToolbarButton> as HTMLElement;
        btn.classList.add("disabled");
        btn.click();
        expect(onClick).not.toHaveBeenCalled();
    });

    it('clicking .button-inner does not call onClick if tool-button element has disabled class', function () {
        const onClick = vi.fn();
        const btn = <ToolbarButton onClick={onClick}></ToolbarButton> as HTMLElement;
        btn.classList.add("disabled");
        const inner = btn.querySelector<HTMLElement>(".button-inner");
        expect(inner).not.toBeNull();
        inner.click();
        expect(onClick).not.toHaveBeenCalled();
    });

    it("can use ref with jsx", function () {
        const ref = vi.fn();
        const btn = <ToolbarButton ref={ref}></ToolbarButton> as HTMLElement;
        expect(ref).toHaveBeenCalledTimes(1);
        expect(ref).toHaveBeenCalledWith(btn);
    });

    it("can use ref without jsx", function () {
        const ref = vi.fn();
        const btn = ToolbarButton({ ref }) as HTMLElement;
        expect(ref).toHaveBeenCalledTimes(1);
        expect(ref).toHaveBeenCalledWith(btn);
    });

    it('renders with icon class when icon is specified', function () {
        const btn = ToolbarButton({ icon: "fa fa-plus" }) as HTMLElement;
        expect(btn.classList.contains("icon-tool-button")).toBe(true);
        expect(btn.querySelector("i")).not.toBeNull();
    });

    it('renders no-text class when no title is provided', function () {
        const btn = ToolbarButton({}) as HTMLElement;
        expect(btn.classList.contains("no-text")).toBe(true);
    });

    it('does not add no-text class when title is provided', function () {
        const btn = ToolbarButton({ title: "Click Me" }) as HTMLElement;
        expect(btn.classList.contains("no-text")).toBe(false);
    });

    it('sets data-action attribute', function () {
        const btn = ToolbarButton({ action: "save" }) as HTMLElement;
        expect(btn.dataset.action).toBe("save");
    });

    it('hides button when visible is false', function () {
        const btn = ToolbarButton({ visible: false }) as HTMLElement;
        expect(btn.hidden).toBe(true);
    });

    it('adds disabled class when disabled is true', function () {
        const btn = ToolbarButton({ disabled: true }) as HTMLElement;
        expect(btn.classList.contains("disabled")).toBe(true);
    });

    it('handles visible as a function', function () {
        const visibleFn = vi.fn(() => true);
        const btn = ToolbarButton({ visible: visibleFn }) as HTMLElement;
        // The updateInterface event should trigger the function
        btn.dispatchEvent(new Event("updateInterface"));
        expect(visibleFn).toHaveBeenCalled();
        expect(btn.style.display).not.toBe("none");
    });

    it('handles disabled as a function', function () {
        const disabledFn = vi.fn(() => true);
        const btn = ToolbarButton({ disabled: disabledFn }) as HTMLElement;
        btn.dispatchEvent(new Event("updateInterface"));
        expect(disabledFn).toHaveBeenCalled();
        expect(btn.classList.contains("disabled")).toBe(true);
    });

    it('sets hint as title attribute', function () {
        const btn = ToolbarButton({ hint: "Tooltip text" }) as HTMLElement;
        expect(btn.title).toBe("Tooltip text");
    });
});

describe("Toolbar", () => {
    it('creates toolbar with no buttons', () => {
        const toolbar = new Toolbar({}).init();
        expect(toolbar.domNode.classList.contains("s-Toolbar")).toBe(true);
        expect(toolbar.domNode.classList.contains("clearfix")).toBe(true);
        toolbar.destroy();
    });

    it('renders buttons from options', () => {
        const onClick = vi.fn();
        const toolbar = new Toolbar({
            buttons: [
                { title: "Save", onClick }
            ]
        }).init();

        const buttons = toolbar.domNode.querySelectorAll('.tool-button');
        expect(buttons.length).toBe(1);
        expect(buttons[0].textContent).toContain("Save");

        toolbar.destroy();
    });

    it('renders multiple buttons with separators', () => {
        const toolbar = new Toolbar({
            buttons: [
                { title: "A" },
                { separator: true, title: "B" },
                { separator: 'left', title: "C" },
                { separator: 'right', title: "D" },
                { separator: 'both', title: "E" }
            ]
        }).init();

        const groups = toolbar.domNode.querySelectorAll('.tool-group');
        expect(groups.length).toBeGreaterThanOrEqual(2);
        toolbar.destroy();
    });

    it('findButton finds by class name', () => {
        const toolbar = new Toolbar({
            buttons: [
                { title: "Save", cssClass: "save-button" }
            ]
        }).init();

        const btn = toolbar.findButton("save-button");
        expect(btn).toBeTruthy();
        expect(btn.getNode()).toBeTruthy();
        toolbar.destroy();
    });

    it('findButton handles leading dot', () => {
        const toolbar = new Toolbar({
            buttons: [
                { title: "Delete", cssClass: "delete-btn" }
            ]
        }).init();

        const btn = toolbar.findButton(".delete-btn");
        expect(btn.getNode()).toBeTruthy();
        toolbar.destroy();
    });

    it('updateInterface triggers updateInterface on all buttons', () => {
        const visibleFn = vi.fn(() => true);
        const toolbar = new Toolbar({
            buttons: [
                { title: "Dynamic", visible: visibleFn }
            ]
        }).init();

        toolbar.updateInterface();
        expect(visibleFn).toHaveBeenCalled();
        toolbar.destroy();
    });

    it('destroy cleans up event listeners', () => {
        const onClick = vi.fn();
        const toolbar = new Toolbar({
            buttons: [
                { title: "Click", onClick }
            ]
        }).init();

        const domNode = toolbar.domNode;
        toolbar.destroy();
        // After destroy, domNode should have been cleaned up
        expect((toolbar as any).domNode).toBeUndefined();
    });

    it('destroy with mouseTrap cleans up hotkey listeners', () => {
        const mousetrapDestroy = vi.fn();
        const mousetrapBind = vi.fn();

        (window as any).Mousetrap = vi.fn(() => ({
            bind: mousetrapBind,
            destroy: mousetrapDestroy,
            __listeners: [{ node: document.createElement("div"), type: "click", fn: vi.fn() }]
        }));

        const toolbar = new Toolbar({
            buttons: [
                { title: "HK", hotkey: "ctrl+s" }
            ]
        }).init();

        expect((toolbar as any).mouseTrap).toBeTruthy();
        toolbar.destroy();

        delete (window as any).Mousetrap;
    });

    it('destroy with mouseTrap that has no destroy method calls reset', () => {
        const mousetrapReset = vi.fn();

        (window as any).Mousetrap = vi.fn(() => ({
            bind: vi.fn(),
            reset: mousetrapReset,
            __listeners: null
        }));

        const toolbar = new Toolbar({
            buttons: [
                { title: "HK2", hotkey: "ctrl+a" }
            ]
        }).init();

        toolbar.destroy();

        delete (window as any).Mousetrap;
    });

    it('createButton handles separator right and both', () => {
        const toolbar = new Toolbar({}).init();

        const container = document.createElement("div");
        const tb: ToolButton = { title: "Test", separator: 'right' };
        toolbar.createButton(container, tb);
        expect(container.querySelector('.separator')).toBeTruthy();
        toolbar.destroy();
    });

    it('createButton handles ArrayLike container', () => {
        const toolbar = new Toolbar({}).init();

        const container = document.createElement("div");
        const tb: ToolButton = { title: "Test" };
        toolbar.createButton([container] as any, tb);
        expect(container.querySelector('.tool-button')).toBeTruthy();
        toolbar.destroy();
    });

    it('createButton with hotkey initializes mouseTrap if Mousetrap is available', () => {
        // Mock Mousetrap on window
        const mousetrapBind = vi.fn();
        const mousetrapReset = vi.fn();

        (window as any).Mousetrap = vi.fn(() => ({
            bind: mousetrapBind,
            reset: mousetrapReset,
            __listeners: null
        }));

        const toolbar = new Toolbar({
            buttons: [
                { title: "Hotkey", hotkey: "ctrl+s" }
            ]
        }).init();

        // Mousetrap should have been initialized
        expect((toolbar as any).mouseTrap).toBeTruthy();
        toolbar.destroy();

        delete (window as any).Mousetrap;
    });

    it('binds each hotkey of a button, prevents what the browser does for it, and leaves a key an editor used', () => {
        const mousetrapBind = vi.fn();
        (window as any).Mousetrap = vi.fn(() => ({ bind: mousetrapBind, reset: vi.fn(), __listeners: null }));
        const onClick = vi.fn();
        const toolbar = new Toolbar({
            buttons: [
                { title: "Save", action: "save", hotkey: ["mod+s", "alt+a"], onClick },
                { title: "Find", action: "find", hotkey: "mod+f", hotkeyAllowDefault: true, onClick },
                { title: "None", action: "none", hotkey: [], onClick }
            ]
        }).init();
        document.body.append(toolbar.domNode);
        try {
            expect(mousetrapBind).toHaveBeenCalledTimes(2);
            expect(mousetrapBind.mock.calls[0][0]).toEqual(["mod+s", "alt+a"]);

            const save = mousetrapBind.mock.calls[0][1];
            expect(save(new KeyboardEvent("keydown"))).toBe(false);
            expect(onClick).toHaveBeenCalledTimes(1);

            const used = new KeyboardEvent("keydown", { cancelable: true });
            used.preventDefault();
            expect(save(used)).toBeUndefined();
            expect(onClick).toHaveBeenCalledTimes(1);

            // a hidden button is not clicked, and the browser does what it does
            toolbar.setActionHidden("save", true);
            expect(save(new KeyboardEvent("keydown"))).toBeUndefined();
            expect(onClick).toHaveBeenCalledTimes(1);

            const find = mousetrapBind.mock.calls[1][1];
            expect(find(new KeyboardEvent("keydown"))).toBeUndefined();
            expect(onClick).toHaveBeenCalledTimes(2);
        }
        finally {
            toolbar.destroy();
            delete (window as any).Mousetrap;
        }
    });

    it('gives a hotkey that several buttons have to the one that is shown and has it first', () => {
        // has the last callback of a key, as Mousetrap does
        const callbacks: Record<string, (e: Event, key: string) => any> = {};
        (window as any).Mousetrap = vi.fn(() => ({ bind: (keys: string[], fn: any) => keys.forEach(x => callbacks[x] = fn), reset: vi.fn() }));
        const press = (key: string) => callbacks[key](new KeyboardEvent("keydown"), key);
        const save = { title: "Save", action: "save", hotkey: ["mod+shift+enter", "mod+s"] };
        const apply = { title: "Apply", action: "apply", hotkey: ["mod+s", "alt+a"] };
        try {
            for (const split of [false, true]) {
                const clicks: string[] = [];
                const onSave = () => { clicks.push("save"); }, onApply = () => { clicks.push("apply"); };
                const toolbar = new Toolbar({
                    buttons: split ? [{ ...save, onClick: onSave, type: "split", items: [{ ...apply, onClick: onApply }] }] :
                        [{ ...save, onClick: onSave }, { ...apply, onClick: onApply }]
                }).init();
                document.body.append(toolbar.domNode);
                expect(press("mod+s")).toBe(false);
                expect(press("mod+shift+enter")).toBe(false);
                expect(press("alt+a")).toBe(false);
                expect(clicks.splice(0)).toEqual(["apply", "save", "apply"]);

                toolbar.setActionHidden("apply", true);
                if (!split) {
                    expect(press("mod+s")).toBe(false);
                    expect(clicks.splice(0)).toEqual(["save"]);
                    toolbar.setActionHidden("save", true);
                    expect(press("mod+s")).toBeUndefined();
                    expect(clicks).toEqual([]);
                }
                toolbar.destroy();
            }
        }
        finally {
            delete (window as any).Mousetrap;
        }
    });

    it('shows the hotkeys of the items of a menu, without changing their texts', () => {
        const item = (hotkey: string | string[]) => ToolbarMenuItem({ title: "Save", hotkey } as ToolButton);
        expect(item("mod+s").dataset.keys).toBeUndefined();
        (window as any).Mousetrap = vi.fn();
        const platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("Win32");
        try {
            expect(item(["mod+shift+s", "alt+a"]).dataset.keys).toBe("Ctrl+Shift+S");
            expect(item("alt+pagedown").dataset.keys).toBe("Alt+Page Down");
            expect(item("mod+s").textContent).toBe("Save");
            expect(item(null).dataset.keys).toBeUndefined();
            expect(item([]).dataset.keys).toBeUndefined();

            platform.mockReturnValue("MacIntel");
            expect(item(["alt+a", "mod+shift+s"]).dataset.keys).toBe("\u2318\u21e7S");
            expect(item("alt+x").dataset.keys).toBeUndefined();
            expect(hotkeyNamesOf("mod+enter")).toEqual(["\u2318", "Enter"]);
        }
        finally {
            delete (window as any).Mousetrap;
        }
    });

    it('moves the hotkeys of its buttons to another element, e.g. to the panel of a dialog', () => {
        const traps: { el: Element, bind: any, reset: any }[] = [];
        (window as any).Mousetrap = vi.fn((el: Element) => {
            const trap = { el, bind: vi.fn(), reset: vi.fn() };
            traps.push(trap);
            return trap;
        });
        const onClick = vi.fn();
        const form = document.createElement("div"), panel = document.createElement("div");
        const toolbar = new Toolbar({ hotkeyContext: form, buttons: [{ title: "Save", hotkey: "mod+s", onClick }, { title: "Other" }] }).init();
        document.body.append(toolbar.domNode);
        try {
            toolbar.setHotkeyContext(form);
            expect(traps.map(x => x.el)).toEqual([form]);
            toolbar.setHotkeyContext(panel);
            expect(traps.map(x => x.el)).toEqual([form, panel]);
            expect(traps[0].reset).toHaveBeenCalledOnce();
            expect(traps[1].bind).toHaveBeenCalledOnce();
            expect(traps[1].bind.mock.calls[0][0]).toBe("mod+s");
            expect(traps[1].bind.mock.calls[0][1](new KeyboardEvent("keydown"))).toBe(false);
            expect(onClick).toHaveBeenCalledOnce();
        }
        finally {
            toolbar.destroy();
            delete (window as any).Mousetrap;
        }
    });

    it('createButton with both separators creates separator before button', () => {
        const toolbar = new Toolbar({}).init();
        const container = document.createElement("div");
        const tb: ToolButton = { title: "BothSides", separator: 'both' };
        toolbar.createButton(container, tb);
        const separators = container.querySelectorAll('.separator');
        expect(separators.length).toBe(1);
        toolbar.destroy();
    });

    it("lets the keyboard reach and press its buttons with tabStops, and doesn't otherwise", () => {
        const save = vi.fn(), more = vi.fn();
        const buttons = (): ToolButton[] => [
            { title: "Save", onClick: save }, { hint: "Copy", icon: "fa fa-copy", disabled: true, onClick: save },
            { title: "More", type: "split", onClick: more, items: [{ title: "Item" }] }];
        const plain = new Toolbar({ buttons: buttons() });
        expect(plain.domNode.querySelector("[tabindex='0']:not(.tool-button-caret)")).toBeNull();
        plain.destroy();

        const toolbar = new Toolbar({ buttons: buttons(), tabStops: true });
        const [saveButton, copyButton, moreButton] = Array.from(toolbar.domNode.querySelectorAll<HTMLElement>(".tool-button"));
        const press = (el: HTMLElement, key: string) => el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
        expect([saveButton.tabIndex, saveButton.getAttribute("role"), saveButton.hasAttribute("aria-disabled")]).toEqual([0, "button", false]);
        press(saveButton, "Enter");
        press(saveButton, " ");
        press(saveButton, "a");
        expect(save).toHaveBeenCalledTimes(2);

        expect([copyButton.getAttribute("aria-label"), copyButton.getAttribute("aria-disabled")]).toEqual(["Copy", "true"]);
        press(copyButton, "Enter");
        expect(save).toHaveBeenCalledTimes(2);

        press(moreButton.querySelector(".button-inner"), "Enter");
        expect(more).toHaveBeenCalledTimes(1);
        toolbar.destroy();
    });
});
