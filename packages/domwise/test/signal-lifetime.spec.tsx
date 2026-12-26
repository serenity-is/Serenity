import { describe, expect, it } from "vitest";
import { computed, invokeDisposingListeners, Show, signal } from "../src";
import { assignStyle } from "../src/jsx-assign-style";
import { observeSignal } from "../src/signal-util";
import type { Signal } from "../types";

/** A signal that tells how many subscriptions it has */
function counted<T>(value: T) {
    const inner = signal<T>(value);
    let count = 0;
    const sig = {
        get value() { return inner.value; },
        set value(x: T) { inner.value = x; },
        peek: () => inner.peek(),
        subscribe: (fn: (x: T) => void) => {
            count++;
            const dispose = inner.subscribe(fn);
            let done = false;
            return () => { done || count--; done = true; dispose(); };
        }
    };
    return { sig: sig as unknown as Signal<T>, count: () => count };
}

const dispose = (el: any) => invokeDisposingListeners(el, { descendants: true });

describe("a signal that is the value of another one", () => {
    it("is shown and followed, also after it changed places", () => {
        const name = signal("Ann"), on = signal(true);
        const el = <div>{computed(() => on.value ? name : null)}!</div> as HTMLElement;
        expect(el.textContent).toBe("Ann!");
        name.value = "Bob";
        expect(el.textContent).toBe("Bob!");
        on.value = false;
        expect(el.textContent).toBe("!");
        on.value = true;
        expect(el.textContent).toBe("Bob!");
    });

    it("can be a Show in a Show", () => {
        const a = signal(true), b = signal(true);
        const el = <div><Show when={a} fallback="no a"><Show when={b} fallback="no b"><p>inner</p></Show></Show></div> as HTMLElement;
        expect(el.textContent).toBe("inner");
        b.value = false;
        expect(el.textContent).toBe("no b");
        a.value = false;
        expect(el.textContent).toBe("no a");
        b.value = true;
        expect(el.textContent).toBe("no a");
        a.value = true;
        expect(el.innerHTML).toContain("<p>inner</p>");
        expect(el.textContent).toBe("inner");
    });

    it("has one subscription, which ends with the element", () => {
        const name = counted("Ann"), on = counted(true);
        const el = <div>{computed(() => on.sig.value ? name.sig : null)}</div> as HTMLElement;
        for (let i = 0; i < 20; i++)
            on.sig.value = !on.sig.value;
        expect(name.count()).toBe(1);
        dispose(el);
        expect(name.count()).toBe(0);
    });
});

describe("Show with texts and signals", () => {
    const make: [string, (name: any) => any, string][] = [
        ["a text and a signal", name => ["Hello ", name], "Hello Ann"],
        ["a signal", name => name, "Ann"],
        ["a function that gives them", name => () => ["Hello ", name], "Hello Ann"],
        ["an element and a signal", name => [<b>Hi </b>, name], "Hi Ann"],
        ["an element with a signal", name => <b>{name}</b>, "Ann"],
    ];

    it.each(make)("has no subscriptions left: %s", (_, children, text) => {
        const name = counted("Ann"), when = counted(true);
        const el = <div><Show when={when.sig}>{children(name.sig)}</Show></div> as HTMLElement;
        expect(el.textContent).toBe(text);
        expect(name.count()).toBe(1);
        for (let i = 0; i < 100; i++)
            when.sig.value = !when.sig.value;
        expect(el.textContent).toBe(text);
        expect(name.count()).toBe(1);
        name.sig.value = "Bob";
        expect(el.textContent).toBe(text.replace("Ann", "Bob"));
        dispose(el);
        expect(name.count()).toBe(0);
        expect(when.count()).toBe(0);
    });

    it("keeps the listeners of the elements among them while it is switched", () => {
        const when = signal(true), text = signal("x");
        let clicks = 0;
        const el = <div><Show when={when}>{[<button onClick={() => clicks++}>{text}</button>, "text"] as any}</Show></div> as HTMLElement;
        when.value = false;
        when.value = true;
        el.querySelector("button").click();
        text.value = "y";
        expect(clicks).toBe(1);
        expect(el.textContent).toBe("ytext");
    });

    it("doesn't make the nodes in the page more and more", () => {
        const when = signal(true), name = signal("Ann");
        const el = <div><Show when={when}>Hello {name}</Show></div> as HTMLElement;
        const before = el.childNodes.length;
        for (let i = 0; i < 20; i++)
            when.value = !when.value;
        expect(el.childNodes.length).toBe(before);
    });

    it("is counted by the subscriptions of observeSignal", () => {
        const s = counted(1);
        const stop = observeSignal(s.sig, () => { });
        expect(s.count()).toBe(1);
        stop();
        expect(s.count()).toBe(0);
    });
});

describe("signals in a class", () => {
    it("are followed at any level", () => {
        const act = signal(false), extra = signal<string>(null);
        const el = <div class={["card", { selected: act }, [["deep", extra]]] as any} /> as HTMLElement;
        expect(el.className).toBe("card deep");
        act.value = true;
        extra.value = "one two";
        expect(el.className.split(" ").sort()).toEqual(["card", "deep", "one", "selected", "two"]);
        act.value = false;
        extra.value = "two";
        expect(el.className.split(" ").sort()).toEqual(["card", "deep", "two"]);
    });

    it("leave a class that another item still gives", () => {
        const a = signal<string>("hidden"), b = signal<string>("hidden");
        const el = <div class={[a, b, "x"] as any} /> as HTMLElement;
        el.classList.add("other");
        a.value = null;
        expect(el.classList.contains("hidden")).toBe(true);
        b.value = null;
        expect(el.className).toBe("x other");
    });

    it("end with the element", () => {
        const act = counted(true);
        const el = <div class={["card", { selected: act.sig }] as any} /> as HTMLElement;
        expect(act.count()).toBe(1);
        dispose(el);
        expect(act.count()).toBe(0);
    });
});

describe("properties whose order or absence matters", () => {
    it("sets the value of a slider after its limits", () => {
        const el = <input type="range" value={150} min={0} max={200} /> as HTMLInputElement;
        expect(el.value).toBe("150");
        const signalValue = <input type="range" value={signal(0.5) as any} min={0} max={1} step={0.1} /> as HTMLInputElement;
        expect(signalValue.value).toBe("0.5");
    });

    it("leaves the first option selected without a value", () => {
        const options = () => [<option value="a">A</option>, <option value="b">B</option>];
        for (const value of [null, undefined, signal(null), signal(undefined)] as any[])
            expect((<select value={value}>{options()}</select> as HTMLSelectElement).selectedIndex).toBe(0);
        expect((<select value={signal("b") as any}>{options()}</select> as HTMLSelectElement).selectedIndex).toBe(1);
    });

    it("adds no unit to aspectRatio and scale", () => {
        const set: Record<string, string> = {};
        const el = <div /> as HTMLElement;
        const style = new Proxy({}, { set: (_, k, v) => { set[k as string] = String(v); return true; }, get: (_, k) => k === "setProperty" ? (n: string, v: string) => { set[n] = v; } : undefined });
        Object.defineProperty(el, "style", { value: style });
        assignStyle(el as any, { aspectRatio: 1.5, scale: 2, width: 3 });
        expect(Object.values(set)).toEqual(["1.5", "2", "3px"]);
    });
});
