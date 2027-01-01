import type * as Tools from "./tools";

/** Options of a {@link Base}. */
export interface Options<T = string> {
    /** The title. */
    title?: string | undefined;
    /** Called for a change. */
    onChange?: (value: T) => void;
    /** Called at the end. */
    onEnd?: (this: Base, value: T) => void;
    /** Has no this. */
    onVoid?: (this: void) => void;
    size: {
        /** In pixels. */
        width: number;
    };
}

class Hidden {
    /** From a type without a page. */
    hidden(): void { }
}

/** The base type. */
export class Base extends Hidden {
    protected name: string = "base";
    private secret = 1;

    /** Creates it. */
    constructor(public readonly options: Options) {
        super();
        void this.secret;
    }

    /** Renders it, with {@link name}. */
    render(): Options | null { return null; }

    /** @internal */
    internalMember(): void { }

    get value() { return this.name.length; }
}

/** The child type. */
export class Child extends Base {
    override render(): Options | null { return null; }

    /** Its own. */
    own(): void { }

    /** Gets a longer value. @inheritDoc */
    override get value() { return 2; }
}

/**
 * Parses a text.
 * @param text - The text, see {@link Options.title}
 * @param options.strict Whether it is strict
 * @returns {Options} The options
 * @throws {Error} When it is empty
 * @example
 * ```ts
 * @decorator
 * parse("x");
 * ```
 */
export function parse(text: string, options?: { strict?: boolean }): Options {
    void text; void options;
    return null!;
}

export function over(value: string): string;
export function over(value: number): number;
/** Has overloads. */
export function over(value: any): any { return value; }

/** An arrow function, whose result is inferred. */
export const makeBase = () => new Base(null!);

/**
 * Has the name of a type of the browser in its result.
 * @example findNode()
 * @see {@link parse}
 * @example
 * ```ts
 * findNode().href
 * ```
 */
export const findNode = () => document.querySelector("a");

/** The kinds. */
export enum Kind { First = 1, Second = 2 }

/** @deprecated Use {@link Kind} */
export type Names = "a" | "b" | keyof Options;

/** The same name with a different case. */
export const KIND = 1;
export const kind = 2;

/**
 * Destructures its parameter.
 * @param first - The first one
 */
export function destructured({ first }: { first: string }): void { void first; }

/** Has a part of another type. */
export interface Picked extends Pick<Options, "title" | "size"> {
    own: string;
}

/** The names. */
export const Keys = {
    /** The first one. */
    First: "first",
} as const;

export interface Runner {
    /**
     * Runs it.
     * @param speed - How fast
     */
    run(speed: number): void;
}

export class FastRunner implements Runner {
    /** Runs it at once. */
    run(speed: number): void { void speed; }
}

/** Returns a function with a written type. */
export function written(opt?: string | { /** Ignored by TypeScript. */
    /** A flag. */
    flag?: boolean }): (kind: Kind) => void { return null!; }

/**
 * Returns a function whose type is inferred.
 * @example inferred()`a ${1}`;
 */
export function inferred() {
    return function (target: Options, other?: number): void { void target; void other; };
}

/** Settings of the package. */
export const Settings = {
    /** The path. */
    path: "/",
    /** Gets a value. */
    get: (key: string) => key.length,
    /** The kind. */
    kind: null! as Kind,
};

/**
 * Another name of parse.
 * @deprecated Use {@link parse}
 */
export const parseText = parse;

/** An option with its own members. */
export type Extended = Options & {
    /** More of it. */
    more?: string;
};

export class Inferred {
    /** The kind of it. */
    static readonly kind = Kind.First;
    /** Its defaults. */
    static readonly defaults = defaults;
    /** Gets the size. @returns The size, see {@link Settings.path} and {@link Tools.twice}. */
    size(): number { return 1; }
    /** Optional. */
    optional?(): void;
}

const defaults = {
    /** The width. */
    width: 1,
};
