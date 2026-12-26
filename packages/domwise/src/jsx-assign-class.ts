import type { JSXElement } from "../types";
import { className } from "./class-name";
import { isSignalLike, observeSignal } from "./signal-util";
import { disposeScopedSubscriptions, getScopedOwner } from "./subscription-owner";
import { isArrayLike, isObject } from "./util";

function isIterable(value: any): boolean {
    return isObject(value) && typeof value[Symbol.iterator] === "function";
}

const listsOfIterators = new WeakMap<object, any[]>();

/** The items of a list. One that can only be read once, e.g. the result of a generator, keeps its items for the next time. */
function toArray(value: any): any[] {
    if (typeof value.next !== "function")
        return Array.from(value);

    let list = listsOfIterators.get(value);
    if (!list)
        listsOfIterators.set(value, list = Array.from(value));
    return list;
}

/** The value of a class with the signals in it, at any level, replaced with their values */
function unsignalizeClass(value: any): any {
    if (isSignalLike(value))
        return unsignalizeClass(value.peek());

    if (isArrayLike(value) || isIterable(value))
        return toArray(value).map(unsignalizeClass);

    if (isObject(value))
        return Object.fromEntries(Object.entries(value).map(([key, val]) => [key, isSignalLike(val) ? val.peek() : val]));

    return value;
}

function clearPrevClass(node: JSXElement, prev?: any): void {
    if (prev == null || prev === false || prev === true)
        return;

    prev = unsignalizeClass(prev);

    const prevClassNames = (className(prev) ?? "").split(/[\t\n\f\r ]+/);
    for (let cls of prevClassNames) {
        if (cls) {
            node.classList.remove(cls);
        }
    }
}

export function assignClass(node: JSXElement, value?: any, prev?: any): void {
    // drop per-key signal bindings from a previously assigned class
    disposeScopedSubscriptions(node, "class");

    if (value == null || value === false) {
        clearPrevClass(node, prev);
        return;
    }

    let owner: EventTarget | undefined;
    let current: string | undefined;

    const observe = (item: any): void => {
        if (isSignalLike(item)) {
            observeSignal(item, args => {
                if (args.isInitial || !args.hasChanged)
                    return;
                // from all of the items, as another one may give the class that this one doesn't give anymore
                const next = className(unsignalizeClass(value)) ?? "";
                applyClassName(node, next, current, true);
                current = next;
            }, {
                lifecycleNode: owner ??= getScopedOwner(node, "class")
            });
        }
        else if (isArrayLike(item) || isIterable(item))
            toArray(item).forEach(observe);
        else if (isObject(item))
            Object.values(item).forEach(x => isSignalLike(x) && observe(x));
    };

    observe(value);

    current = className(unsignalizeClass(value)) ?? "";
    applyClassName(node, current, unsignalizeClass(prev));
}

function applyClassName(node: JSXElement, value: any, prev?: any, onlyNew?: boolean): void {
    const newList = (className(value) ?? "").split(/[\t\n\f\r ]+/);
    const prevList = prev ? (className(prev) ?? "").split(/[\t\n\f\r ]+/) : [];
    if (prev) {
        for (let cls of prevList) {
            if (cls && !newList.includes(cls)) {
                node.classList.remove(cls);
            }
        }
    }
    for (let cls of newList) {
        // one that was given before may have been removed by other code
        cls && !(onlyNew && prevList.includes(cls)) && node.classList.add(cls);
    }
}