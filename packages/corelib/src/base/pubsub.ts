
/** A simple publisher-subscriber implementation. */
export class PubSub<TEvent = {}> {

    #handlers: ((e: TEvent) => void)[] = [];

    subscribe(fn: (e: TEvent) => void) {
        this.#handlers.push(fn);
    }

    unsubscribe(fn: (e: TEvent) => void) {
        for (let i = this.#handlers.length - 1; i >= 0; i--) {
            if (this.#handlers[i] === fn) {
                this.#handlers.splice(i, 1);
            }
        }
    }

    notify(e: TEvent, opt?: { isCancelled: (e: TEvent) => boolean }): void {
        // a copy, as a handler may unsubscribe itself, or another one, which isn't called anymore then
        for (let handler of [...this.#handlers]) {
            if (!this.#handlers.includes(handler))
                continue;
            handler(e);
            if (opt?.isCancelled(e)) {
                break;
            }
        }
    }

    clear() {
        this.#handlers = [];
    }
}