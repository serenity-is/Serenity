import { CellKeyboardEvent, CellMouseEvent, Column, EditorLock, EventEmitter, FormatterContext, FormatterResult, GridOptions, GridSortEvent, Group, GroupItemMetadataProvider, GroupTotals, IDataView, IGroupTotals, ISleekGrid, ItemMetadata } from '@serenity-is/sleekgrid';

/**
 * Describes the currently authenticated user as resolved on the client.
 * Typically populated from the server's user definition script.
 */
export interface UserDefinition {
    /** Username / login name of the current user. */
    Username?: string;
    /** Human-readable display name of the current user. */
    DisplayName?: string;
    /**
     * Whether the user is a super-admin with implicit access to all permissions.
     * This is distinct from membership in an Administrators role, which may not
     * grant every permission individually.
     */
    IsAdmin?: boolean;
    /**
     * Map of permission keys granted to the user (explicitly or via roles).
     * Client-side checks should only drive UI enable/disable; always re-validate
     * permissions on the server.
     */
    Permissions?: {
        [key: string]: boolean;
    };
}
/**
 * Provides permission checks and user-state accessors for the current session.
 *
 * Aggregates synchronous and asynchronous helpers that are intended for UI gating only;
 * server-side authorization must still be enforced. Permission expressions may combine
 * keys with `&` (AND), `|` (OR), `!` (NOT) and parentheses, e.g. `"Admin&(Sales|Manager)"`.
 *
 * @remarks
 * Defined as a namespace (rather than plain functions) for backward compatibility and
 * to allow consumers to override/monkey-patch members in ES-module environments.
 * `*` always grants access; `""` and `"?"` only check that a user is logged in.
 * Users with `IsAdmin` are granted every permission.
 * @example
 * if (Authorization.hasPermission("Administration:General")) {
 *     // show admin UI
 * }
 * @example
 * if (await Authorization.hasPermissionAsync("Orders:View&Orders:Approve")) {
 *     // show approve button
 * }
 */
export declare namespace Authorization {
    /**
     * Synchronously checks whether the current user has the specified permission.
     *
     * @remarks
     * Prefer {@link Authorization.hasPermissionAsync} in new code — this synchronous
     * variant may block the UI thread if the `UserData` script has not been loaded yet
     * (it falls back to {@link getRemoteData} which can issue a synchronous request).
     * Use only for UI gating; always enforce permissions server-side as well.
     * @param permission - Permission key or expression. May contain `&` (AND) and `|` (OR)
     * operators, e.g. `"A&B|C"`. `null`/`undefined` returns `false`; `"*"` returns `true`;
     * `""` or `"?"` returns whether the user is logged in.
     * @returns `true` if the user has the permission (or is an admin), otherwise `false`.
     * @example
     * Authorization.hasPermission("Administration:General"); // true if admin or granted
     * @example
     * Authorization.hasPermission("A&B|C"); // true if (A and B) or C
     */
    function hasPermission(permission: string): boolean;
    /**
     * Asynchronously checks whether the current user has the specified permission.
     *
     * @remarks
     * Preferred over {@link Authorization.hasPermission} because it awaits
     * `UserData` via {@link getRemoteDataAsync} instead of potentially blocking
     * the UI thread. Still UI-only — enforce permissions server-side as well.
     * @param permission - Permission key or expression with `&`/`|` operators,
     * e.g. `"A&B|C"`. `null`/`undefined` returns `false`; `"*"` returns `true`;
     * `""` or `"?"` returns whether the user is logged in.
     * @returns Promise that resolves to `true` if the user has the permission
     * (or is an admin), otherwise `false`.
     * @example
     * if (await Authorization.hasPermissionAsync("Administration:General")) { ... }
     * @example
     * await Authorization.hasPermissionAsync("A&B|C"); // true if (A and B) or C
     */
    function hasPermissionAsync(permission: string): Promise<boolean>;
    /**
     * Tests whether a permission hash-set contains the specified permission or expression.
     *
     * @remarks
     * Handles logical operators: `"A&B"` requires all listed permissions, `"A|B"`
     * requires at least one, and `"!A"` that there isn't one. `&` binds tighter than `|`, so `"A&B|C"` is
     * `(A AND B) OR C`. Parentheses can group them, and a key that contains spaces or one of these
     * characters can be in double quotes. An exact key match is checked first before parsing operators.
     * @param permissionSet - Dictionary of granted permissions (key → `true`). `null`/`undefined` yields `false`.
     * @param permission - Permission key or expression with `&`, `|`, `!` and parentheses. `null` returns `false`.
     * @param isLoggedIn - Whether the user is logged in, which `?` in an expression asks for.
     * @returns `true` if the permission is implied by the set, otherwise `false`.
     * @example
     * Authorization.isPermissionInSet({ "A": true, "B": true }, "A&B"); // true
     * @example
     * Authorization.isPermissionInSet({ "A": true }, "A|C"); // true
     * @example
     * Authorization.isPermissionInSet({ "A": true }, "A&B"); // false
     */
    function isPermissionInSet(permissionSet: {
        [key: string]: boolean;
    }, permission: string, isLoggedIn?: boolean): boolean;
    /**
     * Synchronously validates that the current user has the specified permission.
     *
     * @remarks
     * Shows a localized "Access Denied" notification and throws if the check fails.
     * Prefer {@link Authorization.validatePermissionAsync} to avoid potentially
     * blocking on `UserData` loading. Use only for UI gating.
     * @param permission - Permission key or expression with `&`/`|` operators.
     * @throws Error with localized "Authorization.AccessDenied" message if the user lacks the permission.
     * @example
     * Authorization.validatePermission("Administration:General");
     */
    function validatePermission(permission: string): void;
    /**
     * Asynchronously validates that the current user has the specified permission.
     *
     * @remarks
     * Awaits {@link Authorization.hasPermissionAsync} and, on failure, shows a
     * localized "Access Denied" notification before throwing.
     * @param permission - Permission key or expression with `&`/`|` operators.
     * @returns Promise that resolves if authorized, or rejects/throws if not.
     * @throws Error with localized "Authorization.AccessDenied" message if the user lacks the permission.
     * @example
     * await Authorization.validatePermissionAsync("A&B|C");
     */
    function validatePermissionAsync(permission: string): Promise<void>;
}
export declare namespace Authorization {
    /**
     * Whether the current user is logged in (synchronous).
     *
     * @remarks
     * Implemented as a getter over {@link Authorization.userDefinition}. Prefer
     * {@link Authorization.isLoggedInAsync} to avoid blocking on `UserData` load.
     * Returns `true` when `UserDefinition.Username` is truthy.
     * @example
     * if (Authorization.isLoggedIn) {
     *     // user is authenticated
     * }
     */
    let isLoggedIn: boolean;
    /**
     * Whether the current user is logged in (asynchronous).
     *
     * @remarks
     * Awaits {@link Authorization.userDefinitionAsync} so it never blocks the UI thread.
     * @example
     * if (await Authorization.isLoggedInAsync) {
     *     // user is authenticated
     * }
     */
    let isLoggedInAsync: Promise<boolean>;
    /**
     * Username of the currently logged-in user (synchronous).
     *
     * @remarks
     * Getter over {@link Authorization.userDefinition}`.Username`. Prefer
     * {@link Authorization.usernameAsync} if `UserData` may not be loaded yet.
     * Returns `undefined` when no user is logged in.
     * @example
     * const name = Authorization.username;
     */
    let username: string;
    /**
     * Username of the currently logged-in user (asynchronous).
     *
     * @remarks
     * Awaits {@link Authorization.userDefinitionAsync}.
     * @example
     * const name = await Authorization.usernameAsync;
     */
    let usernameAsync: Promise<string>;
    /**
     * User definition for the currently logged-in user (synchronous).
     *
     * @remarks
     * Retrieved via {@link getRemoteData}`("UserData")`. This may trigger a
     * synchronous load if not cached — prefer {@link Authorization.userDefinitionAsync}.
     * Returns `undefined`/`null` when not logged in.
     * @example
     * if (Authorization.userDefinition?.IsAdmin) {
     *     // super-admin branch
     * }
     */
    let userDefinition: UserDefinition;
    /**
     * User definition for the currently logged-in user (asynchronous).
     *
     * @remarks
     * Retrieved via {@link getRemoteDataAsync}`("UserData")`.
     * @example
     * if ((await Authorization.userDefinitionAsync)?.IsAdmin) {
     *     // super-admin branch
     * }
     */
    let userDefinitionAsync: Promise<UserDefinition>;
}
/**
 * Blocks user interaction by overlaying the page with a transparent, wait-cursor layer.
 *
 * @remarks
 * Maintains an internal reference count so nested `blockUI` / {@link blockUndo} pairs
 * are balanced — the overlay is only removed when the count returns to zero.
 * No-ops on the server (when `document` is undefined). The overlay is a fixed-position
 * `div.blockUI.blockOverlay` appended to `document.body`.
 * @param options - Optional behavior tuning.
 * @param options.zIndex - CSS `z-index` for the overlay. Defaults to `2000`.
 * @param options.useTimeout - When `true`, defers insertion via `setTimeout(…, 0)` and
 * coalesces multiple synchronous calls so only one overlay is created in the next tick.
 * When `false`/`undefined`, the overlay is inserted synchronously.
 * @example
 * blockUI(); // block immediately
 * try {\n *   await save();\n * } finally {\n *   blockUndo();\n * }
 * @example
 * blockUI({ zIndex: 3000, useTimeout: true }); // coalesced, higher z-index
 */
export declare function blockUI(options?: {
    zIndex?: number;
    useTimeout?: boolean;
}): void;
/**
 * Decrements the block-UI reference count and removes the overlay when it reaches zero.
 *
 * @remarks
 * Also cancels any pending deferred {@link blockUI} timer scheduled with `useTimeout: true`.
 * No-ops if the count is already zero. Removes the `:scope > .blockUI.blockOverlay` element
 * from `document.body` when the last blocker is undone.
 * @example
 * blockUndo(); // paired with a prior blockUI()
 */
export declare function blockUndo(): void;
/**
 * Global runtime configuration for the Serenity client framework.
 *
 * @remarks
 * Implemented as a mutable singleton object. Values are typically set once during
 * application startup (e.g. in `ScriptInit.ts`) and read throughout the app.
 * {@link resetApplicationPath} and {@link resetCspNonce} re-read values from the DOM
 * and are called automatically on module load.
 * @example
 * Config.rootNamespaces.push("MyApp");
 * Config.emailAllowOnlyAscii = false;
 */
export declare const Config: {
    /**
     * Root path of the application, always starting and ending with `/` when read from DOM.
     *
     * @remarks
     * Initialized from `<link id="ApplicationPath" href="/mysite/">` in `_LayoutHead.cshtml`;
     * falls back to `"/"` if the element is absent or on the server. Change it at runtime
     * or call {@link resetApplicationPath} after dynamically updating the link element.
     * @example
     * // app hosted at http://localhost/mysite/
     * Config.applicationPath; // "/mysite/"
     */
    applicationPath: string;
    /**
     * Content Security Policy nonce to apply to dynamically created `<script>` / `<style>` tags.
     *
     * @remarks
     * Initialized from `<meta name="csp-nonce">` or the `nonce` attribute of existing
     * `<script>`/`<style>` elements via {@link resetCspNonce}; `null` when no nonce is present
     * or on the server. Helpers that inject markup should copy this value to the `nonce` attribute.
     */
    cspNonce: string;
    /**
     * Returns a fallback URL to redirect to when no explicit return URL is provided.
     *
     * @remarks
     * Default implementation returns {@link Config.applicationPath} regardless of purpose.
     * Override to provide per-purpose defaults (e.g. different landing pages after login vs. logout).
     * @param purpose - Optional hint such as `"login"` or `"logout"`.
     * @returns The URL to use as a return target.
     * @example
     * Config.defaultReturnUrl = (purpose) => purpose === "logout" ? "/Goodbye" : Config.applicationPath;
     */
    defaultReturnUrl: (purpose?: string) => string;
    /**
     * Whether e-mail validation should allow only ASCII characters.
     *
     * @remarks
     * `true` (default) rejects non-ASCII characters in the local/domain parts;
     * set to `false` to allow Unicode/IDN addresses.
     */
    emailAllowOnlyAscii: boolean;
    /**
     * Callback to lazily resolve a type that is not yet in the type registry.
     *
     * @remarks
     * Useful with code-splitting / lazy chunk loading. Called with the requested type key
     * and a `kind` hint (`"dialog"`, `"editor"`, `"enum"`, `"formatter"`, `"filtering"`, …).
     * May return the type synchronously or a `Promise` resolving to it; returning `null`/`undefined`
     * signals "not found". By default, it loads the types implementing `LazyLoadInclude` that are listed
     * in the JSON block rendered by `Html.LazyTypes()`, so wrap the existing value when overriding it.
     * @param typeKey - Full type name being requested, e.g. `"MyApp.MyEditor"`.
     * @param kind - Category of the type, used to narrow search/loading.
     * @param availabilityCheck - When true, only checks whether the type can be loaded, without loading it, and
     * should synchronously return a boolean. As the result is only checked for being truthy, a loader that doesn't
     * support this is considered to have a type whenever it returns something for it, which also loads it.
     * @returns The resolved type, a promise for it, or `null` if unavailable. With `availabilityCheck`, whether
     * the type can be loaded.
     * @example
     * Config.lazyTypeLoader = async (typeKey) => await import(`./editors/${typeKey}`);
     */
    lazyTypeLoader: (typeKey: string, kind: "dialog" | "editor" | "enum" | "formatter" | "filtering" | string, availabilityCheck?: boolean) => any | Promise<any>;
    /**
     * Root namespaces probed when resolving short type names.
     *
     * @remarks
     * When a type is requested as `"MyEditor"`, the registry first tries `"MyEditor"`,
     * then `"Serenity.MyEditor"`, then `"<each rootNamespace>.MyEditor"`.
     * Add your application namespace (e.g. `"MyApp"`) in `ScriptInit.ts` so short names resolve.
     * Defaults to `["Serenity"]`.
     * @example
     * Config.rootNamespaces.push("MyApp");
     */
    rootNamespaces: string[];
    /**
     * Optional handler invoked when a service call returns `NotAuthorized` / session expired.
     *
     * @remarks
     * If set, Serenity delegates the "not logged in" flow to this callback so you can
     * prompt the user, redirect to login, or refresh a token. When `null` (default),
     * the framework falls back to its built-in handling.
     * @example
     * Config.notLoggedInHandler = () => { getWindowLocation().href = "/Account/Login"; };
     */
    notLoggedInHandler: Function;
};
/**
 * Re-reads {@link Config.applicationPath} from the DOM.
 *
 * @remarks
 * Looks for `<link id="ApplicationPath">` and copies its `href`; falls back to `"/"`
 * if absent or when `document` is unavailable (SSR). Called once on module load;
 * call again after you change the link element at runtime.
 * @example
 * document.getElementById("ApplicationPath").href = "/newPath/";
 * resetApplicationPath();
 */
export declare function resetApplicationPath(): void;
/**
 * Re-reads {@link Config.cspNonce} from the DOM.
 *
 * @remarks
 * Probes in order: `<meta name="csp-nonce">` → `<script nonce>` → `<style nonce>`.
 * Sets `null` if none found or when `document` is unavailable. Called once on module load.
 */
export declare function resetCspNonce(): void;
/**
 * Makes the types that can be lazily loaded read again from the DOM when a type is next requested.
 *
 * @remarks
 * These are in the `<script id="LazyTypes">` JSON block rendered by `Html.LazyTypes()`, which maps
 * the urls of the modules that load the types implementing `LazyLoadInclude` to the keys of the types.
 */
export declare function resetLazyTypes(): void;
/**
 * Fluent builder for Serenity criteria expressions with completion support.
 *
 * @remarks
 * Extends `Array` so an instance itself acts as a field-reference token (e.g. `["Amount"]`).
 * Create instances via {@link Criteria}`("FieldName")` rather than `new CriteriaBuilder()`.
 * Each method returns a Serenity criteria tuple/array that can be combined with
 * {@link Criteria.and}, {@link Criteria.or}, {@link Criteria.join}, or the
 * {@link parseCriteria} parser. `bw` stands for "between" (inclusive).
 * @example
 * Criteria("Age").ge(18); // [["Age"], ">=", 18]
 * @example
 * Criteria("Status").in([1, 2, 3]); // [["Status"], "in", [[1, 2, 3]]]
 */
export declare class CriteriaBuilder extends Array {
    /**
     * Creates a BETWEEN (inclusive) criteria: `field >= from AND field <= to`.
     *
     * @param fromInclusive - Lower bound (inclusive).
     * @param toInclusive - Upper bound (inclusive).
     * @returns Composite criteria `[[field, ">=", from], "and", [field, "<=", to]]`.
     * @example
     * Criteria("Amount").bw(10, 20);
     */
    bw(fromInclusive: any, toInclusive: any): Array<any>;
    /**
     * Creates a `LIKE '%value%'` (contains) criteria.
     *
     * The value is treated as literal text: LIKE special characters are
     * escaped (see {@link escapeLikeWildcards}) and a 4-element array with
     * `ESCAPE '!'` is produced only when escaping was necessary, otherwise
     * a plain 3-element array, so older servers keep working.
     *
     * @param value - Substring to search for. Wrapped with `%` on both sides.
     * @returns Criteria `[field, "like", "%value%"]` or `[field, "like", "%value%", "!"]`.
     * @example
     * Criteria("Name").contains("ser"); // [["Name"], "like", "%ser%"]
     */
    contains(value: string): Array<any>;
    /**
     * Creates a `LIKE '%value'` (ends-with) criteria.
     *
     * The value is treated as literal text: LIKE special characters are
     * escaped (see {@link escapeLikeWildcards}) and a 4-element array with
     * `ESCAPE '!'` is produced only when escaping was necessary, otherwise
     * a plain 3-element array, so older servers keep working.
     *
     * @param value - Suffix to match. Prefixed with `%`.
     * @returns Criteria `[field, "like", "%value"]` or `[field, "like", "%value", "!"]`.
     * @example
     * Criteria("Email").endsWith("@example.com");
     */
    endsWith(value: string): Array<any>;
    /**
     * Creates an equality (`=`) criteria.
     *
     * @param value - Value to compare for equality.
     * @returns Criteria `[field, "=", value]`.
     * @example
     * Criteria("IsActive").eq(true);
     */
    eq(value: any): Array<any>;
    /**
     * Creates a greater-than (`>`) criteria.
     *
     * @param value - Lower exclusive bound.
     * @returns Criteria `[field, ">", value]`.
     */
    gt(value: any): Array<any>;
    /**
     * Creates a greater-than-or-equal (`>=`) criteria.
     *
     * @param value - Lower inclusive bound.
     * @returns Criteria `[field, ">=", value]`.
     */
    ge(value: any): Array<any>;
    /**
     * Creates an `IN` criteria.
     *
     * @param values - Array of allowed values. Wrapped as `[values]` per Serenity wire format.
     * @returns Criteria `[field, "in", [values]]`.
     * @example
     * Criteria("Status").in([1, 2]); // [["Status"], "in", [[1, 2]]]
     */
    in(values: any[]): Array<any>;
    /**
     * Creates an `IS NULL` criteria.
     *
     * @returns Criteria `["is null", field]`.
     */
    isNull(): Array<any>;
    /**
     * Creates an `IS NOT NULL` criteria.
     *
     * @returns Criteria `["is not null", field]`.
     */
    isNotNull(): Array<any>;
    /**
     * Creates a less-than-or-equal (`<=`) criteria.
     *
     * @param value - Upper inclusive bound.
     * @returns Criteria `[field, "<=", value]`.
     */
    le(value: any): Array<any>;
    /**
     * Creates a less-than (`<`) criteria.
     *
     * @param value - Upper exclusive bound.
     * @returns Criteria `[field, "<", value]`.
     */
    lt(value: any): Array<any>;
    /**
     * Creates a not-equal (`!=`) criteria.
     *
     * @param value - Value that the field must not equal.
     * @returns Criteria `[field, "!=", value]`.
     */
    ne(value: any): Array<any>;
    /**
     * Creates a `LIKE` criteria with the exact pattern provided.
     *
     * @param value - SQL LIKE pattern (use `%` / `_` wildcards as needed).
     * @returns Criteria `[field, "like", value]`.
     * @example
     * Criteria("Name").like("A%");
     */
    like(value: any): Array<any>;
    /**
     * Creates a `LIKE ... ESCAPE '!'` criteria with a pre-escaped mask.
     *
     * The mask must already be escaped (see {@link escapeLikeWildcards});
     * it is used as is. A 4-element array is produced only when the mask
     * contains the escape character, or a backslash, which MySQL and PostgreSQL
     * take as an escape character by default, otherwise a plain 3-element array,
     * so older servers keep working. For literal values prefer
     * {@link CriteriaBuilder.contains}, {@link CriteriaBuilder.startsWith}
     * or {@link CriteriaBuilder.endsWith}.
     *
     * @param mask - LIKE mask, already escaped for `!`.
     * @returns Criteria `[field, "like", mask]` or `[field, "like", mask, "!"]`.
     * @example
     * Criteria("Name").likeEscaped("%a!%b%"); // [["Name"], "like", "%a!%b%", "!"]
     */
    likeEscaped(mask: string): Array<any>;
    /**
     * Creates a `LIKE 'value%'` (starts-with) criteria.
     *
     * The value is treated as literal text: LIKE special characters are
     * escaped (see {@link escapeLikeWildcards}) and a 4-element array with
     * `ESCAPE '!'` is produced only when escaping was necessary, otherwise
     * a plain 3-element array, so older servers keep working.
     *
     * @param value - Prefix to match. Suffixed with `%`.
     * @returns Criteria `[field, "like", "value%"]` or `[field, "like", "value%", "!"]`.
     * @example
     * Criteria("Name").startsWith("Jo"); // [["Name"], "like", "Jo%"]
     */
    startsWith(value: string): Array<any>;
    /**
     * Creates a `NOT IN` criteria.
     *
     * @param values - Array of disallowed values. Wrapped as `[values]`.
     * @returns Criteria `[field, "not in", [values]]`.
     */
    notIn(values: any[]): Array<any>;
    /**
     * Creates a `NOT LIKE` criteria.
     *
     * @param value - SQL LIKE pattern that the field must not match.
     * @returns Criteria `[field, "not like", value]`.
     */
    notLike(value: any): Array<any>;
    /**
     * Creates a `NOT LIKE ... ESCAPE '!'` criteria with a pre-escaped mask.
     *
     * The mask must already be escaped (see {@link escapeLikeWildcards});
     * it is used as is. A 4-element array is produced only when the mask
     * contains the escape character, otherwise a plain 3-element array.
     *
     * @param mask - LIKE mask, already escaped for `!`.
     * @returns Criteria `[field, "not like", mask]` or `[field, "not like", mask, "!"]`.
     * @example
     * Criteria("Name").notLikeEscaped("%a!%b%"); // [["Name"], "not like", "%a!%b%", "!"]
     */
    notLikeEscaped(mask: string): Array<any>;
}
/**
 * Escapes a literal value for use in a LIKE pattern with the `!` escape character.
 *
 * The escape character itself is escaped first, then `%`, `_` and `[`.
 * A `]` outside a `[...]` class is literal on all supported dialects, so it is left as is.
 * The result must be used with `ESCAPE '!'` declared (see
 * {@link CriteriaBuilder.likeEscaped}), otherwise the escape character
 * matches itself instead of escaping.
 *
 * @param value - The literal value to escape.
 * @returns The escaped value, with no `%` affixes added.
 * @example
 * escapeLikeWildcards("50%"); // "50!%"
 */
export declare function escapeLikeWildcards(value: string): string;
/**
 * Parses a criteria expression string to Serenity criteria array format.
 *
 * @remarks
 * Supports named parameters via `@name` placeholders. Operator precedence is handled
 * via a shunting-yard pass; string literals use single quotes with `''` escaping.
 * @param expression - Expression text, e.g. `"A >= @p1 and B < @p2"`.
 * @param params - Dictionary mapping parameter names to values, e.g. `{ p1: 5, p2: 4 }`.
 * @returns Serenity criteria array, e.g. `[[["A"], ">=", 5], "and", [["B"], "<", 4]]`.
 * @example
 * `parseCriteria('A >= @p1 and B < @p2', { p1: 5, p2: 4 }) // [[[a], '>=' 5], 'and', [[b], '<', 4]]`
 */
export declare function parseCriteria(expression: string, params?: any): any[];
/**
 * Parses a tagged-template criteria expression to Serenity criteria array format.
 *
 * @remarks
 * Each interpolated value becomes an auto-named `@__N` parameter, avoiding manual
 * parameter dictionaries and SQL-injection-prone concatenation.
 * @param strings - Template string fragments.
 * @param values - Interpolated values (one per placeholder).
 * @returns Serenity criteria array.
 * @example
 * let a = 5, b = 4;
 * parseCriteria`A >= ${a} and B < ${b}`; // [[["A"], ">=", 5], "and", [["B"], "<", 4]]
 */
export declare function parseCriteria(strings: TemplateStringsArray, ...values: any[]): any[];
/**
 * String constants for every operator that can appear in a Serenity criteria expression.
 *
 * @remarks
 * Values match the wire-format tokens accepted by the server (e.g. `"="`, `"like"`,
 * `"is null"`). Exposed also as {@link Criteria.Operator} for convenience.
 */
export declare enum CriteriaOperator {
    /** Parentheses grouping `()` . */
    paren = "()",
    /** Logical NOT (`not`). */
    not = "not",
    /** IS NULL (`is null`). */
    isNull = "is null",
    /** IS NOT NULL (`is not null`). */
    isNotNull = "is not null",
    /** EXISTS (`exists`). */
    exists = "exists",
    /** Logical AND (`and`). */
    and = "and",
    /** Logical OR (`or`). */
    or = "or",
    /** Logical XOR (`xor`). */
    xor = "xor",
    /** Equality (`=`). */
    eq = "=",
    /** Not equal (`!=`). */
    ne = "!=",
    /** Greater than (`>`). */
    gt = ">",
    /** Greater than or equal (`>=`). */
    ge = ">=",
    /** Less than (`<`). */
    lt = "<",
    /** Less than or equal (`<=`). */
    le = "<=",
    /** IN (`in`). */
    in = "in",
    /** NOT IN (`not in`). */
    notIn = "not in",
    /** LIKE (`like`). */
    like = "like",
    /** NOT LIKE (`not like`). */
    notLike = "not like"
}
/**
 * Creates a fluent {@link CriteriaBuilder} for the given field.
 *
 * @remarks
 * The returned builder extends `Array` so it doubles as a field token. A prototype
 * fixup handles environments where subclassing `Array` is unreliable.
 * @param field - Field name / property key, e.g. `"Amount"` or `"Customer.Name"`.
 * @returns A {@link CriteriaBuilder} bound to the field.
 * @example
 * Criteria("Age").ge(18);
 * @example
 * Criteria("Name").contains("acme");
 */
export declare function Criteria(field: string): CriteriaBuilder;
/**
 * Helpers for composing and inspecting Serenity criteria arrays.
 *
 * @remarks
 * Criteria are plain arrays in the form `[left, operator, right]` (binary),
 * `[operator, operand]` (unary), or nested with `"and"`/`"or"` joiners.
 * The static helpers here handle empty-value short-circuiting so callers can
 * unconditionally combine optional filters.
 */
export declare namespace Criteria {
    /** Alias for {@link CriteriaOperator} — the set of valid operator tokens. */
    const Operator: typeof CriteriaOperator;
    /**
     * Returns `true` if the criteria is empty / falsy.
     *
     * @param c - Criteria array to test. `null`/`undefined` counts as empty.
     * @returns `true` if `c` is `null`, `undefined`, `[]`, or `[""]`.
     */
    function isEmpty(c: any[]): boolean;
    /**
     * Joins two criteria with an operator, skipping empty sides.
     *
     * @param c1 - Left criteria. If empty, `c2` is returned as-is.
     * @param op - Join operator, typically `"and"` or `"or"` / `"xor"`.
     * @param c2 - Right criteria. If empty, `c1` is returned as-is.
     * @returns `[c1, op, c2]` or whichever side is non-empty, if the other is empty.
     */
    function join(c1: any[], op: string, c2: any[]): any[];
    /**
     * Negates a criteria with the `not` operator.
     *
     * @param c - Criteria to negate.
     * @returns `["not", c]`.
     */
    function not(c: any[]): (string | any[])[];
    /**
     * Combines two or more criteria with `and`, skipping empty entries.
     *
     * @param c1 - First criteria.
     * @param c2 - Second criteria.
     * @param rest - Additional criteria joined incrementally with `and`.
     * @returns Combined criteria or the sole non-empty input if others are empty.
     */
    function and(c1: any[], c2: any[], ...rest: any[][]): any[];
    /**
     * Combines two or more criteria with `or`, skipping empty entries.
     *
     * @param c1 - First criteria.
     * @param c2 - Second criteria.
     * @param rest - Additional criteria joined incrementally with `or`.
     * @returns Combined criteria or the sole non-empty input if others are empty.
     */
    function or(c1: any[], c2: any[], ...rest: any[][]): any[];
    /**
     * Wraps a criteria in parentheses (compatibility helper).
     *
     * @remarks
     * Produces `["()", c]`. The server treats this as a grouping no-op but it can
     * preserve intended precedence when criteria are serialized. Returns `c` unchanged if empty.
     * @param c - Criteria to wrap.
     * @returns `["()", c]` or `c` if empty.
     */
    function paren(c: any[]): any[];
    /**
     * Creates an `UPPER(value)` function-call criteria.
     *
     * @param value - Function argument, typically a field criteria.
     * @returns Criteria `["function", ["UPPER", value]]`.
     * @example
     * Criteria.upper(Criteria("Name")); // ["function", ["UPPER", ["Name"]]]
     */
    function upper(value: any[]): any[];
    /**
     * Creates a function-call criteria. Function arguments use the same
     * criteria/value shapes as other criteria nodes. The server only accepts
     * function names registered with its criteria function factory.
     *
     * @param functionName - Name of the function.
     * @param args - Function arguments.
     * @returns Criteria `["function", [functionName, ...args]]`.
     * @example
     * Criteria.functionCall("COALESCE", Criteria("Name"), "unknown");
     * // ["function", ["COALESCE", ["Name"], "unknown"]]
     */
    function functionCall(functionName: string, ...args: any[]): any[];
    /**
     * Alias for {@link parseCriteria} — parses a criteria expression string or tagged template.
     *
     * @remarks
     * Accepts either `"A >= @p1"` with a params object, or a tagged template
     * `` Criteria.parse`A >= ${value}` ``. See {@link parseCriteria} for details.
     * @example
     * ```ts
     * Criteria.parse("A >= @p1 and B < @p2", { p1: 5, p2: 4 });
     * ```
     * @example
     * let a = 5, b = 4;
     * Criteria.parse`A >= ${a} and B < ${b}`;`
     */
    const parse: typeof parseCriteria;
}
/**
 * A debounced wrapper around a function `T` with helper methods.
 *
 * @typeParam T - The original function type being debounced.
 * @remarks
 * The callable signature applies debounce timing; {@link DebouncedFunction.clear}
 * cancels a pending invocation and {@link DebouncedFunction.flush} forces it to run now.
 * @example
 * const onResize = debounce(() => layout(), 150);
 * window.addEventListener("resize", onResize);
 * onResize.clear(); // cancel pending call
 */
export interface DebouncedFunction<T extends (...args: any[]) => any> {
    /**
     * Invokes the debounced function, applying debounce timing rules.
     *
     * @param args - Arguments forwarded to the original function `T`.
     * @returns Return value of the last immediate invocation, or `undefined` if the call was deferred / never invoked.
     */
    (...args: Parameters<T>): ReturnType<T> | undefined;
    /**
     * Cancels any pending (not yet fired) invocation.
     *
     * @example
     * const fn = debounce(save, 300);
     * fn(); fn.clear(); // save will not run
     */
    clear(): void;
    /**
     * Immediately invokes the pending debounced call (if any) and returns its result.
     *
     * @returns Return value of the flushed invocation, or the last invocation's return value if nothing was pending, or `undefined` if never invoked.
     * @example
     * const fn = debounce(save, 300);
     * fn(); fn.flush(); // save runs now instead of after 300 ms
     */
    flush(): ReturnType<T> | undefined;
}
/**
 * Creates a debounced function that delays invoking `func` until after `wait` ms have elapsed
 * since the last time it was invoked.
 *
 * @remarks
 * When `immediate` is `false` (default), `func` is invoked on the trailing edge after the quiet period.
 * When `immediate` is `true`, `func` is invoked on the leading edge and subsequent calls within
 * `wait` ms are ignored. The returned function exposes {@link DebouncedFunction.clear} to cancel
 * a pending trailing call and {@link DebouncedFunction.flush} to run it immediately. `wait` defaults to `100` ms.
 * @typeParam T - Type of the function to debounce.
 * @param func - Function to debounce.
 * @param wait - Delay in milliseconds to wait after the last call before invoking `func`. Defaults to `100`.
 * @param immediate - If `true`, trigger on the leading edge instead of the trailing edge. Defaults to `false`.
 * @returns Debounced wrapper with `clear` and `flush` helpers.
 * @example
 * const save = debounce(() => api.save(data), 500);
 * save(); save(); // only the last call triggers after 500 ms of quiet
 * @example
 * const track = debounce(() => analytics.send(), 200, true); // leading-edge
 * @example
 * const fn = debounce(() => console.log("hi"), 300);
 * fn(); fn.clear(); // cancels
 * fn(); fn.flush(); // forces immediate invocation
 */
export declare function debounce<T extends (...args: any) => any>(func: T, wait?: number, immediate?: boolean): DebouncedFunction<T>;
/**
 * Content that can be rendered as a toast/notification message or appended to the DOM.
 * Accepts plain strings, DOM elements (HTML/SVG/MathML) and document fragments, which are
 * handled by {@link appendToNode} and the notification helpers.
 */
export type RenderableContent = string | HTMLElement | SVGElement | MathMLElement | DocumentFragment;
/**
 * HTML-encodes a value by escaping `<`, `>`, `"`, `'`, and `&`.
 * @param s - Value to encode. Non-string values are coerced to string; `null`/`undefined` yields an empty string.
 * @returns The HTML-escaped string, safe for interpolation into HTML markup.
 * @example
 * ```ts
 * htmlEncode('<a href="x">a & b</a>'); // "&lt;a href=&quot;x&quot;&gt;a &amp; b&lt;/a&gt;"
 * ```
 */
export declare function htmlEncode(s: any): string;
/**
 * Toggles one or more CSS classes on an element, supporting space-separated lists.
 * When `cls` contains spaces it is split and each token is toggled individually.
 * @param el - Target element. No-op if falsy.
 * @param cls - Single class or space-separated class list to toggle. No-op if `null`/empty.
 * @param add - Force mode: `true` to add, `false` to remove, `undefined` to toggle.
 * @remarks Delegates to `Element.classList.toggle` per token, preserving existing classes.
 */
export declare function toggleClass(el: Element, cls: string, add?: boolean): void;
/**
 * Adds one or more CSS classes to an element.
 * @param el - Target element.
 * @param cls - Class name or space-separated list of class names to add.
 * @remarks Wraps {@link toggleClass} with `add=true`; no-ops for empty/null inputs.
 */
export declare function addClass(el: Element, cls: string): void;
/**
 * Removes one or more CSS classes from an element.
 * @param el - Target element.
 * @param cls - Class name or space-separated list of class names to remove.
 * @remarks Wraps {@link toggleClass} with `add=false`; no-ops for empty/null inputs.
 */
export declare function removeClass(el: Element, cls: string): void;
/**
 * Appends heterogeneous content to a parent node.
 * Handles strings (as text nodes), `Node` instances, array-like collections (recursively),
 * promise-like values (async placeholder replaced on resolve/reject), and primitive values via `Node.append`.
 * Falsy values `null`, `undefined`, and `false` are ignored.
 * @param parent - Target parent node to append into.
 * @param child - Content to append: a single value, array-like collection, `Node`, string, or `PromiseLike`.
 * @remarks Promise children insert a comment placeholder synchronously and replace it with the resolved fragment when settled.
 */
export declare function appendToNode(parent: ParentNode, child: any): void;
/**
 * Sanitizes a URL for safe use in `href`/`src` attributes.
 * Allows `http`, `https`, `mailto`, `ftp`, `tel`, `file`, `sms`, safe relative URLs, and safe `data:` image/video/audio URLs.
 * Preserves `about:blank` and `javascript:void(0)` idioms; otherwise prefixes unsafe values with `unsafe:`.
 * @param url - URL string to sanitize; trimmed before validation.
 * @returns A safe URL string, or `unsafe:<original>` if the input fails validation.
 * @example
 * ```ts
 * sanitizeUrl("javascript:alert(1)"); // "unsafe:javascript:alert(1)"
 * sanitizeUrl("/app/page?x=1"); // "/app/page?x=1"
 * ```
 */
export declare function sanitizeUrl(url: string): string;
/**
 * Gets the read-only state of a DOM element without consulting attached widgets.
 * Considers the `readonly` CSS class, the `disabled` attribute for `select`/`radio`/`checkbox`,
 * and the `readonly` attribute for other inputs.
 * @param el - Element to inspect. Returns `null` if `el` is `null`/`undefined`.
 * @returns `true` if read-only/disabled, `false` otherwise, or `null` when `el` is absent.
 */
export declare function getElementReadOnly(el: Element): boolean | null;
/**
 * Sets the read-only appearance and attribute on one or more elements without touching attached widgets.
 * Toggles the `readonly` CSS class and sets `disabled` (for `select`/`radio`/`checkbox`) or `readonly` (for other elements).
 * @param elements - Single element or array-like collection of elements. No-op if falsy.
 * @param value - `true` to make read-only/disabled, `false` to make editable.
 */
export declare function setElementReadOnly(elements: Element | ArrayLike<Element>, value: boolean): void;
/**
 * Parses a URL query string into a key/value map.
 * @param s - Query string to parse (without leading `?` is also accepted). When `undefined`, `getWindowLocation().search` is used.
 * @returns An object mapping decoded keys to decoded values. Keys without `=` map to their own name; malformed percent-encodings are skipped.
 * @example
 * ```ts
 * parseQueryString("a=1&b=hello%20world"); // { a: "1", b: "hello world" }
 * ```
 */
export declare function parseQueryString(s?: string): Record<string, string>;
/**
 * Checks whether a return URL is safe for redirects.
 * A safe URL is an address of this site that starts with exactly one `/`. It can't have backslashes, spaces, control characters, quotes, `<`, `>`, or `//` after the leading slash.
 * @param url - Candidate return URL to validate.
 * @returns `true` if the URL is safe to use as a redirect target, `false` otherwise.
 */
export declare function isSafeReturnUrl(url: string): boolean;
/**
 * Retrieves the `returnUrl` from the current query string, falling back to application config. The hash of the address is
 * added to one from the query string, unless it has its own, as a redirect to the login page keeps the hash of a link.
 * @param opt - Options controlling lookup behavior.
 * @param opt.queryOnly - When `true`, only the query string is checked; skips {@link Config.defaultReturnUrl}.
 * @param opt.ignoreUnsafe - When `true`, unsafe URLs are returned as-is; otherwise unsafe values are discarded (`null`).
 * @param opt.purpose - Purpose key forwarded to `Config.defaultReturnUrl` when no query-string value is found.
 * @returns The validated return URL, the configured default, or `null`/`undefined` if none is available or the query value is unsafe.
 */
export declare function getReturnUrl(opt?: {
    /** Whether to only consider the query string. If true, the function will not check the default return URL. */
    queryOnly?: boolean;
    /** Whether to ignore unsafe URLs. If false or null (default), the function will only return safe URLs. */
    ignoreUnsafe?: boolean;
    /** The purpose of the return URL. This can be used to determine the default return URL if none is found in the query string. */
    purpose?: string;
}): string;
/**
 * Escapes a string for safe use as a CSS identifier/selector.
 * Delegates to `CSS.escape` when available; otherwise implements the CSSOM spec polyfill.
 * @param selector - Raw selector/identifier to escape.
 * @returns The escaped selector string safe for `querySelector` and CSS rules.
 */
export declare function cssEscape(selector: string): string;
/**
 * Sanitizes an HTML string by stripping dangerous elements and attributes.
 * Preference order: SleekGrid sanitizer (`sleekgrid.formatterContext()?.sanitizer` or `sleekgrid.gridDefaults.sanitizer`), `DOMPurify.sanitize` if present, otherwise a built-in `DOMParser` implementation that removes elements like `script`/`iframe`/`object`/`form`/`style`/`link`/`base`/`meta` and SVG animations, and event-handler / unsafe-URL attributes.
 * Falls back to {@link htmlEncode} if `DOMParser` is unavailable or parsing throws.
 * @param dirtyHtml - Untrusted HTML markup to sanitize. Falsy values return an empty string; strings without HTML tags/entities are returned as-is (fast path).
 * @returns The sanitized HTML string safe for insertion via `innerHTML`.
 * @remarks This duplicates the basic DOM sanitizer logic so corelib works standalone with or without SleekGrid loaded.
 */
export declare function sanitizeHtml(dirtyHtml: string): string;
/**
 * Bootstrap contextual utility colors usable for icon/background styling.
 * Maps directly to `bg-*` / `text-*` CSS helper classes (e.g. `bg-primary`, `text-danger`).
 */
export type UtilityColor = "primary" | "secondary" | "success" | "danger" | "warning" | "info" | "light" | "dark" | "muted" | "white";
/**
 * Text color token for {@link textColor} / {@link faIcon} / {@link fabIcon}.
 * Extends {@link UtilityColor} with additional named CSS colors (`aqua`, `blue`, `fuschia`, `gray`, `green`, `light-blue`, `lime`, `maroon`, `navy`, `olive`, `orange`, `purple`, `red`, `teal`, `yellow`) that map to `text-*` utility classes.
 */
export type TextColor = UtilityColor | "aqua" | "blue" | "fuschia" | "gray" | "green" | "light-blue" | "lime" | "maroon" | "navy" | "olive" | "orange" | "purple" | "red" | "teal" | "yellow";
/**
 * Returns the Bootstrap background utility class for a {@link UtilityColor}.
 * @param color - Utility color token (e.g. `"primary"`, `"danger"`).
 * @returns CSS class name such as `"bg-primary"`.
 * @example
 * ```ts
 * bgColor("success"); // "bg-success"
 * ```
 */
export declare function bgColor(color: UtilityColor): string;
/**
 * Returns the text utility class for a {@link TextColor}.
 * @param color - Text color token.
 * @returns CSS class name such as `"text-primary"` or `"text-teal"`.
 * @example
 * ```ts
 * textColor("warning"); // "text-warning"
 * ```
 */
export declare function textColor(color: TextColor): string;
/**
 * Builds the CSS class string for a Font Awesome (solid/regular) icon.
 * @param key - Icon key from {@link faIconKey} (without the `fa-` prefix).
 * @param color - Optional {@link TextColor} appended as a `text-*` class.
 * @returns Class string such as `"fa fa-home"` or `"fa fa-home text-danger"`.
 * @example
 * ```ts
 * faIcon("home"); // "fa fa-home"
 * faIcon("home", "primary"); // "fa fa-home text-primary"
 * ```
 */
export declare function faIcon(key: faIconKey, color?: TextColor): string;
/**
 * Builds the CSS class string for a Font Awesome Brands icon.
 * @param key - Brand icon key from {@link fabIconKey} (without the `fa-` prefix).
 * @param color - Optional {@link TextColor} appended as a `text-*` class.
 * @returns Class string such as `"fab fa-github"` or `"fab fa-github text-muted"`.
 * @example
 * ```ts
 * fabIcon("github"); // "fab fa-github"
 * ```
 */
export declare function fabIcon(key: fabIconKey, color?: TextColor): string;
/**
 * Strongly-typed union of known Font Awesome class strings (`fa fa-*` or `fab fa-*`).
 * Provides compile-time completion for recognized icon names; use {@link AnyIconClass} to allow arbitrary strings as well.
 */
export type KnownIconClass = `fa fa-${faIconKey}` | `fab fa-${fabIconKey}`;
/**
 * Icon class type that accepts either a {@link KnownIconClass} (with completions) or any custom string class.
 * The `(string & {})` trick preserves autocomplete for known values while still allowing arbitrary classes.
 */
export type AnyIconClass = KnownIconClass | (string & {});
/**
 * Flexible icon class input accepted by {@link iconClassName}: a single {@link AnyIconClass} string or an array of them.
 */
export type IconClassName = AnyIconClass | (AnyIconClass[]);
/**
 * Normalizes an {@link IconClassName} to a single space-joined class string, adding a missing `fa` prefix.
 * @param icon - Single icon class or array of classes. Falsy/empty values are returned as-is.
 * @returns Normalized CSS class string suitable for an `<i>` element.
 * @remarks If `icon` starts with `fa-` but lacks an explicit `fa` token, `"fa "` is prepended.
 * @example
 * ```ts
 * iconClassName("fa-home"); // "fa fa-home"
 * iconClassName(["fa fa-home", "text-primary"]); // "fa fa-home text-primary"
 * ```
 */
export declare function iconClassName(icon: IconClassName): string;
/**
 * Union of Font Awesome (solid/regular) icon keys (without the `fa-` prefix).
 * Generated from the Line-Awesome / Font Awesome catalog; used by {@link faIcon} and {@link KnownIconClass}.
 */
export type faIconKey = "ad" | "address-book" | "address-card" | "adjust" | "air-freshener" | "align-center" | "align-justify" | "align-left" | "align-right" | "allergies" | "ambulance" | "american-sign-language-interpreting" | "anchor" | "angle-double-down" | "angle-double-left" | "angle-double-right" | "angle-double-up" | "angle-down" | "angle-left" | "angle-right" | "angle-up" | "angry" | "ankh" | "apple-alt" | "archive" | "archway" | "arrow-alt-circle-down" | "arrow-alt-circle-left" | "arrow-alt-circle-right" | "arrow-alt-circle-up" | "arrow-circle-down" | "arrow-circle-left" | "arrow-circle-right" | "arrow-circle-up" | "arrow-down" | "arrow-left" | "arrow-right" | "arrow-up" | "arrows-alt" | "arrows-alt-h" | "arrows-alt-v" | "assistive-listening-systems" | "asterisk" | "at" | "atlas" | "atom" | "audio-description" | "award" | "baby" | "baby-carriage" | "backspace" | "backward" | "bacon" | "balance-scale" | "balance-scale-left" | "balance-scale-right" | "ban" | "band-aid" | "barcode" | "bars" | "baseball-ball" | "basketball-ball" | "bath" | "battery-empty" | "battery-full" | "battery-half" | "battery-quarter" | "battery-three-quarters" | "bed" | "beer" | "bell" | "bell-o" | "bell-slash" | "bezier-curve" | "bible" | "bicycle" | "biking" | "binoculars" | "biohazard" | "birthday-cake" | "blender" | "blender-phone" | "blind" | "blog" | "bold" | "bolt" | "bomb" | "bone" | "bong" | "book" | "book-dead" | "book-medical" | "book-open" | "book-reader" | "bookmark" | "border-all" | "border-none" | "border-style" | "bowling-ball" | "box" | "box-open" | "boxes" | "braille" | "brain" | "bread-slice" | "briefcase" | "briefcase-medical" | "broadcast-tower" | "broom" | "brush" | "bug" | "building" | "bullhorn" | "bullseye" | "burn" | "bus" | "bus-alt" | "business-time" | "calculator" | "calendar" | "calendar-alt" | "calendar-check" | "calendar-day" | "calendar-minus" | "calendar-plus" | "calendar-times" | "calendar-week" | "camera" | "camera-retro" | "campground" | "candy-cane" | "cannabis" | "capsules" | "car" | "car-alt" | "car-battery" | "car-crash" | "car-side" | "caret-down" | "caret-left" | "caret-right" | "caret-square-down" | "caret-square-left" | "caret-square-right" | "caret-square-up" | "caret-up" | "carrot" | "cart-arrow-down" | "cart-plus" | "cash-register" | "cat" | "certificate" | "chair" | "chalkboard" | "chalkboard-teacher" | "charging-station" | "chart-area" | "chart-bar" | "chart-line" | "chart-pie" | "check" | "check-circle" | "check-double" | "check-square" | "cheese" | "chess" | "chess-bishop" | "chess-board" | "chess-king" | "chess-knight" | "chess-pawn" | "chess-queen" | "chess-rook" | "chevron-circle-down" | "chevron-circle-left" | "chevron-circle-right" | "chevron-circle-up" | "chevron-down" | "chevron-left" | "chevron-right" | "chevron-up" | "child" | "church" | "circle" | "circle-notch" | "city" | "clinic-medical" | "clipboard" | "clipboard-check" | "clipboard-list" | "clock" | "clock-o" | "clone" | "closed-captioning" | "cloud" | "cloud-download-alt" | "cloud-meatball" | "cloud-moon" | "cloud-moon-rain" | "cloud-rain" | "cloud-showers-heavy" | "cloud-sun" | "cloud-sun-rain" | "cloud-upload-alt" | "cocktail" | "code" | "code-branch" | "coffee" | "cog" | "cogs" | "coins" | "columns" | "comment" | "comment-alt" | "comment-dollar" | "comment-dots" | "comment-medical" | "comment-slash" | "comments" | "comments-dollar" | "compact-disc" | "compass" | "compress" | "compress-arrows-alt" | "concierge-bell" | "cookie" | "cookie-bite" | "copy" | "copyright" | "couch" | "credit-card" | "crop" | "crop-alt" | "cross" | "crosshairs" | "crow" | "crown" | "crutch" | "cube" | "cubes" | "cut" | "database" | "deaf" | "democrat" | "desktop" | "dharmachakra" | "diagnoses" | "dice" | "dice-d20" | "dice-d6" | "dice-five" | "dice-four" | "dice-one" | "dice-six" | "dice-three" | "dice-two" | "digital-tachograph" | "directions" | "divide" | "dizzy" | "dna" | "dog" | "dollar-sign" | "dolly" | "dolly-flatbed" | "donate" | "door-closed" | "door-open" | "dot-circle" | "dove" | "download" | "drafting-compass" | "dragon" | "draw-polygon" | "drum" | "drum-steelpan" | "drumstick-bite" | "dumbbell" | "dumpster" | "dumpster-fire" | "dungeon" | "edit" | "egg" | "eject" | "ellipsis-h" | "ellipsis-v" | "envelope" | "envelope-o" | "envelope-open" | "envelope-open-text" | "envelope-square" | "equals" | "eraser" | "ethernet" | "euro-sign" | "exchange-alt" | "exclamation" | "exclamation-circle" | "exclamation-triangle" | "expand" | "expand-arrows-alt" | "external-link-alt" | "external-link-square-alt" | "eye" | "eye-dropper" | "eye-slash" | "fan" | "fast-backward" | "fast-forward" | "fax" | "feather" | "feather-alt" | "female" | "fighter-jet" | "file" | "file-alt" | "file-archive" | "file-audio" | "file-code" | "file-contract" | "file-csv" | "file-download" | "file-excel" | "file-excel-o" | "file-export" | "file-image" | "file-import" | "file-invoice" | "file-invoice-dollar" | "file-medical" | "file-medical-alt" | "file-pdf" | "file-pdf-o" | "file-powerpoint" | "file-prescription" | "file-signature" | "file-upload" | "file-text" | "file-text-o" | "file-video" | "file-word" | "fill" | "fill-drip" | "film" | "filter" | "fingerprint" | "fire" | "floppy-o" | "fire-alt" | "fire-extinguisher" | "first-aid" | "fish" | "fist-raised" | "flag" | "flag-checkered" | "flag-usa" | "flask" | "flushed" | "folder" | "folder-minus" | "folder-open" | "folder-open-o" | "folder-plus" | "font" | "football-ball" | "forward" | "frog" | "frown" | "frown-open" | "funnel-dollar" | "futbol" | "gamepad" | "gas-pump" | "gavel" | "gem" | "genderless" | "ghost" | "gift" | "gifts" | "glass-cheers" | "glass-martini" | "glass-martini-alt" | "glass-whiskey" | "glasses" | "globe" | "globe-africa" | "globe-americas" | "globe-asia" | "globe-europe" | "golf-ball" | "gopuram" | "graduation-cap" | "greater-than" | "greater-than-equal" | "grimace" | "grin" | "grin-alt" | "grin-beam" | "grin-beam-sweat" | "grin-hearts" | "grin-squint" | "grin-squint-tears" | "grin-stars" | "grin-tears" | "grin-tongue" | "grin-tongue-squint" | "grin-tongue-wink" | "grin-wink" | "grip-horizontal" | "grip-lines" | "grip-lines-vertical" | "grip-vertical" | "guitar" | "h-square" | "hamburger" | "hammer" | "hamsa" | "hand-holding" | "hand-holding-heart" | "hand-holding-usd" | "hand-lizard" | "hand-middle-finger" | "hand-paper" | "hand-peace" | "hand-point-down" | "hand-point-left" | "hand-point-right" | "hand-point-up" | "hand-pointer" | "hand-rock" | "hand-scissors" | "hand-spock" | "hands" | "hands-helping" | "handshake" | "hanukiah" | "hard-hat" | "hashtag" | "hat-cowboy" | "hat-cowboy-side" | "hat-wizard" | "haykal" | "hdd" | "heading" | "headphones" | "headphones-alt" | "headset" | "heart" | "heart-broken" | "heartbeat" | "helicopter" | "highlighter" | "hiking" | "hippo" | "history" | "hockey-puck" | "holly-berry" | "home" | "horse" | "horse-head" | "hospital" | "hospital-alt" | "hospital-symbol" | "hot-tub" | "hotdog" | "hotel" | "hourglass" | "hourglass-end" | "hourglass-half" | "hourglass-start" | "house-damage" | "hryvnia" | "i-cursor" | "ice-cream" | "icicles" | "icons" | "id-badge" | "id-card" | "id-card-alt" | "igloo" | "image" | "images" | "inbox" | "indent" | "industry" | "infinity" | "info" | "info-circle" | "italic" | "jedi" | "joint" | "journal-whills" | "kaaba" | "key" | "keyboard" | "khanda" | "kiss" | "kiss-beam" | "kiss-wink-heart" | "kiwi-bird" | "landmark" | "language" | "laptop" | "laptop-code" | "laptop-medical" | "laugh" | "laugh-beam" | "laugh-squint" | "laugh-wink" | "layer-group" | "leaf" | "lemon" | "less-than" | "less-than-equal" | "level-down-alt" | "level-up-alt" | "life-ring" | "lightbulb" | "link" | "lira-sign" | "list" | "list-alt" | "list-ol" | "list-ul" | "location-arrow" | "lock" | "lock-open" | "long-arrow-alt-down" | "long-arrow-alt-left" | "long-arrow-alt-right" | "long-arrow-alt-up" | "low-vision" | "luggage-cart" | "magic" | "magnet" | "mail-bulk" | "mail-forward" | "mail-reply" | "male" | "map" | "map-marked" | "map-marked-alt" | "map-marker" | "map-marker-alt" | "map-pin" | "map-signs" | "marker" | "mars" | "mars-double" | "mars-stroke" | "mars-stroke-h" | "mars-stroke-v" | "mask" | "medal" | "medkit" | "meh" | "meh-blank" | "meh-rolling-eyes" | "memory" | "menorah" | "mercury" | "meteor" | "microchip" | "microphone" | "microphone-alt" | "microphone-alt-slash" | "microphone-slash" | "microscope" | "minus" | "minus-circle" | "minus-square" | "mitten" | "mobile" | "mobile-alt" | "money-bill" | "money-bill-alt" | "money-bill-wave" | "money-bill-wave-alt" | "money-check" | "money-check-alt" | "monument" | "moon" | "mortar-pestle" | "mosque" | "motorcycle" | "mountain" | "mouse" | "mouse-pointer" | "mug-hot" | "music" | "network-wired" | "neuter" | "newspaper" | "not-equal" | "notes-medical" | "object-group" | "object-ungroup" | "oil-can" | "om" | "otter" | "outdent" | "pager" | "paint-brush" | "paint-roller" | "palette" | "pallet" | "paper-plane" | "paperclip" | "parachute-box" | "paragraph" | "parking" | "passport" | "pastafarianism" | "paste" | "pause" | "pause-circle" | "paw" | "peace" | "pen" | "pen-alt" | "pen-fancy" | "pen-nib" | "pen-square" | "pencil-alt" | "pencil-ruler" | "pencil-square-o" | "people-carry" | "pepper-hot" | "percent" | "percentage" | "person-booth" | "phone" | "phone-alt" | "phone-slash" | "phone-square" | "phone-square-alt" | "phone-volume" | "photo-video" | "piggy-bank" | "pills" | "pizza-slice" | "place-of-worship" | "plane" | "plane-arrival" | "plane-departure" | "play" | "play-circle" | "plug" | "plus" | "plus-circle" | "plus-square" | "podcast" | "poll" | "poll-h" | "poo" | "poo-storm" | "poop" | "portrait" | "pound-sign" | "power-off" | "pray" | "praying-hands" | "prescription" | "prescription-bottle" | "prescription-bottle-alt" | "print" | "procedures" | "project-diagram" | "puzzle-piece" | "qrcode" | "question" | "question-circle" | "quidditch" | "quote-left" | "quote-right" | "quran" | "radiation" | "radiation-alt" | "rainbow" | "random" | "receipt" | "record-vinyl" | "recycle" | "redo" | "refresh" | "redo-alt" | "registered" | "remove-format" | "reply" | "reply-all" | "republican" | "restroom" | "retweet" | "ribbon" | "ring" | "road" | "robot" | "rocket" | "route" | "rss" | "rss-square" | "ruble-sign" | "ruler" | "ruler-combined" | "ruler-horizontal" | "ruler-vertical" | "running" | "rupee-sign" | "sad-cry" | "sad-tear" | "satellite" | "satellite-dish" | "save" | "school" | "screwdriver" | "scroll" | "sd-card" | "search" | "search-dollar" | "search-location" | "search-minus" | "search-plus" | "seedling" | "server" | "shapes" | "share" | "share-alt" | "share-alt-square" | "share-square" | "shekel-sign" | "shield-alt" | "ship" | "shipping-fast" | "shoe-prints" | "shopping-bag" | "shopping-basket" | "shopping-cart" | "shower" | "shuttle-van" | "sign" | "sign-in-alt" | "sign-language" | "sign-out" | "sign-out-alt" | "signal" | "signature" | "sim-card" | "sitemap" | "skating" | "skiing" | "skiing-nordic" | "skull" | "skull-crossbones" | "slash" | "sleigh" | "sliders-h" | "smile" | "smile-beam" | "smile-wink" | "smog" | "smoking" | "smoking-ban" | "sms" | "snowboarding" | "snowflake" | "snowman" | "snowplow" | "socks" | "solar-panel" | "sort" | "sort-alpha-down" | "sort-alpha-down-alt" | "sort-alpha-up" | "sort-alpha-up-alt" | "sort-amount-down" | "sort-amount-down-alt" | "sort-amount-up" | "sort-amount-up-alt" | "sort-down" | "sort-numeric-down" | "sort-numeric-down-alt" | "sort-numeric-up" | "sort-numeric-up-alt" | "sort-up" | "spa" | "space-shuttle" | "spell-check" | "spider" | "spinner" | "splotch" | "spray-can" | "square" | "square-full" | "square-root-alt" | "stamp" | "star" | "star-and-crescent" | "star-half" | "star-half-alt" | "star-o" | "star-of-david" | "star-of-life" | "step-backward" | "step-forward" | "stethoscope" | "sticky-note" | "stop" | "stop-circle" | "stopwatch" | "store" | "store-alt" | "stream" | "street-view" | "strikethrough" | "stroopwafel" | "subscript" | "subway" | "suitcase" | "suitcase-rolling" | "sun" | "superscript" | "surprise" | "swatchbook" | "swimmer" | "swimming-pool" | "synagogue" | "sync" | "sync-alt" | "syringe" | "table" | "table-tennis" | "tablet" | "tablet-alt" | "tablets" | "tachometer-alt" | "tag" | "tags" | "tape" | "tasks" | "taxi" | "teeth" | "teeth-open" | "temperature-high" | "temperature-low" | "tenge" | "terminal" | "text-height" | "text-width" | "th" | "th-large" | "th-list" | "theater-masks" | "thermometer" | "thermometer-empty" | "thermometer-full" | "thermometer-half" | "thermometer-quarter" | "thermometer-three-quarters" | "thumbs-down" | "thumbs-up" | "thumbtack" | "ticket-alt" | "times" | "times-circle" | "tint" | "tint-slash" | "tired" | "toggle-off" | "toggle-on" | "toilet" | "toilet-paper" | "toolbox" | "tools" | "tooth" | "torah" | "torii-gate" | "tractor" | "trademark" | "traffic-light" | "train" | "tram" | "transgender" | "transgender-alt" | "trash" | "trash-alt" | "trash-o" | "trash-restore" | "trash-restore-alt" | "tree" | "trophy" | "truck" | "truck-loading" | "truck-monster" | "truck-moving" | "truck-pickup" | "tshirt" | "tty" | "tv" | "umbrella" | "umbrella-beach" | "underline" | "undo" | "undo-alt" | "universal-access" | "university" | "unlink" | "unlock" | "unlock-alt" | "upload" | "user" | "user-alt" | "user-alt-slash" | "user-astronaut" | "user-check" | "user-circle" | "user-clock" | "user-cog" | "user-edit" | "user-friends" | "user-graduate" | "user-injured" | "user-lock" | "user-md" | "user-minus" | "user-ninja" | "user-nurse" | "user-plus" | "user-secret" | "user-shield" | "user-slash" | "user-tag" | "user-tie" | "user-times" | "users" | "users-cog" | "utensil-spoon" | "utensils" | "vector-square" | "venus" | "venus-double" | "venus-mars" | "vial" | "vials" | "video" | "video-slash" | "vihara" | "voicemail" | "volleyball-ball" | "volume-down" | "volume-mute" | "volume-off" | "volume-up" | "vote-yea" | "vr-cardboard" | "walking" | "wallet" | "warehouse" | "water" | "wave-square" | "weight" | "weight-hanging" | "wheelchair" | "wifi" | "wind" | "window-close" | "window-maximize" | "window-minimize" | "window-restore" | "wine-bottle" | "wine-glass" | "wine-glass-alt" | "won-sign" | "wrench" | "x-ray" | "yen-sign" | "yin-yang";
/**
 * Union of Font Awesome Brands icon keys (without the `fa-` prefix).
 * Used by {@link fabIcon} and {@link KnownIconClass} for brand icons such as `"github"`, `"twitter"`, etc.
 */
export type fabIconKey = "500px" | "accessible-icon" | "accusoft" | "acquisitions-incorporated" | "adn" | "adobe" | "adversal" | "affiliatetheme" | "airbnb" | "algolia" | "alipay" | "amazon" | "amazon-pay" | "amilia" | "android" | "angellist" | "angrycreative" | "angular" | "app-store" | "app-store-ios" | "apper" | "apple" | "apple-pay" | "artstation" | "asymmetrik" | "atlassian" | "audible" | "autoprefixer" | "avianex" | "aviato" | "aws" | "bandcamp" | "battle-net" | "behance" | "behance-square" | "bimobject" | "bitbucket" | "bitcoin" | "bity" | "black-tie" | "blackberry" | "blogger" | "blogger-b" | "bluetooth" | "bluetooth-b" | "bootstrap" | "btc" | "buffer" | "buromobelexperte" | "buy-n-large" | "buysellads" | "canadian-maple-leaf" | "cc-amazon-pay" | "cc-amex" | "cc-apple-pay" | "cc-diners-club" | "cc-discover" | "cc-jcb" | "cc-mastercard" | "cc-paypal" | "cc-stripe" | "cc-visa" | "centercode" | "centos" | "chrome" | "chromecast" | "cloudscale" | "cloudsmith" | "cloudversify" | "codepen" | "codiepie" | "confluence" | "connectdevelop" | "contao" | "cotton-bureau" | "cpanel" | "creative-commons" | "creative-commons-by" | "creative-commons-nc" | "creative-commons-nc-eu" | "creative-commons-nc-jp" | "creative-commons-nd" | "creative-commons-pd" | "creative-commons-pd-alt" | "creative-commons-remix" | "creative-commons-sa" | "creative-commons-sampling" | "creative-commons-sampling-plus" | "creative-commons-share" | "creative-commons-zero" | "critical-role" | "css3" | "css3-alt" | "cuttlefish" | "d-and-d" | "d-and-d-beyond" | "dashcube" | "delicious" | "deploydog" | "deskpro" | "dev" | "deviantart" | "dhl" | "diaspora" | "digg" | "digital-ocean" | "discord" | "discourse" | "dochub" | "docker" | "draft2digital" | "dribbble" | "dribbble-square" | "dropbox" | "drupal" | "dyalog" | "earlybirds" | "ebay" | "edge" | "elementor" | "ello" | "ember" | "empire" | "envira" | "erlang" | "ethereum" | "etsy" | "evernote" | "expeditedssl" | "facebook" | "facebook-f" | "facebook-messenger" | "facebook-square" | "fantasy-flight-games" | "fedex" | "fedora" | "figma" | "firefox" | "first-order" | "first-order-alt" | "firstdraft" | "flickr" | "flipboard" | "fly" | "font-awesome" | "font-awesome-alt" | "font-awesome-flag" | "fonticons" | "fonticons-fi" | "fort-awesome" | "fort-awesome-alt" | "forumbee" | "foursquare" | "free-code-camp" | "freebsd" | "fulcrum" | "galactic-republic" | "galactic-senate" | "get-pocket" | "gg" | "gg-circle" | "git" | "git-alt" | "git-square" | "github" | "github-alt" | "github-square" | "gitkraken" | "gitlab" | "gitter" | "glide" | "glide-g" | "gofore" | "goodreads" | "goodreads-g" | "google" | "google-drive" | "google-play" | "google-plus" | "google-plus-g" | "google-plus-square" | "google-wallet" | "gratipay" | "grav" | "gripfire" | "grunt" | "gulp" | "hacker-news" | "hacker-news-square" | "hackerrank" | "hips" | "hire-a-helper" | "hooli" | "hornbill" | "hotjar" | "houzz" | "html5" | "hubspot" | "imdb" | "instagram" | "intercom" | "internet-explorer" | "invision" | "ioxhost" | "itch-io" | "itunes" | "itunes-note" | "java" | "jedi-order" | "jenkins" | "jira" | "joget" | "joomla" | "js" | "js-square" | "jsfiddle" | "kaggle" | "keybase" | "keycdn" | "kickstarter" | "kickstarter-k" | "korvue" | "laravel" | "lastfm" | "lastfm-square" | "leanpub" | "less" | "line" | "linkedin" | "linkedin-in" | "linode" | "linux" | "lyft" | "magento" | "mailchimp" | "mandalorian" | "markdown" | "mastodon" | "maxcdn" | "mdb" | "medapps" | "medium" | "medium-m" | "medrt" | "meetup" | "megaport" | "mendeley" | "microsoft" | "mix" | "mixcloud" | "mizuni" | "modx" | "monero" | "napster" | "neos" | "nimblr" | "node" | "node-js" | "npm" | "ns8" | "nutritionix" | "odnoklassniki" | "odnoklassniki-square" | "old-republic" | "opencart" | "openid" | "opera" | "optin-monster" | "orcid" | "osi" | "page4" | "pagelines" | "palfed" | "patreon" | "paypal" | "penny-arcade" | "periscope" | "phabricator" | "phoenix-framework" | "phoenix-squadron" | "php" | "pied-piper" | "pied-piper-alt" | "pied-piper-hat" | "pied-piper-pp" | "pinterest" | "pinterest-p" | "pinterest-square" | "playstation" | "product-hunt" | "pushed" | "python" | "qq" | "quinscape" | "quora" | "r-project" | "raspberry-pi" | "ravelry" | "react" | "reacteurope" | "readme" | "rebel" | "red-river" | "reddit" | "reddit-alien" | "reddit-square" | "redhat" | "renren" | "replyd" | "researchgate" | "resolving" | "rev" | "rocketchat" | "rockrms" | "safari" | "salesforce" | "sass" | "schlix" | "scribd" | "searchengin" | "sellcast" | "sellsy" | "servicestack" | "shirtsinbulk" | "shopware" | "simplybuilt" | "sistrix" | "sith" | "sketch" | "skyatlas" | "skype" | "slack" | "slack-hash" | "slideshare" | "snapchat" | "snapchat-ghost" | "snapchat-square" | "soundcloud" | "sourcetree" | "speakap" | "speaker-deck" | "spotify" | "squarespace" | "stack-exchange" | "stack-overflow" | "stackpath" | "staylinked" | "steam" | "steam-square" | "steam-symbol" | "sticker-mule" | "strava" | "stripe" | "stripe-s" | "studiovinari" | "stumbleupon" | "stumbleupon-circle" | "superpowers" | "supple" | "suse" | "swift" | "symfony" | "teamspeak" | "telegram" | "telegram-plane" | "tencent-weibo" | "the-red-yeti" | "themeco" | "themeisle" | "think-peaks" | "trade-federation" | "trello" | "tripadvisor" | "tumblr" | "tumblr-square" | "twitch" | "twitter" | "twitter-square" | "typo3" | "uber" | "ubuntu" | "uikit" | "umbraco" | "uniregistry" | "untappd" | "ups" | "usb" | "usps" | "ussunnah" | "vaadin" | "viacoin" | "viadeo" | "viadeo-square" | "viber" | "vimeo" | "vimeo-square" | "vimeo-v" | "vine" | "vk" | "vnv" | "vuejs" | "waze" | "weebly" | "weibo" | "weixin" | "whatsapp" | "whatsapp-square" | "whmcs" | "wikipedia-w" | "windows" | "wix" | "wizards-of-the-coast" | "wolf-pack-battalion" | "wordpress" | "wordpress-simple" | "wpbeginner" | "wpexplorer" | "wpforms" | "wpressr" | "xbox" | "xing" | "xing-square" | "y-combinator" | "yahoo" | "yammer" | "yandex" | "yandex-international" | "yarn" | "yelp" | "yoast" | "youtube" | "youtube-square" | "zhihu";
/**
 * The icons the framework uses for the purposes shared between its widgets and pages, e.g. the buttons of the grids
 * and dialogs, see {@link commonIcons}. A package can add the icons of its own purposes by declaration merging:
 * ```ts
 * declare module "@serenity-is/corelib" {
 *     interface CommonIcons { pin: string; }
 * }
 * commonIcons.pin ??= faIcon("thumb-tack");
 * ```
 */
export interface CommonIcons {
    /** Adding a record or item, e.g. the new record button of a grid, see `CommonActionKeys.Add`. */
    add: string;
    /** The apply changes button of a dialog, see `CommonActionKeys.ApplyChanges`. */
    applyChanges: string;
    /** Clearing a value or filters, e.g. a clear filters button. */
    clear: string;
    /** A button that opens the menu of the actions of a card, or of something else that is not a row, e.g. a dialog. */
    cardActions: string;
    /** The clone button of a dialog, see `CommonActionKeys.Clone`. */
    clone: string;
    /** Closing something, e.g. the close button in the title bar of a dialog, or of a details pane. */
    close: string;
    /** What collapses an expanded section, e.g. a category of a property grid. */
    collapse: string;
    /** Opening the column picker of a grid, see `CommonActionKeys.ColumnPicker`. */
    columnPicker: string;
    /** Copying something, e.g. a text to the clipboard. */
    copy: string;
    /** Deleting a record or item, e.g. the delete button of a dialog, see `CommonActionKeys.Delete`. */
    delete: string;
    /** Downloading or exporting, e.g. a link that downloads a file. */
    download: string;
    /** The handle an item is dragged by, e.g. a column in the column picker. */
    dragHandle: string;
    /** Editing a record or item, e.g. the edit button of a row. */
    edit: string;
    /** Switching to edit mode, i.e. the edit button of a dialog in view mode, see `CommonActionKeys.Edit`. */
    editMode: string;
    /** Filtering, e.g. the edit filter button of a grid, see `CommonActionKeys.EditFilter`. */
    editFilter: string;
    /** What expands a collapsed section, e.g. a category of a property grid. */
    expand: string;
    /** A link that opens somewhere else, e.g. the record of an entry. */
    externalLink: string;
    /** The toggle of a grid that shows the deleted records, see `CommonActionKeys.IncludeDeleted`. */
    includeDeleted: string;
    /** A note that informs. */
    info: string;
    /** Translating, e.g. the translations of a localizable field. */
    localization: string;
    /** The maximize button in the title bar of a dialog. */
    maximize: string;
    /** The button of the actions menu of a toolbar, which has the buttons that are `inActionsMenu`. */
    moreActions: string;
    /** Going to the next page or step. */
    next: string;
    /** Going to the previous page or step, or back. */
    previous: string;
    /** Printing, or running a report. */
    print: string;
    /** Loading again, e.g. the refresh button of a grid, see `CommonActionKeys.Refresh`. */
    refresh: string;
    /** A button that opens the menu of the actions of a row, or of a record. */
    rowActions: string;
    /** Putting something back to its defaults, e.g. the columns in the column picker. */
    restoreDefaults: string;
    /** The restore button in the title bar of a maximized dialog. */
    restoreWindow: string;
    /** Saving, e.g. the save button of a page or of an edited row. */
    save: string;
    /** The save button of a dialog, see `CommonActionKeys.SaveAndClose`. */
    saveAndClose: string;
    /** Searching, e.g. in a search box, or when a search finds nothing. */
    search: string;
    /** Something that succeeded or is complete. */
    success: string;
    /** Undoing a change. */
    undo: string;
    /** Uploading or importing. */
    upload: string;
    /** A warning, e.g. in a cell whose formatter could not be loaded. */
    warning: string;
}
/**
 * The CSS classes of the icons the framework uses for the purposes shared between its widgets and pages. They are
 * read when something renders, so an application can replace an icon everywhere at once in its script
 * initialization, e.g. to use another icon set:
 * ```ts
 * commonIcons.refresh = "sv-refresh";
 * commonIcons.delete = faIcon("trash-o", "danger");
 * ```
 * The values have no color. A widget that colors an icon, e.g. the buttons of the grids and dialogs, adds its color
 * with {@link iconWithColor}, unless the value here has a color class (`text-*`) of its own, which is used then.
 * A grid or dialog can still set the `icon` of one of its buttons itself.
 */
export declare const commonIcons: CommonIcons;
/**
 * Adds a text color to an icon, unless the icon has a text color class (`text-*`) of its own. It is how the widgets
 * color the icons of {@link commonIcons}, so that an icon set there with a color keeps it.
 * @param icon - The classes of the icon, e.g. `commonIcons.add`.
 * @param color - The color to add.
 * @returns The classes with the color, e.g. `"fa fa-plus text-green"`.
 */
export declare function iconWithColor(icon: string, color: TextColor): string;
/**
 * The CSS classes of the icons of the toolbar of the HTML content editor (`HtmlContentEditor` with Tiptap), which
 * are read when a toolbar is rendered, so an application can replace them in its script initialization.
 */
export declare const htmlEditorIcons: {
    undo: string;
    redo: string;
    bold: string;
    italic: string;
    strike: string;
    code: string;
    underline: string;
    superscript: string;
    subscript: string;
    bulletList: string;
    orderedList: string;
    link: string;
    alignLeft: string;
    alignCenter: string;
    alignRight: string;
    alignJustify: string;
};
/**
 * Options that describe a single button rendered in a {@link Dialog} footer.
 * @remarks
 * Buttons are rendered as Bootstrap `btn` or jQuery UI button elements depending
 * on the active dialog provider. When {@link DialogButton.result} is set and the
 * click handler does not cancel the event, the dialog automatically closes with
 * that result code.
 */
export interface DialogButton {
    /** Visible caption rendered inside the button. Defaults to a localized value when created via helper factories. */
    text?: string;
    /** Tooltip / `title` attribute shown on hover. */
    hint?: string;
    /** Optional icon displayed before the text; resolved via {@link iconClassName}. */
    icon?: IconClassName;
    /**
     * Click handler invoked when the button is activated.
     * @param e - The originating mouse event.
     * @returns `false` to prevent the automatic close, or a `Promise` that resolves to `false` to cancel asynchronously.
     */
    click?: (e: MouseEvent) => void | false | Promise<void | false>;
    /** Additional CSS class(es) added to the button element (e.g. `"btn-primary"`, `"btn-danger"`). */
    cssClass?: string;
    /**
     * Result code assigned to the dialog when this button is clicked.
     * The value is stored in `dataset.dialogResult` and passed to `onClose` handlers.
     * If set and the click handler does not call `preventDefault()` / return `false`, the dialog closes automatically.
     */
    result?: string;
    /**
     * Whether this is the default button of the dialog, which has the focus when the dialog opens, so that Enter or
     * Space presses it. The first button that has it set is the one. The message dialogs, e.g. `alertDialog` and
     * `confirmDialog`, make their first button the default when none of their buttons has it set; for a confirmation
     * of something that can't be undone, see {@link ConfirmDialogOptions.defaultButton}.
     */
    default?: boolean;
}
/**
 * Identifies the underlying UI provider that backs a {@link Dialog} instance.
 * - `"bsmodal"` — Bootstrap modal (`.modal`).
 * - `"uidialog"` — jQuery UI dialog (`.ui-dialog`).
 * - `"panel"` — Inline Serenity panel (`.s-Panel`).
 */
export type DialogProviderType = "bsmodal" | "uidialog" | "panel";
/**
 * Options that configure a {@link Dialog} instance across all providers.
 * @remarks
 * The dialog provider is chosen automatically from {@link DialogOptions.preferPanel},
 * {@link DialogOptions.preferBSModal}, and feature detection (`hasBSModal()` / `hasUIDialog()`).
 * Provider-specific options can be injected via {@link DialogOptions.providerOptions}.
 */
export interface DialogOptions {
    /** When `true`, {@link Dialog.dispose} is called automatically on close. @defaultValue `true` */
    autoDispose?: boolean;
    /** When `true`, the dialog opens immediately after construction. @defaultValue `true` */
    autoOpen?: boolean;
    /** Backdrop behavior for Bootstrap modals; `"static"` prevents closing on outside click. @defaultValue `false` */
    backdrop?: boolean | "static";
    /** Buttons rendered in the dialog footer. */
    buttons?: DialogButton[];
    /**
     * Vertically centers a Bootstrap modal via `modal-dialog-centered`. When `false`, the modal is anchored at the
     * `--s-modal-top` theme token, so it grows downwards instead of moving as its content changes; combine with
     * {@link scrollable} to scroll its body once it reaches the bottom of the viewport. @defaultValue `true`
     */
    centered?: boolean;
    /** Whether to render the header close (`×` / `btn-close`) button. @defaultValue `true` */
    closeButton?: boolean;
    /**
     * Whether pressing <kbd>Escape</kbd> closes the dialog, for a panel too. It does not while something else uses the key,
     * e.g. an open list, calendar or menu, or a cell that is edited. @defaultValue `true` for a dialog with a close button
     */
    closeOnEscape?: boolean;
    /** Extra CSS class(es) added to the root dialog element (`.modal`, `.ui-dialog`, or `.s-Panel`). */
    dialogClass?: string;
    /** Body element or a callback that populates the freshly created body element. Array-like values are treated as the content node. */
    element?: HTMLElement | ArrayLike<HTMLElement> | ((element: HTMLElement) => void);
    /** Enables fade animation for Bootstrap modals. @defaultValue `false` for message dialogs, `true` otherwise */
    fade?: boolean;
    /**
     * Fixed height of a Bootstrap modal: `"md"`, `"lg"` and `"xl"` take the `--s-modal-height-md`,
     * `--s-modal-height-lg` and `--s-modal-height-xl` theme tokens, `"full"` the height of the viewport. A modal with a fixed height keeps its size and position
     * while its content changes, and its body scrolls. The height is capped to the viewport, and a fullscreen modal
     * keeps its full height. `"auto"`, or leaving it unset, sizes the modal to its content. Only effective for
     * Bootstrap modals. @defaultValue `undefined` (auto)
     */
    height?: "auto" | "md" | "lg" | "xl" | "full";
    /** Applies a `modal-fullscreen[-{breakpoint}-down]` class. Only effective for Bootstrap modals. */
    fullScreen?: boolean | "sm-down" | "md-down" | "lg-down" | "xl-down" | "xxl-down";
    /** jQuery UI `modal` flag. Retained for backward compatibility; does not affect Bootstrap modals. */
    modal?: boolean;
    /** Callback invoked after the dialog is opened. */
    onOpen?: (e?: Event) => void;
    /** Callback invoked after the dialog is closed, receiving the result code. */
    onClose?: (result: string, e?: Event) => void;
    /** When both providers are available, prefer Bootstrap modal over jQuery UI dialog. @defaultValue `true` */
    preferBSModal?: boolean;
    /** Force inline panel mode even when modal / jQuery UI providers are available. */
    preferPanel?: boolean;
    /** Returns provider-specific options merged into the underlying call (Bootstrap modal options or jQuery UI dialog options). @param type - Resolved provider type. @param opt - The resolved dialog options. @returns Provider-specific options object. */
    providerOptions?: (type: DialogProviderType, opt: DialogOptions) => any;
    /** Makes the Bootstrap modal body scrollable via `modal-dialog-scrollable`. */
    scrollable?: boolean;
    /** Bootstrap modal size. @defaultValue `"lg"` for regular dialogs, `"md"` for message dialogs */
    size?: "sm" | "md" | "lg" | "xl";
    /** Title shown in the dialog header: a text, or an element, e.g. a text with a badge after it. */
    title?: RenderableContent;
    /** A short subtitle shown under the title, see `Dialog.subtitle`. */
    subtitle?: RenderableContent;
    /** Initial width in pixels; only used by the jQuery UI dialog provider. */
    width?: number;
}
/**
 * Unified wrapper over jQuery UI dialogs, Bootstrap modals, and Serenity inline panels.
 * @remarks
 * Provider selection is automatic: `preferPanel` wins, otherwise jQuery UI vs. Bootstrap
 * is chosen via {@link hasUIDialog}, {@link hasBSModal}, and `preferBSModal`.
 * Lifecycle events (`panel*`, `dialog*`, `show.bs.modal` / `hide.bs.modal`) are normalized
 * so that {@link Dialog.onOpen} / {@link Dialog.onClose} work uniformly across providers.
 * @example
 * ```ts
 * const dlg = new Dialog({
 *   title: "Hello",
 *   element: el => el.append("Content"),
 *   buttons: [okDialogButton(), cancelDialogButton()]
 * });
 * dlg.onClose(result => console.log(result));
 * ```
 */
export declare class Dialog {
    private el;
    private dialogResult;
    /** When the buttons whose promises are not settled yet were clicked. */
    private pendingClicks;
    /**
     * Creates a new dialog.
     * @param opt - Configuration for the dialog; merged over {@link Dialog.defaults}.
     * @param create - When `false`, skips DOM creation and only binds to an existing element. Used internally by {@link Dialog.getInstance}.
     * @remarks
     * The concrete provider (panel / jQuery UI / Bootstrap) is resolved from availability
     * and `preferPanel` / `preferBSModal` flags.
     */
    constructor(opt?: DialogOptions);
    /** Default options applied to every {@link Dialog} before caller-supplied `opt` is merged. */
    static defaults: DialogOptions;
    /** Default options applied to helper message dialogs (`alertDialog`, `confirmDialog`, etc.). */
    static messageDefaults: MessageDialogOptions;
    /**
     * Gets the dialog instance for the specified element.
     * @param el The dialog body element (.s-Panel, .ui-dialog-content, or .modal-body) or the root element (.modal, .ui-dialog, .s-Panel)
     * @returns The dialog instance, or null if the element is not a dialog.
     */
    static getInstance(el: HTMLElement | ArrayLike<HTMLElement>): Dialog;
    /**
     * Result code of the last button that closed the dialog.
     * @remarks Mirrors `element.dataset.dialogResult`; survives disposal via the fallback field.
     * @returns The result string (e.g. `"ok"`, `"yes"`, `"cancel"`) or `null`/`undefined` when not yet closed.
     */
    get result(): string;
    /** Closes the dialog and reports a `null` result. @returns The dialog instance for chaining. */
    close(): this;
    /**
     * Closes the dialog with an explicit result code.
     * @param result - Value stored in `dataset.dialogResult` and passed to `onClose` handlers.
     * @returns The dialog instance for chaining.
     */
    close(result: string): this;
    /**
     * Subscribes to the dialog close event.
     * @param handler - Callback invoked with the dialog result and the close event. Call `preventDefault()` on the event to cancel closing when `opt.before` is `true`.
     * @param opt - Subscription options.
     * @param opt.before - When `true`, listens to the cancellable *before-close* event (`panelbeforeclose` / `dialogbeforeclose` / `hide.bs.modal`).
     * @param opt.oneOff - When `true`, the handler is removed after the first invocation. Defaults to `true` unless `before` is `true`.
     * @returns The dialog instance for chaining.
     */
    onClose(handler: (result?: string, e?: Event) => void, opt?: {
        before?: boolean;
        oneOff?: boolean;
    }): this;
    /**
     * Static helper that subscribes to the close event for a dialog element that may not yet be instantiated.
     * @param el - Dialog body element (`.s-Panel`, `.ui-dialog-content`, or `.modal-body`) or an array-like wrapper.
     * @param handler - Callback invoked with the dialog result and the close event; `preventDefault()` cancels the close when `opt.before` is `true`.
     * @param opt - Subscription options.
     * @param opt.before - Listen to the cancellable *before-close* event.
     * @param opt.oneOff - Auto-remove after first invocation. Defaults to `true` unless `before` is `true`.
     */
    static onClose(el: HTMLElement | ArrayLike<HTMLElement>, handler: (result?: string, e?: Event) => void, opt?: {
        before?: boolean;
        oneOff?: boolean;
    }): void;
    /**
     * Subscribes to the dialog open event.
     * @param handler - Callback invoked when the dialog is opened; `preventDefault()` cancels the open when `opt.before` is `true`.
     * @param opt - Subscription options.
     * @param opt.before - When `true`, listens to the cancellable *before-open* event (`panelbeforeopen` / `dialogbeforeopen` / `show.bs.modal`).
     * @param opt.oneOff - Auto-remove after first invocation. Defaults to `true` unless `before` is `true`.
     * @returns The dialog instance for chaining.
     */
    onOpen(handler: (e?: Event) => void, opt?: {
        before?: boolean;
        oneOff?: boolean;
    }): this;
    /**
     * Static helper that subscribes to the open event for a dialog element that may not yet be instantiated.
     * @param el - Dialog body element (`.s-Panel`, `.ui-dialog-content`, or `.modal-body`) or an array-like wrapper.
     * @param handler - Callback invoked when the dialog is opened; `preventDefault()` cancels the open when `opt.before` is `true`.
     * @param opt - Subscription options.
     * @param opt.before - Listen to the cancellable *before-open* event.
     * @param opt.oneOff - Auto-remove after first invocation. Defaults to `true` unless `before` is `true`.
     */
    static onOpen(el: HTMLElement | ArrayLike<HTMLElement>, handler: (e?: Event) => void, opt?: {
        before?: boolean;
        oneOff?: boolean;
    }): void;
    /**
     * Opens the dialog.
     * @remarks Dispatches the provider-specific show command (`openPanel`, `jQuery.dialog("open")`, or `bootstrap.Modal.show`).
     * @returns The dialog instance for chaining.
     */
    open(): this;
    /**
     * Gets the current title text of the dialog.
     * @returns The header title text, or `undefined` when the dialog has no header.
     */
    title(): string;
    /**
     * Sets the title text of the dialog.
     * @param value - New title text to display in the header.
     * @returns The dialog instance for chaining.
     */
    title(value: RenderableContent): this;
    /**
     * Sets a short subtitle under the title of the dialog, e.g. whose record it is. It is a `div.subtitle-text` in
     * the header, after its other contents, which the themes show on a line of its own under the title.
     * @param value - The subtitle, or null or an empty string to remove it.
     * @returns The dialog instance for chaining.
     */
    subtitle(value: RenderableContent): this;
    /**
     * Identifies the backing provider for this instance.
     * @returns `"bsmodal"`, `"uidialog"`, or `"panel"`, or `null` when the element is not attached or the dialog was disposed.
     */
    get type(): DialogProviderType;
    /**
     * Gets the body / content node of the dialog (`.modal-body`, `.panel-body`, or `.ui-dialog-content`).
     * @returns The content element, or the raw `el` supplied at construction.
     */
    getContentNode(): HTMLElement;
    /**
     * Gets the root dialog element (`.modal`, `.ui-dialog`, or `.s-Panel`).
     * @returns The root element, or `null` when not found.
     */
    getDialogNode(): HTMLElement;
    /**
     * Gets the node that receives open/close lifecycle events (`.modal`, `.panel-body`, or `.ui-dialog-content`).
     * @returns The events node, or a fallback lookup via the root element.
     */
    getEventsNode(): HTMLElement;
    /**
     * Gets the footer element (`.modal-footer`, `.panel-footer`, or `.ui-dialog-footer`), if present.
     * @returns The footer element or `null` when there is none.
     */
    getFooterNode(): HTMLElement;
    /**
     * Gets the header element (`.modal-header`, `.panel-titlebar`, or `.ui-dialog-titlebar`), if present.
     * @returns The header element or `null` when there is none.
     */
    getHeaderNode(): HTMLElement;
    private onButtonClick;
    private createBSButtons;
    private createBSModal;
    private createPanel;
    private createUIDialog;
    /**
     * Disposes the dialog, removing it from the DOM and unbinding event handlers.
     * @remarks
     * Handles all three providers: destroys a jQuery UI dialog, disposes a Bootstrap modal instance, or removes the panel markup. Falls back to plain DOM removal when no library is present. Safe to call multiple times.
     */
    dispose(): void;
}
/**
 * Determines whether a Bootstrap modal provider is available.
 * @returns `true` when Bootstrap 5+ `bootstrap.Modal` or jQuery `fn.modal` (Bootstrap 3/4) is loaded.
 */
export declare function hasBSModal(): boolean;
/**
 * Determines whether the jQuery UI dialog provider is available.
 * @returns `true` when `jQuery.ui.dialog` is loaded.
 */
export declare function hasUIDialog(): boolean;
/**
 * Resolves the jQuery UI / Bootstrap button name collision.
 * @remarks
 * When both `$.fn.button` (Bootstrap) and `$.ui.button` (jQuery UI) are present, this moves Bootstrap's implementation to `$.fn.btn` via `noConflict()` so jQuery UI dialogs keep their button widget. Invoked automatically on module load.
 */
export declare function uiAndBSButtonNoConflict(): void;
/**
 * Creates an "OK" dialog button.
 * @param opt - Optional overrides for {@link DialogButton} properties. Only `text`, `cssClass`, `result`, and `click` are respected; unspecified fields fall back to localized defaults.
 * @returns A {@link DialogButton} with `text` defaulting to `DialogTexts.OkButton`, `cssClass` to `"btn-info"`, and `result` to `"ok"`.
 * @example
 * ```ts
 * new Dialog({ buttons: [okDialogButton({ click: () => save() })] });
 * ```
 */
export declare function okDialogButton(opt?: DialogButton): DialogButton;
/**
 * Creates a dialog button which, by default, has "Yes" as the caption (localized) and "yes" as the result.
 * @param opt - Optional configuration for the dialog button.
 * @returns The dialog button with the specified configuration.
 */
export declare function yesDialogButton(opt?: DialogButton): DialogButton;
/**
 * Creates a dialog button which, by default, has "No" as the caption (localized) and "no" as the result.
 * @param opt - Optional configuration for the dialog button.
 * @returns The dialog button with the specified configuration.
 */
export declare function noDialogButton(opt?: DialogButton): DialogButton;
/**
 * Creates a dialog button which, by default, has "Cancel" as the caption (localized) and "cancel" as the result.
 * @param opt - Optional configuration for the dialog button.
 * @returns The dialog button with the specified configuration.
 */
export declare function cancelDialogButton(opt?: DialogButton): DialogButton;
/**
 * Localizable text constants for dialogs.
 * @remarks
 * Each property is a getter that calls `localText("Dialogs." + key, defaultValue)` and HTML-encodes the result. Defaults are in English; override via `Texts.Dialogs.*` localizations.
 */
export declare namespace DialogTexts {
    /**
     * Title for alert dialogs.
     */
    const AlertTitle: string;
    /**
     * Text for the cancel button in dialogs.
     */
    const CancelButton: string;
    /**
     * Text for the close button in dialogs.
     */
    const CloseButton: string;
    /**
     * Title for confirmation dialogs.
     */
    const ConfirmationTitle: string;
    /**
     * Title for information dialogs.
     */
    const InformationTitle: string;
    /**
     * Hint for maximizing dialogs.
     */
    const MaximizeHint: string;
    /**
     * Text for the "No" button in dialogs.
     */
    const NoButton: string;
    /**
     * Text for the "OK" button in dialogs.
     */
    const OkButton: string;
    /**
     * Title for the prompt dialog.
     */
    const PromptTitle: string;
    /**
     * Hint for restoring dialogs.
     */
    const RestoreHint: string;
    /**
     * Title for success dialogs.
     */
    const SuccessTitle: string;
    /**
     * Title for warning dialogs.
     */
    const WarningTitle: string;
    /**
     * Text for the "Yes" button in dialogs.
     */
    const YesButton: string;
}
/**
 * Options for helper message dialogs (`alertDialog`, `confirmDialog`, etc.).
 * @remarks Extends {@link DialogOptions} with message-specific rendering flags.
 */
export interface MessageDialogOptions extends DialogOptions {
    /**
     * Whether to HTML-encode string messages. @defaultValue `true`
     * @deprecated Prefer passing a `RenderableContent` node or pre-sanitized HTML. When `false`, the string is sanitized via `sanitizeHtml`.
     */
    htmlEncode?: boolean;
    /**
     * Whether to preserve line breaks via `white-space: pre-wrap` on the message container. @defaultValue `true`
     * @remarks Only applied when the message is a string; element messages manage their own styling.
     */
    preWrap?: boolean;
}
/**
 * Displays a modal alert dialog with a single OK button.
 * @param message - Text or renderable content shown in the dialog body.
 * @param options - Additional {@link MessageDialogOptions}.
 * @returns A {@link Dialog} handle (partial when falling back to the native `alert()`), whose `result` is `"ok"`.
 * @remarks Falls back to the native `alert()` when neither Bootstrap modal nor jQuery UI dialog is available.
 * @example
 * ```ts
 * alertDialog("An error occurred!");
 * ```
 */
export declare function alertDialog(message: RenderableContent, options?: MessageDialogOptions): Partial<Dialog>;
/**
 * Additional options for {@link confirmDialog}.
 * @remarks Extends {@link MessageDialogOptions} with callbacks for the secondary buttons.
 */
export interface ConfirmDialogOptions extends MessageDialogOptions {
    /** When `true`, an extra Cancel button (`result` `"cancel"`) is rendered alongside Yes/No. */
    cancelButton?: boolean;
    /** Callback invoked when the Cancel button is clicked (only when `cancelButton` is `true`). */
    onCancel?: () => void;
    /** Callback invoked when the No button is clicked. */
    onNo?: () => void;
    /**
     * The button that has the focus when the dialog opens, so that Enter or Space presses it: `"yes"` by default.
     * Pass `"no"`, or `"cancel"` with `cancelButton`, for a confirmation of something that can't be undone, e.g. a
     * delete, so that a key pressed by habit does not do it.
     */
    defaultButton?: "yes" | "no" | "cancel";
}
/**
 * Displays a confirmation dialog with Yes / No (and optional Cancel) buttons.
 * @param message - Text or renderable content shown in the dialog body.
 * @param onYes - Callback invoked when the Yes button is clicked.
 * @param options - Additional {@link ConfirmDialogOptions}.
 * @returns A {@link Dialog} handle (partial when falling back to the native `confirm()`), whose `result` is `"yes"`, `"no"`, or `"cancel"`.
 * @remarks Falls back to the native `confirm()` when neither Bootstrap modal nor jQuery UI dialog is available.
 * @example
 * ```ts
 * confirmDialog("Are you sure you want to delete?", () => {
 *   // do something when yes is clicked
 * });
 * ```
 */
export declare function confirmDialog(message: RenderableContent, onYes: () => void, options?: ConfirmDialogOptions): Partial<Dialog>;
/**
 * Displays an informational dialog with a single OK button.
 * @param message - Text or renderable content shown in the dialog body.
 * @param onOk - Optional callback invoked when OK is clicked.
 * @param options - Additional {@link MessageDialogOptions}.
 * @returns A {@link Dialog} handle (partial when falling back to the native `alert()`).
 * @example
 * ```ts
 * informationDialog("Operation complete", () => {
 *   // do something when OK is clicked
 * });
 * ```
 */
export declare function informationDialog(message: RenderableContent, onOk?: () => void, options?: MessageDialogOptions): Partial<Dialog>;
/**
 * Displays a success dialog with a single OK button.
 * @param message - Text or renderable content shown in the dialog body.
 * @param onOk - Optional callback invoked when OK is clicked.
 * @param options - Additional {@link MessageDialogOptions}.
 * @returns A {@link Dialog} handle (partial when falling back to the native `alert()`).
 * @example
 * ```ts
 * successDialog("Operation complete", () => {
 *   // do something when OK is clicked
 * });
 * ```
 */
export declare function successDialog(message: RenderableContent, onOk?: () => void, options?: MessageDialogOptions): Partial<Dialog>;
/**
 * Displays a warning dialog with a single OK button.
 * @param message - Text or renderable content shown in the dialog body.
 * @param options - Additional {@link MessageDialogOptions}.
 * @returns A {@link Dialog} handle (partial when falling back to the native `alert()`).
 * @example
 * ```ts
 * warningDialog("Something is odd!");
 * ```
 */
export declare function warningDialog(message: RenderableContent, options?: MessageDialogOptions): Partial<Dialog>;
/**
 * Options for {@link iframeDialog}.
 */
export interface IFrameDialogOptions {
    /** HTML string rendered inside the sandboxed `iframe` via `srcdoc`. Sanitized before injection. */
    html?: string;
}
/**
 * Displays a dialog whose content is an `iframe` rendering arbitrary HTML.
 * @param options - Configuration containing the HTML to display.
 * @param options.html - Raw HTML placed in the `iframe` `srcdoc` attribute after sanitization; wrapped in `<html>/<body>` when those tags are absent.
 * @returns A {@link Dialog} handle (partial when falling back to `alert` without modal support).
 * @remarks Falls back to `window.alert` with sanitized HTML when neither Bootstrap modal nor jQuery UI dialog is available.
 */
export declare function iframeDialog(options: IFrameDialogOptions): Partial<Dialog>;
/**
 * Gets the globally available jQuery instance, if any.
 * @remarks
 * Checks both `jQuery` and `$` globals. Returns `undefined` when jQuery is
 * not loaded or does not expose `fn`, allowing the codebase to fall back to
 * native DOM / Bootstrap 5 APIs.
 * @returns The jQuery function when available, otherwise `undefined`.
 */
export declare function getjQuery(): any;
/**
 * Determines whether Bootstrap 3 is loaded on the page.
 * @remarks
 * Inspects `jQuery.fn.modal.Constructor.VERSION`; the check is safe when
 * jQuery or the modal plugin is absent.
 * @returns `true` if Bootstrap 3 is detected, otherwise `false`.
 */
export declare function isBS3(): boolean;
/**
 * Determines whether Bootstrap 5 or later is loaded on the page.
 * @remarks
 * Uses the global `bootstrap.Modal.VERSION` when available. Explicitly
 * excludes Bootstrap 4 (major version `"4"`) so that Bootstrap 4 is treated
 * as neither BS3 nor BS5+.
 * @returns `true` if Bootstrap 5+ is detected, otherwise `false`.
 */
export declare function isBS5Plus(): boolean;
/**
 * Error payload returned by Serenity service endpoints inside a {@link ServiceResponse}.
 * The server populates at least `Code` or `Message`; other fields are optional and
 * depend on the handler / validation layer.
 */
export interface ServiceError {
    /** Machine-readable error code (e.g. `"NotLoggedIn"`, `"ValidationError"`, `"AccessDenied"`). */
    Code?: string;
    /** Optional comma-separated or serialized arguments that parameterize the error message (e.g. field names). */
    Arguments?: string;
    /** Human-readable, possibly localized, error message suitable for display. */
    Message?: string;
    /** Detailed / technical information (e.g. stack trace or inner exception) — only when diagnostics are enabled. */
    Details?: string;
    /** Correlation / error ID assigned server-side for log lookup. */
    ErrorId?: string;
}
/**
 * Base contract for every Serenity service response.
 * Successful responses omit `Error`; failed responses populate it and may omit other fields.
 */
export interface ServiceResponse {
    /** Error information when the request failed; `undefined` on success. */
    Error?: ServiceError;
}
/**
 * Marker base for all Serenity service request DTOs.
 * Concrete requests extend this to add handler-specific fields.
 */
export interface ServiceRequest {
}
/**
 * Request DTO for `Create` / `Update` service handlers.
 * @typeParam TEntity - Row / entity type being saved.
 */
export interface SaveRequest<TEntity> extends ServiceRequest {
    /** Primary key of the entity to update; omit for inserts (server generates the key). */
    EntityId?: any;
    /** Entity fields to persist. For updates only modified fields need to be sent, depending on handler. */
    Entity?: TEntity;
    /** Per-language patches for localizable rows, keyed by language ID (e.g. `{ "en": { Name: "Hello" } }`). */
    Localizations?: {
        [languageId: string]: Partial<TEntity>;
    };
}
/**
 * Response DTO for `Create` / `Update` handlers.
 */
export interface SaveResponse extends ServiceResponse {
    /** Primary key of the created / updated entity as assigned / confirmed by the server. */
    EntityId?: any;
}
/**
 * Request DTO for `Delete` handlers (soft or hard delete depending on row / handler).
 */
export interface DeleteRequest extends ServiceRequest {
    /** Primary key of the entity to delete. */
    EntityId?: any;
}
/**
 * Response DTO for `Delete` handlers. No additional fields beyond {@link ServiceResponse}.
 */
export interface DeleteResponse extends ServiceResponse {
}
/**
 * Request DTO for `Undelete` handlers (restores a soft-deleted row).
 */
export interface UndeleteRequest extends ServiceRequest {
    /** Primary key of the entity to undelete. */
    EntityId?: any;
}
/**
 * Response DTO for `Undelete` handlers. No additional fields beyond {@link ServiceResponse}.
 */
export interface UndeleteResponse extends ServiceResponse {
}
/**
 * Controls which columns are selected when listing entities.
 * Mirrors the server-side `ColumnSelection` enum and is used by `ListRequest.ColumnSelection`.
 */
export declare enum ColumnSelection {
    /** Default view columns (what the grid shows). */
    List = 0,
    /** Only key (ID) columns. */
    KeyOnly = 1,
    /** Detail view columns (more fields than `List`). */
    Details = 2,
    /** No columns (only aggregates / counts). */
    None = 3,
    /** Only the identity column. */
    IdOnly = 4,
    /** Columns needed for lookup display (usually ID + display field). */
    Lookup = 5
}
/**
 * Column-selection variant used by `Retrieve` handlers.
 * Lowercase naming is kept for backward compatibility with legacy endpoints.
 */
export declare enum RetrieveColumnSelection {
    /** Detail columns. */
    details = 0,
    /** Only key columns. */
    keyOnly = 1,
    /** List columns. */
    list = 2,
    /** No columns. */
    none = 3,
    /** Only the identity column. */
    idOnly = 4,
    /** Lookup columns. */
    lookup = 5
}
/**
 * Request DTO for `List` handlers (grid data source).
 * Supports paging, sorting, filtering and column selection.
 */
export interface ListRequest extends ServiceRequest {
    /** Number of records to skip (offset) for paging. */
    Skip?: number;
    /** Maximum number of records to take (page size). Omit or 0 for server default. */
    Take?: number;
    /** When true, request whether more records are available beyond the returned page. */
    IncludeMore?: boolean;
    /** Sort expressions, e.g. `["Name ASC", "Age DESC"]`. */
    Sort?: string[];
    /** Quick-search text applied across searchable fields (or {@link ContainsField} when specified). */
    ContainsText?: string;
    /** When set, `ContainsText` is applied only to this field instead of all searchable fields. */
    ContainsField?: string;
    /** Advanced filter criteria tree (Serenity `Criteria` format: `[field, op, value]` or nested `["and", [...]]`). */
    Criteria?: any[];
    /** Simple equality filter map, e.g. `{ Status: 1 }`. Combined with `Criteria` via AND. */
    EqualityFilter?: any;
    /** When true, soft-deleted rows are included in results. */
    IncludeDeleted?: boolean;
    /** When true the server may skip computing `TotalCount` for performance. */
    ExcludeTotalCount?: boolean;
    /** Preset that controls which columns are returned. See {@link ColumnSelection}. */
    ColumnSelection?: ColumnSelection;
    /** Explicit allow-list of columns to include (overrides `ColumnSelection`). */
    IncludeColumns?: string[];
    /** Explicit deny-list of columns to exclude. */
    ExcludeColumns?: string[];
    /** Columns to export when `List` is used for export; defaults to visible columns. */
    ExportColumns?: string[];
    /** Fields to apply `DISTINCT` on (server-dependent). */
    DistinctFields?: string[];
    /** Language ID for localized field selection (e.g. `"en"`, `"tr"`). */
    Localize?: string;
    /**
     * Values to calculate from all the rows the request matches, and not only from the returned page, e.g. the sum of a field.
     * They are returned in {@link ListResponse.Aggregates}. A handler that doesn't support aggregates ignores this.
     */
    Aggregates?: AggregateBy[];
    /** Fields to group the rows by for the aggregates, the outermost first, so they are also calculated for each group. */
    GroupBy?: GroupBy[];
    /** When true no entities are returned, only what is calculated from them, like the total count and the aggregates. */
    ExcludeEntities?: boolean;
    /**
     * The time zone of the user, an IANA one like `Europe/Istanbul`, as `Intl.DateTimeFormat().resolvedOptions().timeZone`
     * gives. It tells where the days start for the intervals of `GroupBy`, so the dates and times of the fields that are UTC
     * are grouped by the days the user sees. It doesn't change the filters, or the dates that are returned.
     */
    TimeZone?: string;
}
/**
 * The kind of a value that is calculated from the rows of a list request. The values of the ones that are
 * also in `SummaryType` are the same.
 */
export declare enum AggregateType {
    /** The number of the rows, or of the rows whose field is not null when a field is given. */
    Count = 0,
    /** The sum of the values of the field. */
    Sum = 1,
    /** The average of the values of the field, without the null ones. */
    Avg = 2,
    /** The smallest value of the field. */
    Min = 3,
    /** The largest value of the field. */
    Max = 4,
    /** The number of the different values of the field, without null. */
    DistinctCount = 5
}
/** A value to calculate from all the rows a list request matches, and from the rows of each of its groups. */
export interface AggregateBy {
    /** The field name, which is only optional for `Count`. */
    Field?: string;
    /** The type of the aggregate. */
    Type?: AggregateType;
}
/**
 * The interval the values of a date field are grouped by. The rows of an interval are one group, whose key
 * is the start of the interval, e.g. the first day of the month.
 */
export declare enum DateGroupInterval {
    /** The year, which starts on the first of January. */
    Year = 1,
    /** The quarter of the year, which starts on the first of January, April, July or October. */
    Quarter = 2,
    /** The month, which starts on its first day. */
    Month = 3,
    /** The week, which starts on Monday. */
    Week = 4,
    /** The day, which starts at midnight. */
    Day = 5,
    /** The hour. */
    Hour = 6
}
/** A field the rows a list request matches are grouped by, for the aggregates of each group. */
export interface GroupBy {
    /** The field name. */
    Field?: string;
    /** Whether the groups are in descending order of the field. */
    Descending?: boolean;
    /**
     * The interval the values of a date field are grouped by, e.g. the months. The key of a group is then the start
     * of its interval. It can only be used with a date field, and the rows are not grouped at all otherwise.
     */
    Interval?: DateGroupInterval;
}
/**
 * The aggregates of a list request for a set of rows: all the rows the request matches at the root, and
 * the rows of a group under it, one level for each `GroupBy` of the request.
 */
export interface AggregateGroup {
    /** The value of the group field for the rows of the group, as it is in the entities. Null at the root. */
    Key?: any;
    /** The number of the rows. */
    Count?: number;
    /**
     * The values of the aggregates by the key of their type (`count`, `sum`, `avg`, `min`, `max`, `distinct`), then by
     * the name of their field, e.g. `Values.sum.Freight`, as the totals of a grid are.
     */
    Values?: {
        [type: string]: {
            [field: string]: any;
        };
    };
    /** The groups of the next level, in their order. Not set when the rows are not grouped further. */
    Groups?: AggregateGroup[];
    /** True when there are more groups than the ones in `Groups`, as their number is limited. */
    More?: boolean;
}
/**
 * Specifies the capabilities of a list request handler.
 */
export declare enum ListRequestCapabilities {
    /** No ListRequest properties are supported. */
    None = 0,
    /** The source applies ContainsText. */
    ContainsText = 1,
    /** The source applies ContainsField together with ContainsText. */
    ContainsField = 2,
    /** The source applies EqualityFilter. */
    EqualityFilter = 4,
    /** The source applies Criteria. */
    Criteria = 8,
    /** Combined text-search, equality-filter, and criteria options. */
    FilteringOptions = 15,
    /** The source applies sorting. */
    Sort = 16,
    /** The source applies Skip. */
    Skip = 32,
    /** The source applies Take. */
    Take = 64,
    /** The source applies IncludeDeleted. */
    IncludeDeleted = 128,
    /** The source applies ColumnSelection. */
    ColumnSelection = 256,
    /** The source applies IncludeColumns. */
    IncludeColumns = 512,
    /** The source applies ExcludeColumns. */
    ExcludeColumns = 1024,
    /** Combined column-selection, include-column, and exclude-column options. */
    ColumnOptions = 1792,
    /** The source applies DistinctFields. */
    DistinctFields = 2048,
    /** The source applies ExportColumns. */
    ExportColumns = 4096,
    /** The source applies Localize. */
    Localize = 8192,
    /** The source honors ExcludeTotalCount. */
    ExcludeTotalCount = 16384,
    /** The handler supports the IncludeMore request option. */
    IncludeMore = 32768,
    /** Combined paging options, including the IncludeMore option. */
    PagingOptions = 49248,
    /** The handler calculates Aggregates from all the rows the request matches. */
    Aggregates = 65536,
    /** The handler calculates the aggregates of the groups of GroupBy. */
    GroupBy = 131072,
    /** The handler honors ExcludeEntities. */
    ExcludeEntities = 262144,
    /** The handler groups the dates by the days of the TimeZone of the request. */
    TimeZone = 524288,
    /**
     * Combined aggregate, group, entity exclusion and time zone options. Only the entity exclusion is in ListHandler,
     * and all of them are in ProListHandler.
     */
    AggregateOptions = 983040,
    /** Capabilities supported by the in-memory list request source adapter by default. */
    SourceAdapter = 1034367,
    /**
     * Stable baseline for current ListRequest capabilities. Do not add future capabilities
     * to this value; they require explicit opt-in.
     */
    Baseline = 327679,
    /**
     * The capabilities of ListRequestHandler itself, without the behaviors of Serenity.Pro.Extensions. Currently
     * equivalent to Baseline. May include capabilities added to it in the future.
     */
    ListHandler = 327679,
    /**
     * The capabilities of ListRequestHandler with the behaviors of Serenity.Pro.Extensions, which are the ones of
     * ListHandler and AggregateOptions. May include capabilities added to them in the future.
     */
    ProListHandler = 1048575
}
/**
 * Response DTO for `List` handlers.
 * @typeParam TEntity - Row / entity type of the listed records.
 */
export interface ListResponse<TEntity> extends ServiceResponse {
    /** Page of entities matching the request. */
    Entities?: TEntity[];
    /** Alternative `Values` array used by some handlers that return raw values instead of entities. */
    Values?: any[];
    /** Total number of records matching the filter (before paging), unless `ExcludeTotalCount` was set. */
    TotalCount?: number;
    /** Echo of `Skip` from the request. */
    Skip?: number;
    /** Echo of `Take` from the request. */
    Take?: number;
    /** Whether more records are available beyond the returned page, when requested. */
    More?: boolean | null;
    /**
     * The aggregates of all the rows the request matches, and of their groups, when requested. Not set when the handler
     * doesn't support aggregates, in which case they can only be calculated from the returned entities.
     */
    Aggregates?: AggregateGroup;
}
/**
 * Request DTO for `Retrieve` handlers (single-entity fetch).
 */
export interface RetrieveRequest extends ServiceRequest {
    /** Primary key of the entity to retrieve. */
    EntityId?: any;
    /** Preset that controls which columns are returned. See {@link RetrieveColumnSelection}. */
    ColumnSelection?: RetrieveColumnSelection;
    /** Explicit allow-list of columns to include. */
    IncludeColumns?: string[];
    /** Explicit deny-list of columns to exclude. */
    ExcludeColumns?: string[];
}
/**
 * Response DTO for `Retrieve` handlers.
 * @typeParam TEntity - Row / entity type.
 */
export interface RetrieveResponse<TEntity> extends ServiceResponse {
    /** The retrieved entity, or `undefined` if not found (depending on handler). */
    Entity?: TEntity;
    /** Per-language values for localizable fields, keyed by language ID. */
    Localizations?: {
        [languageId: string]: Partial<TEntity>;
    };
}
/**
 * HTTP-level error details supplied to {@link ServiceOptions.onError} alongside the service error payload.
 */
export interface RequestErrorInfo {
    /** HTTP status code (e.g. `403`, `500`). */
    status?: number;
    /** HTTP status text (e.g. `"Forbidden"`). */
    statusText?: string;
    /** Raw response body text when the response could not be parsed as JSON. */
    responseText?: string;
}
/**
 * Options for {@link serviceCall} / {@link serviceRequest} / `serviceFetch`.
 * Extends the native `RequestInit` so any `fetch` option (e.g. `signal`, `cache`) can be passed through.
 * @typeParam TResponse - Expected service response type (must extend {@link ServiceResponse}).
 */
export interface ServiceOptions<TResponse extends ServiceResponse> extends RequestInit {
    /** When true (default), a `403` with a `Location` header triggers a top-window redirect. @defaultValue `true` */
    allowRedirect?: boolean;
    /** When `false` a synchronous XHR is used (blocks the UI). Prefer `true` (default). @defaultValue `true` */
    async?: boolean;
    /** When true (default) the UI is blocked with a loading indicator for the duration of the request. @defaultValue `true` */
    blockUI?: boolean;
    /** Extra HTTP headers merged with defaults (`Accept: application/json`, `Content-Type: application/json`, `X-CSRF-TOKEN` when same-origin). */
    headers?: Record<string, string>;
    /** Request DTO serialized as JSON in the POST body. */
    request?: any;
    /** Service endpoint key (e.g. `"Administration/User/List"`). Resolved via `~/Services/` when relative. Mutually exclusive with `url`. */
    service?: string;
    /** Absolute or `~/`-prefixed URL. When provided `service` is ignored. */
    url?: string;
    /** How service errors are surfaced to the user. `"alert"` shows a dialog, `"notification"` shows a toast, `"none"` suppresses default handling. */
    errorMode?: 'alert' | 'notification' | 'none';
    /** Callback invoked after the request finishes regardless of success or failure (after `blockUI` is undone). */
    onCleanup?(): void;
    /**
     * Custom error handler. Return `true` to indicate the error was handled and suppress default error display.
     * @param response - Parsed service response (may be `null` for network / HTTP errors).
     * @param info - HTTP-level error details.
     * @returns `true` if handled (prevents double notification), `false`/`void` to allow default handling.
     */
    onError?(response: TResponse, info?: RequestErrorInfo): void | boolean;
    /**
     * Success callback invoked with the parsed response when `Error` is not set.
     * @param response - Successful service response.
     */
    onSuccess?(response: TResponse): void;
}
/**
 * Centralized error handling helpers for service and runtime errors.
 * @remarks
 * `showServiceError` is the default handler for failed service calls;
 * `runtimeErrorHandler` / `unhandledRejectionHandler` surface uncaught
 * script errors during development only (see {@link ErrorHandling.isDevelopmentMode}).
 */
export declare namespace ErrorHandling {
    /**
     * Shows a service error to the user as an alert dialog or toast notification.
     * @param error - Structured service error returned by the server (`ServiceError`). May be `null` when the failure is transport-level.
     * @param errorInfo - Low-level request metadata (HTTP status, `responseText`, etc.). When `error` is falsy, this determines the fallback message.
     * @param errorMode - Presentation mode. `"notification"` uses {@link notifyError}; any other value (or omitted) uses {@link alertDialog} / {@link iframeDialog}.
     * @remarks
     * - When `error` has a `Message` or `Code`, that text is shown directly.
     * - When `error` is `null` and `errorInfo.statusText === "abort"`, the error is silently ignored.
     * - When `responseText` is HTML and `errorMode` is `"alert"`, it is rendered in an {@link iframeDialog}; otherwise it is shown as a notification.
     * - In production, a "See browser console (F12)" hint is appended to generic HTTP errors.
     */
    function showServiceError(error: ServiceError, errorInfo?: RequestErrorInfo, errorMode?: 'alert' | 'notification'): void;
    /**
     * Global runtime error handler suitable for `window.onerror`.
     * @param messageOrEvent - Error message string, or the `ErrorEvent` dispatched by the browser.
     * @param filename - Source file URL when the handler is invoked with discrete arguments (`window.onerror` signature).
     * @param lineno - One-based line number of the error.
     * @param colno - One-based column number of the error.
     * @param error - The associated `Error` object, when available.
     * @remarks
     * Only surfaces a notification when {@link ErrorHandling.isDevelopmentMode} returns `true`; otherwise the error is ignored.
     * The handler is wired as `window.onerror` in `ScriptInit.ts` so developers notice failures without opening the console.
     * The displayed notification includes file, line/column, message, and stack trace when available.
     */
    function runtimeErrorHandler(messageOrEvent: string | ErrorEvent, filename?: string, lineno?: number, colno?: number, error?: Error): void;
    /**
     * Determines whether the current host should be treated as a development environment.
     * @returns `true` when `getWindowLocation().hostname` is `localhost`, `127.0.0.1`, `[::1]`, or ends with `.local` / `.localhost`; `false` otherwise.
     * @remarks
     * Both {@link ErrorHandling.runtimeErrorHandler} and {@link ErrorHandling.unhandledRejectionHandler} gate their notifications on this check.
     * Override by replacing `ErrorHandling.isDevelopmentMode` at startup if a different heuristic is needed.
     */
    function isDevelopmentMode(): boolean;
    /**
     * Handler for `unhandledrejection` events that filters expected service errors and surfaces real bugs during development.
     * @param err - The `PromiseRejectionEvent` fired by the browser.
     * @remarks
     * - When `err.reason.origin === "serviceCall"` (Serenity service layer), the rejection is suppressed via `preventDefault()` and, unless `silent` or `kind !== "exception"`, logged to the console. This avoids noisy console errors for handled service failures.
     * - For all other rejections, a notification is shown only when {@link ErrorHandling.isDevelopmentMode} returns `true`.
     * @example
     * ```ts
     * window.addEventListener("unhandledrejection", ErrorHandling.unhandledRejectionHandler);
     * ```
     */
    function unhandledRejectionHandler(err: PromiseRejectionEvent): void;
}
/**
 * Represents a Fluent object, which is similar to jQuery but works for only one element.
 * It implements the `ArrayLike` interface and can have 0 (null) or 1 element.
 */
export interface Fluent<TElement extends HTMLElement = HTMLElement> extends ArrayLike<TElement> {
    /**
     * Adds one or more classes to the element. Any falsy value is ignored.
     *
     * @param value The class or classes to add. It can be a string, boolean, or an array of strings or booleans.
     * @returns The Fluent object itself.
     */
    addClass(value: string | boolean | (string | boolean)[]): this;
    /**
     * Appends content to the element.
     *
     * @param child The content to append. It can be a string, a Node object, or another Fluent object.
     * @returns The Fluent object itself.
     */
    append(child: string | Node | Fluent<any>): this;
    /**
     * Inserts content after the element.
     *
     * @param content The content to insert. It can be a string, a Node object, or another Fluent object.
     * @returns The Fluent object itself.
     */
    after(content: string | Node | Fluent<any>): this;
    /**
     * Appends the element to the specified parent element.
     *
     * @param parent The parent element to append to. It can be an Element object or another Fluent object.
     * @returns The Fluent object itself.
     */
    appendTo(parent: Element | Fluent<any>): this;
    /**
     * Gets the value of the specified attribute.
     *
     * @param name The name of the attribute.
     * @returns The value of the attribute.
     */
    attr(name: string): string;
    /**
     * Sets the value of the specified attribute.
     *
     * @param name The name of the attribute.
     * @param value The value of the attribute. If the value is falsy the attribute is removed.
     * @returns The Fluent object itself if a value is provided.
     */
    attr(name: string, value: string | number | boolean | null | undefined): this;
    /**
     * Inserts content before the element.
     *
     * @param content The content to insert. It can be a string, a Node object, or another Fluent object.
     * @returns The Fluent object itself.
     */
    before(content: string | Node | Fluent<any>): this;
    /**
     * Gets the children of the element as an array (not Fluent)
     *
     * @param selector Optional. A CSS selector to filter the children.
     * @returns An array of HTMLElement objects representing the children.
     */
    children<TElement extends HTMLElement = HTMLElement>(selector?: string): TElement[];
    /**
     * Sets (overrides) the class attribute of the element. Any falsy value is ignored.
     *
     * @param value The class or classes to add. It can be a string, boolean, or an array of strings or booleans.
     * @returns The Fluent object itself.
     */
    class(value: string | boolean | (string | boolean)[]): this;
    /**
     * Triggers a click event on the element.
     *
     * @returns The Fluent object itself.
     */
    click(): this;
    /**
     * Adds a click event listener on the element.
     *
     * @param listener A callback function to execute when the click event is triggered.
     * @returns The Fluent object itself.
     */
    click(listener: (e: MouseEvent) => void): this;
    /**
     * Gets the closest ancestor of the element that matches the specified selector.
     *
     * @param selector A CSS selector to match against.
     * @returns A Fluent object representing the closest ancestor element.
     */
    closest<TElement extends HTMLElement = HTMLElement>(selector: string): Fluent<TElement>;
    /**
     * Gets the value of the specified `data-*` attribute.
     *
     * @param name - Name of the data attribute without the `data-` prefix.
     * @returns The attribute value, or `null`/`undefined` when not present.
     */
    data(name: string): string;
    /**
     * Sets the value of the specified `data-*` attribute.
     *
     * @param name - Name of the data attribute without the `data-` prefix.
     * @param value - Value to set; `null`/`undefined` removes the attribute via {@link Fluent.attr}.
     * @returns The Fluent object itself.
     */
    data(name: string, value: string): this;
    /**
     * Executes a callback function for the element in the Fluent object if it is not null.
     *
     * @param callback The callback function to execute for each element.
     * @returns The Fluent object itself.
     */
    each(callback: (el: TElement) => void): this;
    /**
     * Gets the underlying HTML element.
     *
     * @returns The underlying HTML element.
     */
    getNode(): TElement;
    /**
     * Removes all child nodes from the element. It also clears event handlers attached via Fluent, and disposes any attached widgets.
     *
     * @returns The Fluent object itself.
     */
    empty(): this;
    /**
     * Finds all elements that match the specified selector within the element.
     *
     * @param selector A CSS selector to match against.
     * @returns An array of elements that match the selector.
     */
    findAll<TElement extends HTMLElement = HTMLElement>(selector: string): TElement[];
    /**
     * Finds each element that matches the specified selector within the element and executes a callback function for each found element as a Fluent object.
     *
     * @param selector A CSS selector to match against.
     * @param callback The callback function to execute for each found element. It receives a Fluent object for each element.
     * @returns The Fluent object itself.
     */
    findEach<TElement extends HTMLElement = HTMLElement>(selector: string, callback: (el: Fluent<TElement>, index: number) => void): this;
    /**
     * Finds the first element that matches the specified selector within the element.
     *
     * @param selector A CSS selector to match against.
     * @returns A Fluent object representing the first element that matches the selector.
     */
    findFirst<TElement extends HTMLElement = HTMLElement>(selector: string): Fluent<TElement>;
    /**
     * Sets focus on the element.
     *
     * @returns The Fluent object itself.
     */
    focus(): this;
    /**
     * Checks if the element has the specified class.
     *
     * @param klass The class to check for.
     * @returns `true` if the element has the class, `false` otherwise.
     */
    hasClass(klass: string): boolean;
    /**
     * Gets whether the element is hidden (`hidden` property).
     *
     * @param name - Reserved attribute name parameter for compatibility; not used for the `hidden` property check.
     * @returns `true` if the element is hidden, otherwise `false`.
     */
    hidden(name: string): boolean;
    /**
     * Sets whether the element is hidden.
     *
     * @param value - When `true` sets `element.hidden = true`, otherwise `false`.
     * @returns The Fluent object itself.
     */
    hidden(value: boolean): this;
    /**
     * Hides the element by setting its hidden property to true.
     *
     * @returns The Fluent object itself.
     */
    hide(): this;
    /**
     * Gets the widget associated with the element.
     *
     * @param type Optional. The constructor function of the widget.
     * @returns The widget associated with the element.
     */
    getWidget<TWidget>(type?: {
        new (...args: any[]): TWidget;
    }): TWidget;
    /**
     * Inserts the element after the specified reference element.
     *
     * @param referenceNode The reference element to insert after. It can be an HTMLElement object or another Fluent object.
     * @returns The Fluent object itself.
     */
    insertAfter(referenceNode: HTMLElement | Fluent<HTMLElement>): this;
    /**
     * Inserts the element before the specified reference element.
     *
     * @param referenceNode The reference element to insert before. It can be an HTMLElement object or another Fluent object.
     * @returns The Fluent object itself.
     */
    insertBefore(referenceNode: HTMLElement | Fluent<HTMLElement>): this;
    /**
     * Gets an iterator for the elements in the Fluent object.
     *
     * @returns An iterator for the elements in the Fluent object.
     */
    [Symbol.iterator]: TElement[];
    /**
     * Gets the element at the specified index.
     *
     * @param n The index of the element.
     * @returns The element at the specified index.
     */
    readonly [n: number]: TElement;
    /**
     * Gets the number of elements in the Fluent object. Can only be 1 or 0.
     */
    readonly length: number;
    /**
     * Removes an event listener from the element.
     *
     * @param type - Event type, may include a `.namespace` suffix (e.g. `"click.myNs"`).
     * @param listener - Event listener to remove.
     * @returns The Fluent object itself.
     */
    off<K extends keyof HTMLElementEventMap>(type: K, listener: (this: HTMLElement, ev: HTMLElementEventMap[K]) => any): this;
    /**
     * Removes event listener(s) for the given type / namespace.
     *
     * @param type - Event type or `.namespace`; when only a namespace is handled all matching listeners are removed.
     * @returns The Fluent object itself.
     */
    off(type: string): this;
    /**
     * Removes an event listener from the element.
     *
     * @param type - Event type, may include a `.namespace`.
     * @param listener - Event listener to remove.
     * @returns The Fluent object itself.
     */
    off(type: string, listener: EventListener): this;
    /**
     * Removes a delegated event listener.
     *
     * @param type - Event type, may include a `.namespace`.
     * @param selector - Delegation selector used when the listener was added.
     * @param delegationHandler - Delegated handler to remove.
     * @returns The Fluent object itself.
     */
    off(type: string, selector: string, delegationHandler: Function): this;
    /**
     * Adds an event listener to the element. Supports namespaced and delegated events via the shared `fluent-events` module.
     *
     * @param type - Event type, may include a `.namespace` suffix.
     * @param listener - Event listener to add.
     * @returns The Fluent object itself.
     */
    on<K extends keyof HTMLElementEventMap>(type: K, listener: (this: HTMLElement, ev: HTMLElementEventMap[K]) => any): this;
    /**
     * Adds an event listener to the element.
     *
     * @param type - Event type, may include a `.namespace`.
     * @param listener - Event listener to add.
     * @returns The Fluent object itself.
     */
    on(type: string, listener: EventListener): this;
    /**
     * Adds a delegated event listener to the element.
     *
     * @param type - Event type, may include a `.namespace`.
     * @param selector - CSS selector to delegate to.
     * @param delegationHandler - Handler invoked when the delegated target matches.
     * @returns The Fluent object itself.
     */
    on(type: string, selector: string, delegationHandler: Function): this;
    /**
     * Adds a one-time event listener that is automatically removed after the first invocation.
     *
     * @param type - Event type, may include a `.namespace` suffix.
     * @param listener - Event listener to add.
     * @returns The Fluent object itself.
     */
    one<K extends keyof HTMLElementEventMap>(type: K, listener: (this: HTMLElement, ev: HTMLElementEventMap[K]) => any): this;
    /**
     * Adds a one-time event listener to the element.
     *
     * @param type - Event type, may include a `.namespace`.
     * @param listener - Event listener to add.
     * @returns The Fluent object itself.
     */
    one(type: string, listener: EventListener): this;
    /**
     * Adds a one-time delegated event listener to the element.
     *
     * @param type - Event type, may include a `.namespace`.
     * @param selector - CSS selector to delegate to.
     * @param delegationHandler - Handler invoked once when the delegated target matches.
     * @returns The Fluent object itself.
     */
    one(type: string, selector: string, delegationHandler: Function): this;
    /**
     * Checks if the element matches the specified selector.
     *
     * @param selector A CSS selector to match against.
     * @returns `true` if the element matches the selector, `false` otherwise.
     */
    matches(selector: string): boolean;
    /**
     * Gets the next sibling element that matches the specified selector, or the first sibling if no selector is provided..
     *
     * @param selector Optional. A CSS selector to filter the next sibling.
     * @returns A Fluent object representing the next sibling element.
     */
    nextSibling(selector?: string): Fluent<any>;
    /**
     * Gets the parent element of the element.
     *
     * @returns A Fluent object representing the parent element.
     */
    parent<TElement extends HTMLElement = HTMLElement>(): Fluent<TElement>;
    /**
     * Prepends content to the element.
     *
     * @param child The content to prepend. It can be a string, a Node object, or another Fluent object.
     * @returns The Fluent object itself.
     */
    prepend(child: string | Node | Fluent<any>): this;
    /**
     * Prepends the element to the specified parent element.
     *
     * @param parent The parent element to prepend to. It can be an Element object or another Fluent object.
     * @returns The Fluent object itself.
     */
    prependTo(parent: Element | Fluent<any>): this;
    /**
     * Gets the previous sibling element that matches the specified selector, or the first sibling if no selector is provided.
     *
     * @param selector Optional. A CSS selector to filter the previous sibling.
     * @returns A Fluent object representing the previous sibling element.
     */
    prevSibling(selector?: string): Fluent<any>;
    /**
     * Removes the element from the DOM. It also removes event handlers and disposes widgets by calling "disposing" event handlers.
     *
     * @returns The Fluent object itself.
     */
    remove(): this;
    /**
     * Removes the specified attribute from the element.
     *
     * @param name The name of the attribute to remove.
     * @returns The Fluent object itself.
     */
    removeAttr(name: string): this;
    /**
     * Removes one or more classes from the element. Any falsy value is ignored.
     *
     * @param value The class or classes to remove. It can be a string, boolean, or an array of strings or booleans.
     * @returns The Fluent object itself.
     */
    removeClass(value: string | boolean | (string | boolean)[]): this;
    /**
     * Shows the element by setting its hidden property to false.
     *
     * @returns The Fluent object itself.
     */
    show(): this;
    /**
     * Executes a callback function to modify the inline style of the element.
     *
     * @param callback The callback function to modify the inline style.
     * @returns The Fluent object itself.
     */
    style(callback: (css: CSSStyleDeclaration) => void): this;
    /**
     * Gets the text content of the element.
     *
     * @returns The current `textContent` of the element.
     */
    text(): string;
    /**
     * Sets the text content of the element.
     *
     * @param value - Text to set as `textContent`.
     * @returns The Fluent object itself.
     */
    text(value: string): this;
    /**
     * Toggles the visibility of the element.
     *
     * @param flag Optional. A flag indicating whether to show or hide the element. If not provided, the visibility will be toggled.
     * @returns The Fluent object itself.
     */
    toggle(flag?: boolean): this;
    /**
     * Toggles one or more classes on the element. If the class exists, it is removed; otherwise, it is added.
     *
     * @param value - Class or classes to toggle. Strings are split on whitespace; arrays are flattened; falsy entries are ignored.
     * @param add - When `true` forces addition, when `false` forces removal, when omitted toggles.
     * @returns The Fluent object itself.
     */
    toggleClass(value: (string | boolean | (string | boolean)[]), add?: boolean): this;
    /**
     * Triggers a specified event on the element.
     *
     * @param type The type of the event to trigger.
     * @param args Optional. An object that specifies event-specific initialization properties.
     * @returns The Fluent object itself.
     */
    trigger(type: string, args?: any): this;
    /**
     * Tries to get the widget associated with the element.
     *
     * @param type Optional. The constructor function of the widget.
     * @returns The widget associated with the element, or `null` if no widget is found.
     */
    tryGetWidget<TWidget>(type?: {
        new (...args: any[]): TWidget;
    }): TWidget;
    /**
     * Sets the value of the element (input / select / textarea).
     *
     * @param value - Value to set.
     * @returns The Fluent object itself.
     */
    val(value: string): this;
    /**
     * Gets the value of the element (input / select / textarea).
     *
     * @returns The current value of the element.
     */
    val(): string;
}
/**
 * Creates a {@link Fluent} wrapper from a tag name or an existing element.
 * @param tag - Tag name to create (e.g. `"div"`). Must match `^[a-zA-Z][a-zA-Z0-9\\-]*$`; otherwise an empty wrapper is returned.
 * @returns A {@link Fluent} wrapping the newly created element.
 */
export declare function Fluent<K extends keyof HTMLElementTagNameMap>(tag: K): Fluent<HTMLElementTagNameMap[K]>;
export declare namespace Fluent {
    var ready: (callback: () => void) => void;
    var byId: <TElement extends HTMLElement>(id: string) => Fluent<TElement>;
    var findAll: <TElement extends HTMLElement>(selector: string) => TElement[];
    var findEach: <TElement extends HTMLElement>(selector: string, callback: (el: Fluent<TElement>) => void) => void;
    var findFirst: <TElement extends HTMLElement>(selector: string) => Fluent<TElement>;
}
/**
 * Wraps an existing element in a {@link Fluent} instance.
 * @param element - Element to wrap; `null` / `undefined` yields an empty wrapper.
 * @returns A {@link Fluent} wrapping `element`.
 */
export declare function Fluent<TElement extends HTMLElement>(element: TElement): Fluent<TElement>;
/**
 * Wraps an `EventTarget` (typically an `HTMLElement`) in a {@link Fluent} instance.
 * @param element - Target to wrap.
 * @returns A {@link Fluent} wrapping `element`.
 */
export declare function Fluent(element: EventTarget): Fluent<HTMLElement>;
/**
 * Static helpers that operate on raw DOM elements without requiring a {@link Fluent} wrapper.
 * @remarks Supports jQuery-style namespaced and delegated events via the shared `fluent-events` module.
 */
export declare namespace Fluent {
    /**
     * Adds an event listener, with optional delegation and namespace support.
     * @param element - Target element to listen on.
     * @param type - Event type; may include a `.namespace` suffix (e.g. `"click.myNs"`).
     * @param listener - Callback to invoke when the event fires.
     * @returns `void`.
     */
    function on<K extends keyof HTMLElementEventMap>(element: EventTarget, type: K, listener: (this: HTMLElement, ev: HTMLElementEventMap[K]) => any): void;
    /**
     * Adds an event listener.
     * @param element - Target element to listen on.
     * @param type - Event type; may include a `.namespace` suffix.
     * @param listener - Callback to invoke when the event fires.
     * @returns `void`.
     */
    function on(element: EventTarget, type: string, listener: EventListener): void;
    /**
     * Adds a delegated event listener.
     * @param element - Target element to listen on.
     * @param type - Event type; may include a `.namespace` suffix.
     * @param selector - CSS selector to delegate to.
     * @param delegationHandler - Handler invoked when the delegated target matches.
     * @returns `void`.
     */
    function on(element: EventTarget, type: string, selector: string, delegationHandler: Function): void;
    /**
     * Adds a one-time event listener that is automatically removed after the first invocation.
     * @param element - Target element to listen on.
     * @param type - Event type; may include a `.namespace` suffix.
     * @param listener - Callback to invoke once when the event fires.
     * @returns `void`.
     */
    function one<K extends keyof HTMLElementEventMap>(element: EventTarget, type: K, listener: (this: HTMLElement, ev: HTMLElementEventMap[K]) => any): void;
    /**
     * Adds a one-time event listener.
     * @param element - Target element to listen on.
     * @param type - Event type; may include a `.namespace` suffix.
     * @param listener - Callback to invoke once when the event fires.
     * @returns `void`.
     */
    function one(element: EventTarget, type: string, listener: EventListener): void;
    /**
     * Adds a one-time delegated event listener.
     * @param element - Target element to listen on.
     * @param type - Event type; may include a `.namespace` suffix.
     * @param selector - CSS selector to delegate to.
     * @param delegationHandler - Handler invoked once when the delegated target matches.
     * @returns `void`.
     */
    function one(element: EventTarget, type: string, selector: string, delegationHandler: Function): void;
    /**
     * Removes an event listener (or all listeners for a namespaced type).
     * @param element - Target element.
     * @param type - Event type; may include a `.namespace`. When only a namespace is handled, all matching listeners are removed.
     * @param listener - Specific callback to remove. When omitted, all listeners for `type` are removed.
     * @returns `void`.
     */
    function off<K extends keyof HTMLElementEventMap>(element: EventTarget, type: K, listener?: (this: HTMLElement, ev: HTMLElementEventMap[K]) => any): void;
    /**
     * Removes an event listener.
     * @param element - Target element.
     * @param type - Event type; may include a `.namespace`.
     * @param listener - Specific callback to remove. When omitted, all listeners for `type` are removed.
     * @returns `void`.
     */
    function off(element: EventTarget, type: string, listener?: EventListener): void;
    /**
     * Removes a delegated event listener.
     * @param element - Target element.
     * @param type - Event type; may include a `.namespace`.
     * @param selector - Delegation selector used when the listener was added.
     * @param delegationHandler - Delegated handler to remove.
     * @returns `void`.
     */
    function off(element: EventTarget, type: string, selector?: string, delegationHandler?: Function): void;
    /**
     * Dispatches a synthetic event on the element.
     * @param element - Target element to dispatch on.
     * @param type - Event type to trigger (e.g. `"click"`, `"change"`).
     * @param args - Optional properties merged into the created `Event` / `CustomEvent` (`detail`, `bubbles`, etc.).
     * @returns The dispatched event. Use {@link Fluent.isDefaultPrevented} to test whether `preventDefault()` was called.
     */
    function trigger(element: EventTarget, type: string, args?: any): Event & {
        isDefaultPrevented?(): boolean;
    };
    /**
     * Adds one or more classes to the element.
     * @param element - Target element.
     * @param value - Class name(s) to add. Strings are split on whitespace; arrays are flattened; falsy entries are ignored.
     * @returns `void`.
     */
    function addClass(element: Element, value: string | boolean | (string | boolean)[]): void;
    /**
     * Removes all child nodes from the element, notifying `disposing` handlers and clearing Fluent event listeners.
     * @param element - Element to empty. No-op when `null` / `undefined`.
     * @returns `void`.
     */
    function empty(element: Element): void;
    /**
     * Tests whether the element is considered visible (jQuery `:visible` semantics).
     * @param element - Element to test.
     * @returns `true` when the element has non-zero `offsetWidth` / `offsetHeight` or any client rects.
     */
    function isVisibleLike(element: Element): boolean;
    /**
     * Removes the element from the DOM, clearing Fluent event handlers and firing `disposing` notifications for the element and its descendants.
     * @param element - Element to remove. No-op when `null` / `undefined`.
     * @returns `void`.
     */
    function remove(element: Element): void;
    /**
     * Removes one or more classes from the element.
     * @param element - Target element.
     * @param value - Class name(s) to remove. Falsy entries are ignored.
     * @returns `void`.
     */
    function removeClass(element: Element, value: string | boolean | (string | boolean)[]): void;
    /**
     * Shows or hides the element, handling `hidden`, `display:none`, and `.hidden` class.
     * @param element - Target element.
     * @param flag - When `true`, shows the element; when `false`, hides it; when omitted, toggles the current visibility.
     * @returns `void`.
     */
    function toggle(element: Element, flag?: boolean): void;
    /**
     * Toggles one or more classes on the element.
     * @param element - Target element.
     * @param value - Class name(s) to toggle. Falsy entries are ignored.
     * @param add - When `true`, forces addition; when `false`, forces removal; when omitted, each class is toggled.
     * @returns `void`.
     */
    function toggleClass(element: Element, value: string | boolean | (string | boolean)[], add?: boolean): void;
    /**
     * Normalizes a class value (string, boolean flag, or nested array) to a space-separated class string.
     * @param value - Value to normalize. Non-string primitives are stringified; booleans and `null` / `undefined` yield `""`; arrays are recursively flattened and falsy entries dropped.
     * @returns The concatenated class string (may be empty).
     */
    function toClassName(value: string | boolean | (string | boolean)[]): string;
    /**
     * Tests whether the element is an input-like control (`input`, `select`, `textarea`, or `button`).
     * @param element - Element to test.
     * @returns `true` when the element's tag name matches an input-like tag.
     */
    function isInputLike(element: Element): element is (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement);
    /** CSS selector that matches input-like elements (`input,select,textarea,button`). */
    const inputLikeSelector = "input,select,textarea,button";
    /**
     * Tests whether a tag name is an input-like tag.
     * @param tag - Tag name to test (case-insensitive).
     * @returns `true` when `tag` is `input`, `select`, `textarea`, or `button`.
     */
    function isInputTag(tag: string): boolean;
    /**
     * Tests whether `preventDefault()` was called on the event, supporting both native and jQuery-wrapped events.
     * @param event - Event object, possibly with a jQuery `isDefaultPrevented()` method.
     * @returns `true` when `defaultPrevented` is `true` or `isDefaultPrevented()` returns `true`.
     */
    function isDefaultPrevented(event: {
        defaultPrevented?: boolean;
        isDefaultPrevented?: () => boolean;
    }): boolean;
    /**
     * Reads a property from the event, falling back to wrapped/original event containers.
     * @param event - Event object, potentially jQuery-wrapped (`originalEvent`, `nativeEvent`).
     * @param prop - Property name to read.
     * @returns The property value, or `undefined` when not found. Lookup order: `event[prop]` → `event.nativeEvent[prop]` → `event.originalEvent[prop]` / `event.nativeEvent.originalEvent[prop]` → `event.detail[prop]`.
     */
    function eventProp(event: any, prop: string): any;
}
/**
 * Locale settings for number formatting, mirroring .NET `NumberFormatInfo`.
 * @remarks Used by {@link formatNumber}, {@link parseDecimal}, and {@link parseInteger} via {@link Culture}.
 */
export interface NumberFormat {
    /** Character used as the decimal separator (e.g. `"."` or `","`). */
    decimalSeparator: string;
    /** Character used to group thousands (e.g. `","` or `"."`). */
    groupSeparator?: string;
    /** Default number of fractional digits for `"f"` / `"n"` / `"c"` / `"p"` formats. @defaultValue `2` (Invariant). */
    decimalDigits?: number;
    /** Symbol for positive numbers (rarely displayed). @defaultValue `"+"`. */
    positiveSign?: string;
    /** Symbol for negative numbers. @defaultValue `"-"`. */
    negativeSign?: string;
    /** String rendered for `NaN` values. */
    nanSymbol?: string;
    /** Symbol appended for percent (`"p"`) formatting. @defaultValue `"%"`. */
    percentSymbol?: string;
    /** Symbol appended for currency (`"c"`) formatting. @defaultValue `"$"`. */
    currencySymbol?: string;
}
/**
 * Locale settings for date/time formatting, mirroring .NET `DateTimeFormatInfo`.
 * @remarks Consumed by {@link formatDate} and {@link parseDate} via {@link Culture}.
 */
export interface DateFormat {
    /** Character separating date parts (e.g. `"/"` or `"."`). */
    dateSeparator?: string;
    /** Default date-only format string (e.g. `"dd/MM/yyyy"`). */
    dateFormat?: string;
    /** Token order for parsing ambiguous numeric dates: `"dmy"`, `"mdy"`, or `"ymd"`. */
    dateOrder?: string;
    /** Default combined date+time format string (e.g. `"dd/MM/yyyy HH:mm:ss"`). */
    dateTimeFormat?: string;
    /**
     * Long date pattern of the culture (e.g. `"dddd, MMMM d, yyyy"`), used by the `"D"` format of {@link formatDate}.
     * Unlike {@link dateFormat}, it is the pattern of the culture itself, with the order of the words of its language.
     */
    longDateFormat?: string;
    /** Month and day pattern of the culture (e.g. `"MMMM d"`, or `"d MMMM"` in many languages), used by the `"M"` format of {@link formatDate}. */
    monthDayFormat?: string;
    /** Year and month pattern of the culture (e.g. `"MMMM yyyy"`), used by the `"Y"` format of {@link formatDate}. */
    yearMonthFormat?: string;
    /** Designator for AM hours (used with `t`/`tt` tokens). @defaultValue `"AM"`. */
    amDesignator?: string;
    /** Designator for PM hours (used with `t`/`tt` tokens). @defaultValue `"PM"`. */
    pmDesignator?: string;
    /** Character separating time parts. @defaultValue `":"`. */
    timeSeparator?: string;
    /** Index of the first day of the week (`0` = Sunday, `1` = Monday). */
    firstDayOfWeek?: number;
    /** Full day names starting with Sunday — 7 entries. */
    dayNames?: string[];
    /** Abbreviated day names (e.g. `"Sun"`, `"Mon"`). — 7 entries. */
    shortDayNames?: string[];
    /** Two-letter day names (e.g. `"Su"`, `"Mo"`). — 7 entries. */
    minimizedDayNames?: string[];
    /** Full month names starting with January — 12 entries plus a trailing empty slot for compatibility. */
    monthNames?: string[];
    /** Abbreviated month names (e.g. `"Jan"`, `"Feb"`). — 12 entries plus a trailing empty slot. */
    shortMonthNames?: string[];
    /**
     * Full month names in the genitive case, used by {@link formatDate} instead of {@link monthNames} when the
     * format also has a day number (`d` or `dd`), as .NET does, e.g. "17 listopada" instead of "17 listopad" in
     * Polish. Not set when they are the same as the month names, which they are in most languages.
     */
    monthGenitiveNames?: string[];
    /** Abbreviated month names in the genitive case, see {@link monthGenitiveNames}. Not set when they are the same as {@link shortMonthNames}. */
    shortMonthGenitiveNames?: string[];
}
/**
 * Combined locale settings, mirroring .NET `CultureInfo`.
 * @remarks Extends both {@link NumberFormat} and {@link DateFormat} with string comparison helpers.
 */
export interface Locale extends NumberFormat, DateFormat {
    /**
     * Locale-aware string comparator, analogous to `String.Compare`.
     * @param a - First string to compare (may be `null`).
     * @param b - Second string to compare (may be `null`).
     * @returns Negative if `a < b`, positive if `a > b`, `0` if equal.
     */
    stringCompare?: (a: string, b: string) => number;
    /**
     * Locale-aware upper-casing function.
     * @param a - String to convert.
     * @returns The upper-cased string.
     */
    toUpper?: (a: string) => string;
}
/**
 * Invariant locale with US-English / POSIX defaults, analogous to `CultureInfo.InvariantCulture`.
 * @remarks Used as the fallback for {@link Culture} and as the baseline for parsing/formatting when no culture is supplied.
 */
export declare let Invariant: Locale;
/**
 * Current culture used by all formatting and parsing helpers, analogous to `CultureInfo.CurrentCulture`.
 * @remarks
 * Initialized by {@link resetCultureSettings}. When a `<script id="ScriptCulture">` element containing a JSON object is present (rendered by `_LayoutHead.cshtml`), its values override the defaults. The `DecimalSeparator` / `GroupSeparator` keys are mapped explicitly; remaining keys are camel-cased from PascalCase. The server sends the long date, month day and year month patterns, the names of the months and days, the AM / PM designators, the time separator and the first day of the week of its current culture there, so they are localized; without it they are the English ones of {@link Invariant}.
 */
export declare let Culture: Locale;
/**
 * Resets {@link Culture} to its default values derived from {@link Invariant}.
 * @remarks
 * - Sets `dateOrder` to `"dmy"`, `dateFormat` to `"dd/MM/yyyy"`, the long date, month day and year month patterns to the matching day-first ones (`"dddd, d MMMM yyyy"`, `"d MMMM"`, `"MMMM yyyy"`), and installs a `stringCompare` based on `String.prototype.localeCompare` with `document.documentElement.lang` when available.
 * - If a `<script id="ScriptCulture">` JSON block exists, its properties override the defaults (with special handling for `DecimalSeparator` / `GroupSeparator`).
 * - Exports in `vite8-symbol-typeinfo-workaround.md` note that no `Symbol.typeInfo` side-effects occur here.
 */
export declare function resetCultureSettings(): void;
/**
 * Formats a string by replacing `{index[:format]}` placeholders with the supplied arguments, using {@link Culture} for locale-aware value formatting.
 * @param format - Composite format string (e.g. `"Hello {0}, you have {1:n2} messages"`). `{{` / `}}` are escaped to a single brace.
 * @param prm - Values to substitute; each may be a number, `Date`, or any object with a `format(formatSpec, locale)` method. Nullish values render as empty strings.
 * @returns The formatted string.
 * @example
 * ```ts
 * stringFormat("Hello {0}, balance {1:c}", "Alice", 1234.5); // uses Culture currency symbol
 * ```
 */
export declare function stringFormat(format: string, ...prm: any[]): string;
/**
 * Locale-specific variant of {@link stringFormat}.
 * @param l - Locale whose settings are applied when formatting each argument.
 * @param format - Composite format string with `{index[:format]}` placeholders.
 * @param prm - Values to substitute. Numbers and Dates are formatted with `l`; objects with a `format` method are delegated to that method.
 * @returns The formatted string.
 */
export declare function stringFormatLocale(l: Locale, format: string, ...prm: any[]): string;
/**
 * Rounds a number to the specified number of fractional digits using "away from zero" rounding.
 * @param num - Value to round; `undefined` / `NaN` is forwarded to `Math.round` semantics.
 * @param d - Number of digits after the decimal point. @defaultValue `0` (integer rounding).
 * @returns The rounded value. `0` is normalized to `0` (not `-0`).
 * @remarks
 * Unlike `Math.round`, `1.5` rounds to `2` and `-1.5` rounds to `-2`. Implemented via exponent shifting to avoid floating-point artifacts.
 * @example
 * ```ts
 * round(1.005, 2); // 1.01
 * round(-1.5);     // -2
 * ```
 */
export declare let round: (num: number, d?: number) => number;
/**
 * Truncates a number toward zero to an integer.
 * @param n - Value to truncate; `null` / `undefined` returns `null`.
 * @returns The integer part of `n` (toward zero), or `null` for nullish input.
 * @example
 * ```ts
 * trunc(1.9);  // 1
 * trunc(-1.9); // -1
 * ```
 */
export declare let trunc: (n: number) => number;
/**
 * Formats a number using .NET-style numeric format strings and locale settings.
 * @param num - Value to format; `null` / `undefined` yields `""` and `NaN` yields `nanSymbol`.
 * @param format - Format specifier. `"g"` (general), `"d"`/`"x"`/`"e"`/`"f"`/`"n"`/`"c"`/`"p"`, or a custom pattern (`"#,##0.00"`, `"000"`, etc.). @defaultValue `"g"`.
 * @param decOrLoc - Either a {@link Locale} / {@link NumberFormat} object, or the decimal separator string for a lightweight inline locale.
 * @param grp - Group separator when `decOrLoc` is a decimal-separator string. Ignored otherwise.
 * @returns The formatted number string, applying grouping, decimal separator, and locale symbols from `decOrLoc` or {@link Culture}.
 * @remarks
 * - `"n"` / `"N"` insert grouping; `"c"`/`"p"` append `currencySymbol`/`percentSymbol` (percent multiplies by 100).
 * - Custom patterns quote literals with `'` and escape with `\`.
 * @example
 * ```ts
 * formatNumber(1234.5, "n2"); // e.g. "1,234.50" depending on Culture
 * formatNumber(0.42, "p0");   // e.g. "42%"
 * ```
 */
export declare function formatNumber(num: number, format?: string, decOrLoc?: string | NumberFormat, grp?: string): string;
/**
 * Parses a string as an integer using {@link Culture} grouping rules.
 * @param s - String to parse; `null` or whitespace yields `null`. Group separators for the current culture are stripped before validation.
 * @returns The parsed integer, `null` for empty/null input, or `NaN` when the string is not a valid integer.
 * @remarks
 * Unlike `parseInt`, only strings matching `^[+-]?\d+$` (after group-separator removal) are accepted; trailing characters cause `NaN`.
 */
export declare function parseInteger(s: string): number;
/**
 * Parses a string as a decimal number using {@link Culture} group and decimal separators.
 * @param s - String to parse; `null` or whitespace yields `null`. Group separators are stripped and the locale decimal separator is normalized to `"."` before `parseFloat`.
 * @returns The parsed number, `null` for empty/null input, or `NaN` when the string is not a valid decimal.
 * @remarks Only patterns matching `^\s*[+-]?\d*([decimalSep]\d*)?\s*$` are accepted.
 */
export declare function parseDecimal(s: string): number;
/**
 * Normalizes a value to an ID suitable for entity keys.
 * @param id - Candidate ID: a number is returned as-is; a string is trimmed and, when it is a plain integer with fewer than 15 characters, parsed to a number; otherwise the trimmed string is returned. `null`, `undefined`, or whitespace yields `null`.
 * @returns The normalized ID (`number` or `string`) or `null` for empty input.
 * @example
 * ```ts
 * toId(" 42 "); // 42
 * toId("abc");  // "abc"
 * toId("");     // null
 * ```
 */
export declare function toId(id: any): any;
/**
 * Formats a `Date` (or date string) using .NET-style format tokens and locale settings.
 * @param d - Date to format, or an ISO / locale date string that is first parsed. Falsy yields `""`.
 * @param format - Format string. Special single-letter presets: `"d"` (short date), `"D"` (long date of the culture, e.g. "Monday, December 8, 2026"), `"M"` (month and day, e.g. "December 8"), `"Y"` (year and month, e.g. "December 2026"), `"g"` (short datetime without seconds), `"G"` (full datetime), `"t"` (time only), `"s"` (sortable `yyyy-MM-ddTHH:mm:ss`), `"u"` (UTC sortable), `"U"` (locale datetime in UTC), `"i"`/`"id"`/`"it"` (JS `toString` variants). Like .NET, a single `"M"` is the month and day; prefixing with `"%"` forces a custom token (e.g. `"%M"` for the month number). When `null`, the locale's `dateFormat` is used.
 * @param locale - Locale overrides token names and separators. Defaults to {@link Culture}.
 * @returns The formatted date string, or `""` / the original string on parse failure.
 * @example
 * ```ts
 * formatDate(new Date(2019, 0, 1), "yyyy-MM-dd");                // "2019-01-01"
 * formatDate(new Date(2019, 0, 1, 12), "yyyy-MM-dd HH:mm:ss");   // "2019-01-01 12:00:00"
 * formatDate(new Date(2019, 0, 1, 12), "yyyy-MM-dd HH:mm:ss.fff"); // "2019-01-01 12:00:00.000"
 * formatDate(new Date(2019, 0, 1, 12), "yyyy-MM-dd HH:mm:ss.fff tt"); // "2019-01-01 12:00:00.000 PM"
 * formatDate(new Date(2019, 0, 1), "D", Invariant);              // "Tuesday, January 1, 2019"
 * formatDate(new Date(2019, 0, 1), "M", Invariant);              // "January 1"
 * ```
 */
export declare function formatDate(d: Date | string, format?: string, locale?: Locale): string;
/**
 * Formats a date as an ISO 8601 UTC timestamp (`yyyy-MM-ddTHH:mm:ss.sssZ`).
 * @param d - Date to format. `null` / `undefined` yields `""`.
 * @returns The UTC ISO string with zero-padded components, or `""` for nullish input.
 */
export declare function formatISODateTimeUTC(d: Date): string;
/**
 * Parses a string that is expected to be in ISO 8601 UTC date/time format.
 * @param s - String to parse; `null` yields `null`, empty string yields `null`, and non-ISO strings yield an invalid `Date` (`NaN`). Bare dates (`yyyy-MM-dd`, length 10) are normalized to midnight UTC.
 * @returns The parsed `Date`, `null` for null/empty input, or an invalid `Date` when the string does not match the ISO pattern.
 */
export declare function parseISODateTime(s: string): Date;
/**
 * Parses a date string in ISO 8601, locale, or JS date format.
 * @param s - String to parse; `null` / empty / whitespace yields `null`. ISO prefixes (`yyyy-MM-dd` / `yyyy-MM-ddTHH:mm:ss`) are delegated to {@link parseISODateTime}; strings containing a space and colon are split into date + time halves. Numeric parts are validated and two-digit years are expanded using a 10-year sliding window.
 * @param dateOrder - Override for ambiguous numeric dates (`"dmy"` / `"mdy"` / `"ymd"`). Defaults to {@link Culture}.`dateOrder`.
 * @returns The parsed `Date`, `null` for empty input, or an invalid `Date` (`NaN`) when the string is not a valid date.
 */
export declare function parseDate(s: string, dateOrder?: string): Date;
/**
 * Splits a date string into its numeric parts using the first detected separator. The spaces around the parts, and a dot
 * at the end, are left out, as in "2025. 02. 22.", which is how some languages write a date.
 * @param s - String to split; trimmed before inspection. `null` / empty yields `null`.
 * @returns An array of substrings split by `"/"`, `"."`, `"-"`, or `"\"` (whichever appears first), or a single-element array when none of those separators is present.
 */
export declare function splitDateString(s: string): string[];
/**
 * Sanitizes an HTML string with {@link sanitizeHtml}, and returns its content as a fragment that can be appended to the
 * page, returned from a formatter, or used as a child in JSX. Use it to show HTML written by users, e.g. with an HTML editor.
 *
 * Unlike setting the result of `sanitizeHtml` as `innerHTML`, inline styles also work under a content security policy that
 * blocks them, and don't log errors, as they are set by script. Only the styles of formatted text are kept, e.g. colors,
 * alignment, fonts, margins and borders, but not `position`. The content of `style` elements is removed, `form` elements
 * are replaced with their content, and the attributes that open a popover or a dialog are removed. Wide content can still
 * overflow, so set `overflow` for its container where that matters. Classes are kept, so also set `contain: paint` for the
 * container of HTML written by users, as a class of the page, e.g. `position-fixed`, could put the content over the rest of it.
 * @param dirtyHtml - Untrusted HTML markup. The fragment is empty if it is null or empty.
 * @returns A new fragment. Like any other fragment, it is empty after it is appended to an element.
 */
export declare function sanitizeHtmlToFragment(dirtyHtml: string): DocumentFragment;
/**
 * Adds one or more entries to the global localization table.
 * @param obj - Either a single key (string) whose value is `pre`, or a nested object map where leaf string values are stored under dot-joined keys (recursively). Pass `null`/`undefined`/empty to no-op.
 * @param pre - Prefix prepended to each key, or the value when `obj` is a string. Defaults to `""` for object mode.
 * @remarks The table is stored on the global object under {@link localTextTableSymbol} and is shared across the application. Nested objects are flattened with `.` separators (e.g. `{ a: { b: "x" } }` with `pre="Ns."` registers `"Ns.a.b"`).
 * An empty key has the text of the parent itself (e.g. `{ a: { "": "y", b: "x" } }` registers `"a"` and `"a.b"`).
 * @example
 * ```ts
 * addLocalText({ "Db.Northwind.CustomerName": "Customer Name" });
 * addLocalText("Db.Northwind.CustomerName", "Customer Name");
 * addLocalText({ Customer: { Name: "Name" } }, "Db.Northwind.");
 * ```
 */
export declare function addLocalText(obj: string | Record<string, string | Record<string, any>>, pre?: string): void;
/**
 * Retrieves a localized string for a key, falling back gracefully.
 * @param key - Localization key to look up (e.g. `"Dialogs.YesButton"`). If falsy, an empty string or `defaultText` is returned.
 * @param defaultText - Optional fallback returned when the key is not found. When omitted, the key itself is returned.
 * @returns The localized value, `defaultText` if provided, the key itself, or `""` for nullish keys.
 * @example
 * ```ts
 * localText("Dialogs.YesButton"); // "Yes" if registered, otherwise "Dialogs.YesButton"
 * localText("Missing.Key", "Fallback"); // "Fallback"
 * ```
 */
export declare function localText(key: string, defaultText?: string): string;
/**
 * Tries to retrieve a localized string without falling back to the key.
 * @param key - Localization key to look up.
 * @returns The localized value if found, otherwise `undefined` (unlike {@link localText} which returns the key).
 */
export declare function tryGetText(key: string): string | undefined;
/**
 * Creates a typed proxy that resolves nested property access to localized strings.
 * The proxy lazily wraps each level of `tpl`; property access concatenates `pfx` with the property name and performs the lookup according to `mode`.
 * @param obj - Target object to proxy (usually `{}`). Mutated in place with hidden symbols and returned as a `Proxy`.
 * @param pfx - Prefix prepended to every key lookup (e.g. `"Db.Northwind."`). Pass `""` for no prefix.
 * @param tpl - Template object whose shape defines the available text keys; leaf values determine nesting. `null`/`undefined` leaves resolve to string lookups, objects create nested sub-proxies.
 * @param mode - Lookup strategy: `undefined` uses {@link localText} (returns key on miss), `"asTry"` uses {@link tryGetText} (returns `undefined` on miss), `"asKey"` returns the generated key without any lookup.
 * @returns A proxy over `obj` augmented with `asTry()` and `asKey()` mode-switchers. Access a leaf string like `proxy.foo.bar` to get the localized text for `"<pfx>foo.bar"`.
 * @example
 * ```ts
 * const texts = proxyTexts({}, "", { user: { name: {} } });
 * texts.user.name.first // localText("user.name.first")
 * texts.user.asTry().name.first // tryGetText("user.name.first")
 * texts.user.asKey().name.first // "user.name.first"
 * ```
 */
export declare function proxyTexts<T extends Record<string, any> = Record<string, any>>(obj: T, pfx: string, tpl: Record<string, any>, mode?: "asTry" | "asKey"): Record<string, any> & {
    asTry(): T;
    asKey(): T;
};
/**
 * List of available languages for the translation UI.
 * Each entry pairs a language identifier with its display name.
 */
export type LanguageList = {
    id: string; /** Human-readable language name. */
    text: string;
}[];
/**
 * Options passed to {@link TranslationConfig.translateTexts} to request machine/human translations.
 */
export type TranslateTextsOptions = {
    /** The source language ID */
    SourceLanguageID?: string;
    /** An array of inputs for translation */
    Inputs: {
        /** The text key to be translated */
        TextKey?: string;
        /** The target language ID */
        TargetLanguageID?: string;
        /** The source text to be translated */
        SourceText?: string;
    }[];
};
/**
 * Result returned by {@link TranslationConfig.translateTexts} containing translated entries.
 */
export type TranslateTextsResult = {
    /** An array of resulting translations */
    Translations?: {
        /** The text key that was translated */
        TextKey?: string;
        /** The target language ID */
        TargetLanguageID?: string;
        /** The translated text */
        TranslatedText?: string;
    }[];
};
/**
 * Global configuration hooks for the optional translation service integration.
 * Assign these before invoking translation features in the UI.
 */
export declare const TranslationConfig: {
    /** Retrieves the list of available languages */
    getLanguageList: () => LanguageList;
    /** A function to translate texts based on provided options */
    translateTexts: (opt: TranslateTextsOptions) => PromiseLike<TranslateTextsResult>;
};
/**
 * Alias for {@link localText}.
 * @deprecated Prefer {@link localText} directly for better discoverability and consistency.
 */
export declare const text: typeof localText;
/**
 * Legacy namespace for local-text helpers.
 * @deprecated Use the top-level {@link addLocalText} and {@link localText} functions instead.
 */
export declare namespace LT {
    /**
     * Alias for {@link addLocalText}.
     * @deprecated Use {@link addLocalText} directly.
     */
    const add: typeof addLocalText;
    /**
     * Alias for {@link localText}.
     * @deprecated Use {@link localText} directly.
     */
    const getDefault: typeof localText;
}
/**
 * Options used to construct a {@link Lookup}.
 * @typeParam TItem - Type of the lookup items.
 */
export interface LookupOptions<TItem> {
    /** Name of the field that holds the unique identifier for an item. Used as the key in {@link Lookup.itemById}. */
    idField?: string;
    /** Name of the field that holds the parent identifier (for hierarchical lookups). */
    parentIdField?: string;
    /** Name of the field that holds the human-readable display text for an item. */
    textField?: string;
    /** Name of the field that holds the icon for an item. */
    iconField?: string;
    /** Name of the field that holds the local text key of an item, e.g. of a table that keeps its texts as keys. */
    textKeyField?: string;
    /** Name of the field that holds the CSS class of an item, e.g. "text-danger". */
    cssClassField?: string;
}
/**
 * Client-side lookup data structure that holds a flat list of items and a fast key-based index.
 * Implementations are typically returned from server-side `LookupScript` endpoints and consumed by editors such as `LookupEditor`.
 * @typeParam TItem - Type of the lookup items.
 */
export interface Lookup<TItem> {
    /** Flat array of all lookup items. */
    items: TItem[];
    /** Dictionary mapping stringified {@link LookupOptions.idField} values to their corresponding items. */
    itemById: {
        [key: string]: TItem;
    };
    /** Name of the ID field (copied from {@link LookupOptions.idField}). */
    idField: string;
    /** Name of the parent-ID field for hierarchical lookups (copied from {@link LookupOptions.parentIdField}). */
    parentIdField: string;
    /** Name of the display-text field (copied from {@link LookupOptions.textField}). */
    textField: string;
    /** Name of the icon field (copied from {@link LookupOptions.iconField}). */
    iconField: string;
    /** Name of the text key field (copied from {@link LookupOptions.textKeyField}). */
    textKeyField: string;
    /** Name of the CSS class field (copied from {@link LookupOptions.cssClassField}). */
    cssClassField: string;
}
/**
 * Concrete implementation of the {@link Lookup} interface for client-side use.
 * Maintains `items` and a `itemById` index synchronized via {@link Lookup.update}.
 * @typeParam TItem - Type of the lookup items.
 * @example
 * ```ts
 * const lookup = new Lookup<{ id: number; name: string }>({ idField: "id", textField: "name" }, items);
 * lookup.itemById["5"] // item with id 5
 * ```
 */
export declare class Lookup<TItem> {
    /** Flat array of all lookup items. */
    items: TItem[];
    /** Dictionary mapping stringified ID values to items, rebuilt on every {@link update}. */
    itemById: {
        [key: string]: TItem;
    };
    /** Name of the ID field (from constructor options). */
    idField: string;
    /** Name of the parent-ID field for hierarchical lookups (from constructor options). */
    parentIdField: string;
    /** Name of the display-text field (from constructor options). */
    textField: string;
    /** Name of the field that holds the icon for an item (from constructor options). */
    iconField: string;
    /** Name of the field that holds the local text key of an item (from constructor options). */
    textKeyField: string;
    /** Name of the field that holds the CSS class of an item (from constructor options). */
    cssClassField: string;
    /**
     * Creates a new lookup instance.
     * @param options - Field mapping for id/parent/text. Pass `null`/`undefined` for an empty configuration (fields remain `undefined`).
     * @param items - Optional initial item array. If provided, {@link update} is called immediately to populate `items` and `itemById`.
     */
    constructor(options: LookupOptions<TItem>, items?: TItem[]);
    /**
     * Replaces the lookup contents and rebuilds the `itemById` index.
     * @param value - New item array. `null`/`undefined` clears the lookup. Primitive values (e.g. `string` numbers from a distinct query) are auto-wrapped as `{ [idField]: value, [textField]: value }`.
     * @remarks Re-initializes both {@link Lookup.items} and {@link Lookup.itemById}. The method is declared optional (`update?`) on the interface for compatibility with plain-object lookups, but is always present on this class.
     */
    update?(value: TItem[]): void;
}
/**
 * Options that control the toast container element.
 * Shared by individual toast calls and the global {@link Toastr} defaults.
 */
export type ToastContainerOptions = {
    /** DOM id for the container that holds toasts. Defaults to `"toast-container"`. */
    containerId?: string;
    /** CSS class applied to the container for positioning (e.g. `"toast-top-right"`). */
    positionClass?: string;
    /** CSS selector for the parent element the container is appended to. Defaults to `"body"`. */
    target?: string;
};
/**
 * Full option set for a toast notification. Extends {@link ToastContainerOptions}
 * with display, timing, styling, and lifecycle callbacks.
 */
export type ToastrOptions = ToastContainerOptions & {
    /** Show a close button, default is false. Pass an HTMLElement for a custom button element. */
    closeButton?: boolean | HTMLElement;
    /** CSS class for the close button. Defaults to `"toast-close-button"`. */
    closeClass?: string;
    /** If `true` (default) the toast stays open while hovered and closes after {@link ToastrOptions.extendedTimeOut} when the mouse leaves. */
    closeOnHover?: boolean;
    /** Timeout in ms after mouse-leave before the toast closes when {@link ToastrOptions.closeOnHover} is enabled. Defaults to `1000`. */
    extendedTimeOut?: number;
    /** @deprecated Escape message html, default is true. Pass an HTML element to message instead. */
    escapeHtml?: boolean;
    /** CSS class for the toast icon (e.g. `"toast-info"`, `"toast-error"`). */
    iconClass?: string;
    /** CSS class for the message element. Defaults to `"toast-message"`. */
    messageClass?: string;
    /** When `true` the newest toast is inserted at the top of the container. */
    newestOnTop?: boolean;
    /** CSS class for toast positioning (also on container). Defaults to `"toast-top-right"`. */
    positionClass?: string;
    /** When `true` suppresses consecutive toasts with identical messages. Defaults to `false`. */
    preventDuplicates?: boolean;
    /** When `true` the toast message element is styled with `white-space: pre-wrap`. */
    preWrap?: boolean;
    /** Enables right-to-left layout for the toast. */
    rtl?: boolean;
    /** CSS selector for the parent element that hosts the container. Defaults to `"body"`. */
    target?: string;
    /** Duration in ms the toast stays visible. Set to `0` for sticky or `-1` to disable auto-hide (extended timeout is then ignored). Defaults to `5000`. */
    timeOut?: number;
    /** CSS class for the toast element itself. Defaults to `"toast"`. */
    toastClass?: string;
    /** When `true` (default) clicking the toast dismisses it. */
    tapToDismiss?: boolean;
    /** CSS class for the title element. Defaults to `"toast-title"`. */
    titleClass?: string;
    /** Callback invoked when the toast element is clicked. */
    onclick?: (event: MouseEvent) => void;
    /** Callback invoked when the close button is clicked. */
    onCloseClick?: (event: Event) => void;
    /** Callback invoked after the toast is hidden and removed. */
    onHidden?: () => void;
    /** Callback invoked after the toast is shown. */
    onShown?: () => void;
};
/**
 * Internal descriptor for a toast notification passed to {@link Toastr.notify}.
 */
export type NotifyMap = {
    /** Toast type key (`"success"` | `"info"` | `"warning"` | `"error"`). */
    type: string;
    /** CSS class for the toast icon corresponding to the type. */
    iconClass: string;
    /** Optional title content for the toast. */
    title?: RenderableContent;
    /** Optional message content for the toast. */
    message?: RenderableContent;
};
/**
 * Toast notification manager. Provides `success` / `info` / `warning` / `error`
 * helpers, container management, and duplicate suppression. A singleton instance
 * is exported as the default export; custom instances can be constructed with
 * overriding {@link ToastrOptions}.
 */
export declare class Toastr {
    private listener;
    private toastId;
    private previousToast;
    /** Effective options for this instance (merged from defaults and constructor overrides). */
    options: ToastrOptions;
    /**
     * Creates a new Toastr instance.
     * @param options - Options merged over the global defaults / parent instance options.
     */
    constructor(options?: ToastrOptions);
    /**
     * Gets the toast container element, optionally creating it.
     * @param options - Container options that override instance defaults when resolving `containerId` / `target` / `positionClass`.
     * @param create - When `true` creates the container if it does not exist.
     * @returns The container element, or `null` if not found and `create` is `false`.
     */
    getContainer(options?: ToastContainerOptions, create?: boolean): HTMLElement;
    /**
     * Shows an error toast.
     * @param message - Message content for the toast.
     * @param title - Optional title content.
     * @param opt - Per-toast options that override instance defaults.
     * @returns The created toast element, or `null` if suppressed as a duplicate.
     */
    error(message?: RenderableContent, title?: RenderableContent, opt?: ToastrOptions): HTMLElement | null;
    /**
     * Shows a warning toast.
     * @param message - Message content for the toast.
     * @param title - Optional title content.
     * @param opt - Per-toast options that override instance defaults.
     * @returns The created toast element, or `null` if suppressed as a duplicate.
     */
    warning(message?: RenderableContent, title?: RenderableContent, opt?: ToastrOptions): HTMLElement | null;
    /**
     * Shows a success toast.
     * @param message - Message content for the toast.
     * @param title - Optional title content.
     * @param opt - Per-toast options that override instance defaults.
     * @returns The created toast element, or `null` if suppressed as a duplicate.
     */
    success(message?: RenderableContent, title?: RenderableContent, opt?: ToastrOptions): HTMLElement | null;
    /**
     * Shows an info toast.
     * @param message - Message content for the toast.
     * @param title - Optional title content.
     * @param opt - Per-toast options that override instance defaults.
     * @returns The created toast element, or `null` if suppressed as a duplicate.
     */
    info(message?: RenderableContent, title?: RenderableContent, opt?: ToastrOptions): HTMLElement | null;
    /**
     * Subscribes to toast lifecycle events.
     * @param callback - Function invoked with toast state on show / hide.
     */
    subscribe(callback: (response: Toastr) => void): void;
    /**
     * Publishes a toast lifecycle event to the subscriber.
     * @param args - Toast state payload.
     */
    publish(args: Toastr): void;
    private removeContainerIfEmpty;
    /**
     * Removes a single toast element from the DOM and cleans up the container if empty.
     * @param toastElement - The toast element to remove.
     * @param options - Optional container options used to locate the container for cleanup.
     */
    removeToast(toastElement: HTMLElement, options?: ToastContainerOptions): void;
    /**
     * Clears all toasts from the container.
     * @param options - Optional container options to resolve which container to clear.
     */
    clear(options?: ToastContainerOptions): void;
    private notify;
}
/**
 * Default options applied to every toast notification.
 * Individual calls may override these via their `options` argument.
 * @remarks Mutate this object to change application-wide notification defaults (e.g. timeout or position).
 * @example
 * ```ts
 * defaultNotifyOptions.timeOut = 3000;
 * defaultNotifyOptions.positionClass = "toast-top-right";
 * ```
 */
export declare let defaultNotifyOptions: ToastrOptions;
/**
 * Positions the toast container relative to the topmost visible dialog, if any.
 * When a `.ui-dialog` / `.modal.in` / `.modal.show` element is found, the container is absolutely positioned just below it; otherwise any previous absolute positioning is cleared.
 * @param options - Toastr options used to locate the container (forwarded to `toastr.getContainer`).
 * @param create - Whether to create the container if it does not yet exist. Defaults to `true`.
 * @remarks No-ops if the container has no `position-toast` class, or if `document`/`document.body` is unavailable (e.g. SSR).
 */
export declare function positionToastContainer(options?: ToastrOptions, create?: boolean): void;
/**
 * Shows an error toast notification.
 * @param message - Main content of the toast. Accepts a plain string or {@link RenderableContent} (DOM nodes/fragments are handled by the underlying toastr renderer).
 * @param title - Optional title/header displayed above the message.
 * @param options - Per-call toastr overrides merged over {@link defaultNotifyOptions}. Use to customize timeout, position, or `escapeHtml` for this toast only.
 * @example
 * ```ts
 * notifyError("Failed to save record.", "Error");
 * ```
 */
export declare function notifyError(message: RenderableContent, title?: RenderableContent, options?: ToastrOptions): void;
/**
 * Shows an informational toast notification.
 * @param message - Main content of the toast.
 * @param title - Optional title displayed above the message.
 * @param options - Per-call toastr overrides merged over {@link defaultNotifyOptions}.
 * @example
 * ```ts
 * notifyInfo("Your changes were saved.");
 * ```
 */
export declare function notifyInfo(message: RenderableContent, title?: RenderableContent, options?: ToastrOptions): void;
/**
 * Shows a success toast notification.
 * @param message - Main content of the toast.
 * @param title - Optional title displayed above the message.
 * @param options - Per-call toastr overrides merged over {@link defaultNotifyOptions}.
 * @example
 * ```ts
 * notifySuccess("Record created successfully.", "Done");
 * ```
 */
export declare function notifySuccess(message: RenderableContent, title?: RenderableContent, options?: ToastrOptions): void;
/**
 * Shows a warning toast notification.
 * @param message - Main content of the toast.
 * @param title - Optional title displayed above the message.
 * @param options - Per-call toastr overrides merged over {@link defaultNotifyOptions}.
 * @example
 * ```ts
 * notifyWarning("Some fields are missing.", "Warning");
 * ```
 */
export declare function notifyWarning(message: RenderableContent, title?: RenderableContent, options?: ToastrOptions): void;
/**
 * Aggregation type used for grid / grouping summaries.
 * Controls how a column's values are aggregated in group headers or footers.
 */
export declare enum SummaryType {
    /** Summaries are disabled for the column. */
    Disabled = -1,
    /** No summary. */
    None = 0,
    /** Sum of values. */
    Sum = 1,
    /** Average of values. */
    Avg = 2,
    /** Minimum value. */
    Min = 3,
    /** Maximum value. */
    Max = 4
}
/**
 * Callback that augments an editor with additional UI alongside the editor element.
 * Used via {@link PropertyItem.editorAddons} to inject buttons or custom fragments.
 * @param props - Context supplied to the addon.
 * @param props.propertyItem - Metadata for the field the editor belongs to, if available.
 * @param props.editorElement - Root DOM element of the editor.
 * @param props.documentFragment - Optional document fragment the addon can attach to when the editor is rendered inside a fragment.
 * @returns Void; the addon is expected to manipulate the DOM directly.
 */
export type EditorAddon = (props: {
    propertyItem?: PropertyItem;
    editorElement: HTMLElement;
    documentFragment?: DocumentFragment;
}) => void;
/**
 * A condition on the value of another field of a form, which a field is shown, made read only or required by,
 * see {@link PropertyItem.visibleWhen}, {@link PropertyItem.readOnlyWhen} and {@link PropertyItem.requiredWhen}.
 */
export interface PropertyCondition {
    /** The name of the field whose value is checked. */
    field: string;
    /**
     * The values that meet the condition, any of which the field can have, compared as text, e.g. `2` and `"2"`, and
     * a list value matches when any of its items does. Without values, the condition is met when the field has a value,
     * i.e. one that is not null, an empty string, an empty list or false.
     */
    values?: any[];
    /** Whether the condition is the opposite, e.g. met when the field has none of the values, or has no value. */
    isNot?: boolean;
}
/**
 * A validation rule of a field as the server sends it, from a validation attribute of its property, e.g. ValidateRange,
 * which is checked by the rule of the same name registered with {@link registerValidationRule}.
 */
export interface ClientValidationRule {
    /** The name of the rule, e.g. `range`. */
    rule: string;
    /** The parameters of the rule, e.g. `[1, 10]` for a range. */
    params?: any;
    /** The local text key of the message, used when it has a text. */
    textKey?: string;
    /** The message as it is, used when there is no text of the key. The default message of the rule is used without both. */
    message?: string;
}
/**
 * A group of columns that the column of a {@link PropertyItem} is in, see {@link PropertyItem.columnGroups}.
 */
export interface ColumnGroupInfo {
    /** The id of the group, which is its path, e.g. `"2026/Q1"`. Adjacent columns whose groups have the same id share the header. */
    id?: string;
    /** The title of the group, or its local text key. */
    title?: string;
    /** The tooltip of the header of the group, or its local text key. */
    hint?: string;
    /** CSS class for the header of the group. */
    headerCssClass?: string;
}
/**
 * A record view of a {@link PropertyItem}, see {@link PropertyItem.recordViews}.
 */
export interface RecordViewInfo {
    /** The key of the view type, e.g. `"MyProject.Northwind.CustomerHoverCard"`. */
    type: string;
    /** Where the view is shown, e.g. `"trigger"` for a popup that the value opens; `"trigger"` when not set. */
    placement?: string;
    /** The options of the view, including the `idField` that has the id of its record. */
    params?: {
        [key: string]: any;
    };
}
/**
 * Describes a single field / column / form property as returned by server-side metadata.
 * Drives form generation, grid columns, editors, formatters and filtering. Each
 * property corresponds to a row field or an unbound UI field.
 */
export interface PropertyItem {
    /** Field / property key (usually the row field name). */
    name: string;
    /** Display title / column header / form label. Falls back to `name` when omitted. */
    title?: string;
    /** Tooltip / hint shown on hover or beside the label. */
    hint?: string;
    /** Placeholder text for the editor input. */
    placeholder?: string;
    /** Editor type key (e.g. `"String"`, `"Date"`) or a constructor / lazy import for a custom editor. */
    editorType?: string | {
        new (props?: any): any;
    } | PromiseLike<{
        new (props?: any): any;
    }>;
    /** Options passed to the editor constructor. */
    editorParams?: any;
    /** Addons rendered alongside the editor (e.g. buttons). Each entry specifies a type key or {@link EditorAddon} callback and optional params. */
    editorAddons?: {
        type: string | EditorAddon;
        params?: any;
    }[];
    /** Extra CSS class(es) applied to the editor element. */
    editorCssClass?: string;
    /** Category group shown as a collapsible section in forms. */
    category?: string;
    /** Whether the {@link category} section can be collapsed. */
    collapsible?: boolean;
    /** Whether the category starts collapsed. Only meaningful when {@link collapsible} is true. */
    collapsed?: boolean;
    /** Tab name the field belongs to when the form uses tabs. */
    tab?: string;
    /** CSS class applied to the grid cell / column. */
    cssClass?: string;
    /** CSS class applied to the column header. */
    headerCssClass?: string;
    /** The groups of columns that the column is in, from the outermost one, from the `ColumnGroupAttribute` of the property. */
    columnGroups?: ColumnGroupInfo[];
    /** CSS class applied to the form field container (`<div class="field">`). */
    formCssClass?: string;
    /** Maximum string length for validation. */
    maxLength?: number;
    /** Whether a value is required. */
    required?: boolean;
    /** Whether the field can be set on insert. When false the field is read-only during creation. */
    insertable?: boolean;
    /** Permission key required to set the field on insert. */
    insertPermission?: string;
    /** Hides the field in insert (create) mode. */
    hideOnInsert?: boolean;
    /** Whether the field can be updated after creation. */
    updatable?: boolean;
    /** Permission key required to update the field. */
    updatePermission?: string;
    /** Hides the field in update (edit) mode. */
    hideOnUpdate?: boolean;
    /** Whether the field is read-only in the UI (still submitted unless {@link skipOnSave} is set). */
    readOnly?: boolean;
    /** Permission key required to read / view the field. Clients may hide the field when the user lacks it. */
    readPermission?: string;
    /** When true the field is not populated on load (e.g. sensitive data). */
    skipOnLoad?: boolean;
    /** When true the field value is not sent back on save. */
    skipOnSave?: boolean;
    /** True for unbound fields that do not map to a row column (e.g. calculated UI-only fields). */
    unbound?: boolean;
    /** @deprecated use {@link skipOnSave} instead — kept for backward compatibility. */
    oneWay?: boolean;
    /** Default value applied to new records / empty editors. */
    defaultValue?: any;
    /** Whether the field supports per-language values (requires Localizations). */
    localizable?: boolean;
    /** Whether the column / field is visible by default. Hidden columns can still be shown via column picker. */
    visible?: boolean;
    /** Conditions on other fields that must all be met for the field to be visible in forms. They only hide, never show a field hidden otherwise. */
    visibleWhen?: PropertyCondition[];
    /** Whether the value of the field is saved as empty while a condition hides it in forms, instead of being kept. */
    clearWhenHidden?: boolean;
    /** Conditions on other fields that make the field read only in forms when they are all met. */
    readOnlyWhen?: PropertyCondition[];
    /** Conditions on other fields that make the field required in forms when they are all met. */
    requiredWhen?: PropertyCondition[];
    /** Validation rules the forms check for the field, from its validation attributes on the server, e.g. a range. */
    validationRules?: ClientValidationRule[];
    /** Whether the user is allowed to hide the column via the column picker. */
    allowHide?: boolean;
    /** Whether the column can receive focus / be navigated via keyboard. */
    focusable?: boolean;
    /** Formatter type key or constructor / lazy import used to render the cell value. */
    formatterType?: string | {
        new (props?: any): {
            format(ctx: any): string;
        };
    } | PromiseLike<{
        new (props?: any): {
            format(ctx: any): string;
        };
    }>;
    /** Options passed to the formatter. */
    formatterParams?: any;
    /** Display format string (e.g. date / number format) consumed by the formatter. */
    displayFormat?: string;
    /** Horizontal alignment for the column (`"left" | "center" | "right"` or similar). */
    alignment?: string;
    /** Pin / freeze the column to the start (left) or end (right) of the grid, or `true` for start. */
    pin?: "start" | "end" | boolean;
    /** Preferred column width in pixels. */
    width?: number;
    /** True when {@link width} was explicitly set (vs. auto-calculated). */
    widthSet?: boolean;
    /** Minimum column width in pixels. */
    minWidth?: number;
    /** Maximum column width in pixels. */
    maxWidth?: number;
    /**
     * How the column takes part when the columns are fit to the width of the grid, see `Column.fit`. By its data type
     * when it is empty.
     */
    fit?: "flexible" | "rigid" | "manual";
    /** Ratio of its width that the column shrinks to at most while it is fit, instead of the limit of the grid. */
    minFitRatio?: number;
    /** Ratio of its width that the column grows to at most while it is fit, instead of the limit of the grid. */
    maxFitRatio?: number;
    /** Width of the form label for this field (e.g. `"150px"`). */
    labelWidth?: string;
    /** Whether the column is user-resizable. */
    resizable?: boolean;
    /** Whether to show a selection checkbox column behavior for this column. */
    showSelection?: boolean;
    /** Whether the column can be sorted. */
    sortable?: boolean;
    /** Default sort order index (lower values are sorted first). Negative or undefined means no default sort. */
    sortOrder?: number;
    /** Whether the column participates in tab-stop navigation. */
    tabbable?: boolean;
    /** Order index for grouping; controls group-by precedence when multiple columns are grouped. */
    groupOrder?: number;
    /** Aggregation used for group / footer summaries. See {@link SummaryType}. */
    summaryType?: SummaryType;
    /** When true the cell value is rendered as a link that opens the record's edit dialog. */
    editLink?: boolean;
    /** Row type key used for the edit link dialog (defaults to the current row type). */
    editLinkItemType?: string;
    /** Field name that provides the ID for the edit link (defaults to the identity field). */
    editLinkIdField?: string;
    /** Extra CSS class for the edit link anchor. */
    editLinkCssClass?: string;
    /**
     * Whether the edit link is a quiet one, which looks like the text of its cell until the row is hovered or
     * the link has the focus (`true`), a full link (`false`), or as the grid decides (not set), see
     * `DataGrid.getEditLinks`.
     */
    editLinkQuiet?: boolean;
    /**
     * The record views of the property, client side components that show something about the record of the property,
     * e.g. a hover card of the customer of an order on its customer name, from the `RecordViewTypeAttribute`s of the
     * property. The host of the property, e.g. a grid, shows the ones whose placement it supports.
     */
    recordViews?: RecordViewInfo[];
    /** Filter editor type key that determines the filtering UI for this field (e.g. `"String"`, `"Date"`). */
    filteringType?: string;
    /** Options passed to the filtering editor. */
    filteringParams?: any;
    /** Field that provides the ID value for filtering (useful for lookup display fields). */
    filteringIdField?: string;
    /** When true the column cannot be used as a filter criterion. */
    notFilterable?: boolean;
    /** When true the field appears only in filter dialogs / panels and not in the grid itself. */
    filterOnly?: boolean;
    /** Whether the field appears in the quick-filter bar above the grid. */
    quickFilter?: boolean;
    /** Options for the quick-filter editor. */
    quickFilterParams?: any;
    /** When true a separator is rendered before this quick filter in the bar. */
    quickFilterSeparator?: boolean;
    /** Extra CSS class for the quick-filter item. */
    quickFilterCssClass?: string;
    /** When true the quick filter stays visible while the bar is collapsed, e.g. on a phone. */
    quickFilterPinned?: boolean;
}
/**
 * Alias for {@link PropertyItem}.
 * Prefer {@link UIFieldItem} for new code; `PropertyItem` is kept for compatibility and may be phased out.
 */
export type UIFieldItem = PropertyItem;
/**
 * Metadata bundle for a form or columns set.
 * @property items - Primary fields / columns in display order.
 * @property additionalItems - Extra fields not shown by default but available via column picker or customization (e.g. audit fields).
 */
export interface PropertyItemsData {
    /** Primary fields / columns in display order. */
    items: PropertyItem[];
    /** Extra fields available on demand (e.g. via column picker); not rendered initially. */
    additionalItems: PropertyItem[];
    /** Optional revision number for the property items (0 or undefined means no revision). */
    revision?: number;
    /**
     * The record views of the columns class as a whole, e.g. a card view that is an alternate view of the rows of the
     * grid, from the `RecordViewTypeAttribute`s on the class. The ones of a property are on its item, see
     * {@link PropertyItem.recordViews}.
     */
    recordViews?: RecordViewInfo[];
    /**
     * Where the labels of the fields of the form are, from the `LabelPlacementAttribute` on the form class: "side",
     * beside the editors, or "top", over them. Without it, `PropertyGrid.defaultOptions.labelPlacement` applies.
     */
    labelPlacement?: "side" | "top";
}
/**
 * Alias for {@link PropertyItemsData}.
 * Prefer {@link UIFieldSet} for new code; `PropertyItemsData` is kept for compatibility.
 */
export type UIFieldSet = PropertyItemsData;
/** A simple publisher-subscriber implementation. */
export declare class PubSub<TEvent = {}> {
    #private;
    subscribe(fn: (e: TEvent) => void): void;
    unsubscribe(fn: (e: TEvent) => void): void;
    notify(e: TEvent, opt?: {
        isCancelled: (e: TEvent) => boolean;
    }): void;
    clear(): void;
}
/**
 * Gets the known hash value for a given dynamic script name. They are usually
 * registered server-side via dynamic script manager and their latest known
 * hashes are passed to the client-side via a script element named RegisteredScripts.
 * @param name The dynamic script name
 * @param reload True to force resetting the script hash client side, e.g. for loading
 * lookups etc.
 * @returns The hash or null if no such known registration
 */
export declare function getScriptDataHash(name: string, reload?: boolean): string;
/**
 * Gets the names of the dynamic scripts known to be registered server-side, e.g. Lookup.Northwind.Customer, which are the keys
 * of the RegisteredScripts script element, along with the ones registered by {@link setRegisteredScripts}.
 * @param prefix Only the names starting with it are returned, e.g. "Lookup." for the lookups.
 * @returns The names, in the order they were registered.
 */
export declare function getRegisteredScriptNames(prefix?: string): string[];
/**
 * Global hooks for script-data loading.
 * Allows tests or custom bootstrapping to intercept `fetchScriptData` / `ensureScriptDataSync`.
 * When the hook returns `undefined` the default `fetch` / XHR implementation is used.
 */
export declare const scriptDataHooks: {
    /**
     * Override for script-data fetching.
     * Return a value / promise to short-circuit the default loader, or `undefined` to fall back.
     * @param name - Dynamic script name (e.g. `"Lookup.MyLookup"`, `"Form.MyForm"`).
     * @param sync - When true the caller expects a synchronous result (legacy compat path). The hook must return data directly, not a promise.
     * @param dynJS - When true the script was requested as a legacy `DynJS.axd` JavaScript payload rather than JSON. Only relevant when `sync` is true.
     * @returns The script data directly (sync) or a promise of it, or `undefined` to use the default fetch.
     */
    fetchScriptData: <TData>(name: string, sync?: boolean, dynJS?: boolean) => TData | Promise<TData>;
};
/**
 * Fetches a dynamic script payload by name via the `~/DynamicData/` endpoint.
 * Results are de-duplicated per `name + hash` while a request is in flight and the request
 * participates in global AJAX / block-UI tracking. Lookup payloads are wrapped as {@link Lookup} instances.
 * @typeParam TData - Expected shape of the returned payload.
 * @param name - Dynamic script name (e.g. `"Lookup.Administration.User"`, `"Form.MyForm"`, `"RemoteData.MyData"`).
 * @returns A promise that resolves with the parsed payload, or rejects if fetch is unavailable or the HTTP request fails.
 */
export declare function fetchScriptData<TData>(name: string): Promise<TData>;
/**
 * Returns cached script data if available, otherwise fetches it via `~/DynamicData/` and caches the result.
 * @typeParam TData - Expected payload type.
 * @param name - Dynamic script name.
 * @param reload - When true, busts the hash cache, clears the in-memory entry and forces a fresh fetch.
 * @returns A promise resolving to the script data.
 */
export declare function getScriptData<TData = any>(name: string, reload?: boolean): Promise<TData>;
/**
 * Synchronous (blocking) version of {@link getScriptData} for legacy compatibility.
 * Avoid in new code — it performs a synchronous XHR and blocks the UI thread.
 * @typeParam TData - Expected payload type.
 * @param name - Dynamic script name.
 * @param dynJS - When true loads via `~/DynJS.axd/*.js` and evaluates the returned script instead of JSON. Legacy path only.
 * @returns The script data (wrapped as {@link Lookup} for `Lookup.*` keys).
 * @throws If the hook returns a promise in sync mode or the HTTP request fails.
 */
export declare function ensureScriptDataSync<TData = any>(name: string, dynJS?: boolean): TData;
/**
 * Loads a `ColumnsScript` bundle for the given key.
 * @param key - Columns key (usually the row type name, e.g. `"Administration.User"`).
 * @returns A promise resolving to a {@link PropertyItemsData} containing `items` and `additionalItems` for grid columns.
 */
export declare function getColumnsScript(key: string): Promise<PropertyItemsData>;
/**
 * Loads a `FormScript` bundle for the given key.
 * @param key - Form key (usually the row/form type name, e.g. `"Administration.User"`).
 * @returns A promise resolving to a {@link PropertyItemsData} describing the form fields.
 */
export declare function getFormScript(key: string): Promise<PropertyItemsData>;
/**
 * Loads a lookup by key.
 * @typeParam TItem - Row type of the lookup items.
 * @param key - Lookup key as registered server-side via `[LookupScript]` (e.g. `"Administration.User"`).
 * @returns A promise resolving to the {@link Lookup} instance.
 */
export declare function getLookupAsync<TItem>(key: string): Promise<Lookup<TItem>>;
/**
 * Loads a `RemoteData` script by key.
 * @typeParam TData - Expected payload type.
 * @param key - Remote data key as registered server-side via `[RemoteDataScript]`.
 * @returns A promise resolving to the remote data payload.
 */
export declare function getRemoteDataAsync<TData = any>(key: string): Promise<TData>;
/**
 * Synchronous version of {@link getRemoteDataAsync} for legacy compatibility. Blocks the UI thread.
 * @typeParam TData - Expected payload type.
 * @param key - Remote data key.
 * @returns The remote data payload.
 */
export declare function getRemoteData<TData = any>(key: string): TData;
/**
 * Shows a suitable error message for errors occurred during loading of a dynamic script data.
 * @param name - Name of the dynamic script.
 * @param status - HTTP status returned if available.
 * @param statusText - HTTP status text returned if available.
 * @param shouldThrow - When `true` (default) throws the error message after notifying; when `false` only notifies and returns.
 * @returns The error message string.
 */
export declare function handleScriptDataError(name: string, status?: number, statusText?: string, shouldThrow?: boolean): string;
/**
 * Returns cached script data without triggering a fetch.
 * @param name - Dynamic script name.
 * @returns The cached value or `undefined` if not loaded yet.
 */
export declare function peekScriptData(name: string): any;
/**
 * Forces a reload of a lookup from the server, bypassing the client-side cache.
 * Note this only clears the browser cache entry; it does not invalidate server-side caches.
 * @typeParam TItem - Row type of the lookup items.
 * @param key - Lookup key to reload.
 * @returns A promise resolving to the freshly loaded {@link Lookup}.
 */
export declare function reloadLookupAsync<TItem = any>(key: string): Promise<Lookup<TItem>>;
/**
 * Seeds or updates the known script hashes (normally populated from the `RegisteredScripts` script tag).
 * Useful in tests or when bootstrapping hashes manually.
 * @param scripts - Map of script name to hash string. Falsy hash values are replaced with the current timestamp.
 */
export declare function setRegisteredScripts(scripts: Record<string, string>): void;
/**
 * Stores a script data value in the in-memory cache and dispatches a `scriptdatachange.<name>` DOM event.
 * @param name - Dynamic script name.
 * @param value - Value to cache (use `undefined` to clear).
 */
export declare function setScriptData(name: string, value: any): void;
/**
 * Tries to fix the error of a service call, e.g. by asking the user to confirm the password for an action that needs it,
 * see {@link addServiceErrorRecovery}.
 * @param error - The error of the service.
 * @param options - The options of the call.
 * @returns Undefined for an error it does not handle, else a promise that resolves to true when the call should be made
 * again, or false when the user gave up, e.g. closed a dialog, in which case the error is not shown.
 */
export type ServiceErrorRecovery = (error: ServiceError, options: ServiceOptions<any>) => PromiseLike<boolean> | undefined;
/**
 * Adds a function that tries to fix the errors of the service calls that are made with `fetch` (the default), e.g. one
 * that asks the user to confirm the password when a service says that the action needs it, so the call is made again
 * after it, once. The first function that handles an error decides.
 * @param recovery - The function, see {@link ServiceErrorRecovery}.
 * @returns A function that removes it.
 */
export declare function addServiceErrorRecovery(recovery: ServiceErrorRecovery): () => void;
/**
 * Resolves a `~/`-prefixed application-relative URL against {@link Config.applicationPath}.
 * Non-tilde URLs are returned unchanged.
 * @param url - URL to resolve; may be `null`/`undefined` or already absolute.
 * @returns The resolved absolute / root-relative URL.
 */
export declare function resolveUrl(url: string): string;
/**
 * Overrides for the location and the history that {@link getWindowLocation} and {@link getWindowHistory} return,
 * e.g. for tests, which replace them so that navigation is recorded instead of done, and the history goes back at
 * once. Unlike a spy on those functions, a hook also reaches the calls inside corelib itself, e.g. of the router.
 * A hook that returns `undefined` falls back to the window's own object.
 */
export declare const windowHooks: {
    /** Returns the location to use instead of the window's, or `undefined`. */
    location: (opt?: {
        top?: boolean;
    }) => Location;
    /** Returns the history to use instead of the window's, or `undefined`. */
    history: (opt?: {
        top?: boolean;
    }) => History;
};
/**
 * Returns the window location object.
 * Applications should read or assign the location through this function instead of
 * referencing `window.location` directly, so tests can replace it with a stub, as
 * jsdom does not implement navigation.
 * @param opt - pass `{ top: true }` to get the top window's location, e.g. to
 * break out of an iframe.
 * @returns The requested {@link Location}.
 */
export declare function getWindowLocation(opt?: {
    top?: boolean;
}): Location;
/**
 * Returns the window history object.
 * Applications should use the history through this function instead of referencing
 * `window.history` directly, so tests can replace it, e.g. to make `back()` take
 * effect at once, as jsdom runs it asynchronously.
 * @param opt - pass `{ top: true }` to get the top window's history.
 * @returns The requested {@link History}.
 */
export declare function getWindowHistory(opt?: {
    top?: boolean;
}): History;
/**
 * Opens an address in a new window or tab.
 *
 * Applications should open addresses through this function instead of calling
 * `window.open` directly, so tests can replace it: jsdom does not implement it,
 * and it cannot always be spied on.
 * @param url - The address.
 * @param target - Where to open it, `_blank` for a new tab.
 * @param features - The features of the new window, e.g. `noopener`.
 * @returns The new window, or null when the browser blocked it.
 */
export declare function windowOpen(url?: string | URL, target?: string, features?: string): Window;
/**
 * Resolves a Serenity service endpoint to a full URL.
 * Bare service keys like `"Administration/User/List"` are prefixed with `~/Services/`;
 * already rooted (`~/`, `/`) or absolute (`://`) URLs are resolved via {@link resolveUrl} unchanged.
 * @param url - Service key or URL.
 * @returns The resolved service URL.
 */
export declare function resolveServiceUrl(url: string): string;
/**
 * Reads a cookie value by name.
 * Prefers jQuery's `$.cookie` when available, otherwise parses `document.cookie`.
 * @param name - Cookie name to look up.
 * @returns The cookie value, or `undefined` / empty string when not found.
 */
export declare function getCookie(name: string): any;
/**
 * Checks whether a URL is same-origin with the current page.
 * Used to decide whether to attach the `X-CSRF-TOKEN` header.
 * @param url - URL to test (absolute or relative; relative URLs are resolved against `window.location.origin`).
 * @returns `true` if the URL shares hostname, port and protocol with `window.location`.
 */
export declare function isSameOrigin(url: string): boolean;
/**
 * Normalizes and enriches a {@link ServiceOptions} object with defaults and derived values.
 * Applies default `method` (`POST`), `allowRedirect`/`async`/`blockUI` flags, resolves `service`/`url`,
 * and injects `Accept`, `Content-Type` and same-origin `X-CSRF-TOKEN` headers.
 * @typeParam TResponse - Expected service response type.
 * @param options - Raw service options supplied by the caller.
 * @returns The normalized options object with `url` resolved and `headers` populated.
 */
export declare function getServiceOptions<TResponse extends ServiceResponse>(options: ServiceOptions<TResponse>): ServiceOptions<TResponse>;
/**
 * Signals that an AJAX / service request has started.
 * Increments the internal active-request counter and triggers `ajaxStart` on jQuery (if present) or dispatches an `ajaxStart` DOM event. Used internally by `serviceFetch` / `serviceCall` and script-data loaders.
 */
export declare function requestStarting(): void;
/**
 * Signals that an AJAX / service request has finished.
 * Decrements the active-request counter and triggers `ajaxStop` when the count reaches zero.
 */
export declare function requestFinished(): void;
/**
 * Returns the number of currently active service / AJAX requests.
 * @returns Active request count (0 when idle).
 */
export declare function getActiveRequests(): number;
/**
 * Executes a Serenity service call.
 * Prefers `fetch` (async) when `options.async` is `true` (default); falls back to synchronous `XMLHttpRequest` when `async` is `false` (blocks the UI — avoid in new code).
 * Handles CSRF headers, `blockUI`, redirect handling, and delegates error display to the global error handler unless suppressed via `errorMode` or `onError`.
 * @typeParam TResponse - Service response type (extends {@link ServiceResponse}).
 * @param options - Service options including `service`/`url`, `request` payload and callbacks.
 * @returns A `PromiseLike` that resolves with the parsed response on success or rejects with an enriched `Error` (with `kind` and `origin === "serviceCall"`) on failure.
 */
export declare function serviceCall<TResponse extends ServiceResponse>(options: ServiceOptions<TResponse>): PromiseLike<TResponse>;
/**
 * Convenience wrapper around {@link serviceCall} that takes a service key as the first argument.
 * @typeParam TResponse - Service response type.
 * @param service - Service endpoint key (e.g. `"Administration/User/List"`) or full URL.
 * @param request - Request DTO serialized as the POST body.
 * @param onSuccess - Optional success callback invoked with the response before the promise resolves.
 * @param options - Additional {@link ServiceOptions} merged with the above (e.g. `errorMode`, `blockUI`, `signal`).
 * @returns A `PromiseLike` resolving to the service response.
 */
export declare function serviceRequest<TResponse extends ServiceResponse>(service: string, request?: any, onSuccess?: (response: TResponse) => void, options?: ServiceOptions<TResponse>): PromiseLike<TResponse>;
export type StringLiteral<T> = T extends string ? string extends T ? never : T : never;
/**
 * Type information for a registered type.
 */
export type TypeInfo<TypeName> = {
    /** Type kind, can be "class", "enum", "interface" */
    typeKind: "class" | "enum" | "interface";
    /** Registered type name */
    typeName: StringLiteral<TypeName> | (string & {});
    /** Implemented interfaces */
    interfaces?: any[];
    /** Custom attributes */
    customAttributes?: CustomAttribute[];
    /** Enum flags */
    enumFlags?: boolean;
    /** Whether the enum has string members (a StringEnum), which is determined when it is registered */
    enumKind?: "numeric" | "string";
    /** Icon classes mapping enum values (numeric or string) to icon class names */
    enumIcons?: Record<string | number, string>;
    /**
     * Local text keys of the enum members that do not use the one their enum implies, e.g.
     * `{ '2': 'My.Read.Key' }`, of which an empty string means the member has no key, and its text is shown as it is.
     */
    enumTextKeys?: Record<string | number, string>;
    /** Texts of the enum members that are shown as they are, i.e. the ones that have no local text key */
    enumTexts?: Record<string | number, string>;
    /** Registered flag */
    registered?: boolean;
};
export declare function getGlobalTypeRegistry(): {
    [key: string]: any;
};
export declare function ensureTypeInfo(type: any): TypeInfo<string>;
export declare function peekTypeInfo(type: any): TypeInfo<string>;
export declare function getTypeNameProp(type: any): string;
export declare function setTypeNameProp(type: any, value: string): void;
export declare const isAddRowSymbol: unique symbol;
/**
 * @deprecated Use {@link getGlobalTypeRegistry} instead. Kept for backward compatibility.
 */
export declare const getTypeRegistry: typeof getGlobalTypeRegistry;
/** Namespace prefix `"Serenity."` used when registering types with a fully-qualified name. */
export declare const nsSerenity: "Serenity.";
/** Root namespace `"Serenity"` without trailing dot. */
export declare const SerenityNS: "Serenity";
declare global {
    interface SymbolConstructor {
        readonly typeInfo: unique symbol;
    }
}
/**
 * Gets the global object (`window` in browsers, `global` in Node / workers).
 * @returns The global object instance.
 */
export declare function getGlobalObject(): any;
/**
 * Omit undefined properties from an object. Does not modify the original object.
 * This is useful when using Object.assign to avoid overwriting existing values with undefined
 * just like jQuery $.extend does.
 * @param x Object to omit undefined properties from
 * @returns New object without undefined properties
 */
export declare function omitUndefined(x: {
    [key: string]: any;
}): any;
/**
 * Type alias for any runtime type representation.
 * In Serenity this is either a constructor function (class) or a plain object (enum).
 */
export type Type = Function | Object;
/**
 * Get a nested property from an object. Can be used to get nested properties from global object for example by separating names with dots.
 * @param from Object to get the property from
 * @param name Name of the property (dot-separated for nested properties)
 * @returns Value of the property or null if not found
 */
export declare function getNested(from: any, name: string): any;
/**
 * Get a type by name from the type registry, global object or a specific target.
 * @param name Name of the type
 * @param target Target object to search in (defaults to global object)
 * @returns The type or null if not found
 */
export declare function getType(name: string, target?: any): Type;
/**
 * Gets the full name of a type including its namespace if any.
 * Prefers the registered `typeInfo.typeName` when available, otherwise falls back to the function's `name` property.
 * @param type - Type to get the full name of.
 * @returns Fully-qualified type name (e.g. `"Serenity.StringEditor"`).
 */
export declare function getTypeFullName(type: Type): string;
/**
 * Get the short name of a type (without namespace).
 * @param type Type to get the name of
 * @returns Short name of the type
 */
export declare function getTypeShortName(type: Type): string;
/**
 * Get the instance type of an object.
 * @param instance Object to get the instance type of
 * @returns The instance type or Object if not found
 */
export declare function getInstanceType(instance: any): any;
/**
 * Check if a type is assignable from another type. A type is
 * assignable from another type if they are the same or if the other type
 * is derived from it. This also works for interfaces if they are registered
 * via registerInterface function or decorators.
 * @param target Target type or interface
 * @param fromType Type to check assignability from
 * @returns true if target is assignable from type
 */
export declare function isAssignableFrom(target: any, fromType: Type): any;
/**
 * Check if an instance is of a specific type.
 * @param instance Object to check
 * @param type Type to check against
 * @returns true if instance is of type
 */
export declare function isInstanceOfType(instance: any, type: Type): any;
/**
 * Get the base type of a class or interface.
 * @param type Type to get the base type of
 * @returns The base type or null if not found
 */
export declare function getBaseType(type: any): any;
/**
 * Register a class with the type system.
 * @param type Class type to register
 * @param name Name to register the class under
 * @param intfAndAttr Optional interfaces and attributes the class implements
 */
export declare function registerClass(type: any, name: string, intfAndAttr?: (InterfaceType | AttributeSpecifier)[]): void;
/**
 * Base class for all Serenity custom attributes (metadata attached to types).
 * Attributes are stored on `typeInfo.customAttributes` and queried via
 * {@link getCustomAttribute} / {@link hasCustomAttribute}.
 */
export declare abstract class CustomAttribute {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    private readonly isCustomAttribute;
}
/**
 * Attribute that overrides the lookup key under which an enum is registered in the global type registry.
 * By default the enum's full name is used as the key; this attribute allows an alternative key.
 */
export declare class EnumKeyAttribute extends CustomAttribute {
    value: string;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a new enum-key attribute.
     * @param value - Alternative registry key for the enum (e.g. `"MyApp.MyEnum"`).
     */
    constructor(value: string);
}
/**
 * Register an enum with the type system.
 * @param enumType Enum type to register
 * @param name Name to register the enum under
 * @param optOrEnumKey Alternative enum key or options for the enum registration, including alternative key and icon classes.
 */
export declare function registerEnum(enumType: any, name: string, optOrEnumKey?: string | {
    /** Enum key */
    enumKey?: string;
    /** Icon classes for enum values, numeric or string */
    enumIcons?: Record<string | number, string>;
    /**
     * Local text keys of the members that do not use the one their enum implies, i.e. `Enums.<enumKey>.<Member>`, e.g.
     * `{ '2': 'My.Read.Key' }`. An empty string means the member has no key, and its text is shown as it is.
     */
    enumTextKeys?: Record<string | number, string>;
    /**
     * Texts of the members that are shown as they are, i.e. the ones that have no local text key, e.g.
     * `{ '2': 'Read' }`. A member with a key does not need one, as its text comes from the local texts.
     */
    enumTexts?: Record<string | number, string>;
    /** Whether the enum is a set of flags, like a [Flags] enum on the server side, whose values are OR-ed together */
    enumFlags?: boolean;
    /**
     * Makes the enum loaded when it is first needed, by its enum key, like a class implementing `LazyLoadInclude`: true, or
     * the name of its group, like `LazyLoadInclude<"Group">`. It is read by the type lister of sergen, which adds the enum to the
     * lazy type loader of the project, and has no effect at runtime. The server typings generator writes it for an enum with
     * `[EnumKey(LazyLoadInclude = true)]`.
     */
    lazyLoadInclude?: boolean | string;
}): void;
/**
 * Register an interface with the type system. There is no runtime representation of interfaces
 * in JavaScript, so Serenity uses classes decorated with some special symbols to emulate
 * interfaces to some degree. This is used by the type system to support isAssignableFrom and
 * isInstanceOfType functions for interfaces.
 * @param type Interface type to register
 * @param name Name to register the interface under
 * @param intf Optional interfaces the interface class implements
 */
export declare function registerInterface(type: any, name: string, intf?: InterfaceType[]): void;
/**
 * Enum utilities
 */
export declare const Enum: {
    /**
     * Checks whether an enum has string members, i.e. whether it is generated from a StringEnum. The kind is
     * recorded when the enum is registered; before that, the members are inspected.
     * @param enumType Enum type
     * @returns True when the members of the enum are strings
     */
    isStringEnum: (enumType: any) => boolean;
    /**
     * Convert an enum value to a string containing enum names.
     * @param enumType Enum type
     * @param value Enum value
     */
    toString: (enumType: any, value: number | string) => string;
    /**
     * Get the icon class for a specific enum value.
     * @param enumType Enum type
     * @param value Enum value, numeric or string
     * @returns Icon class name or undefined if not found
     */
    getIconClass: (enumType: any, value: string | number) => string | undefined;
    /**
     * Returns the local text key that a member of an enum declares, which is not the one that its enum implies, i.e.
     * `Enums.<enumKey>.<Member>`, e.g. one that a text attribute of the member gives. An empty string means the member
     * has no key, and its text is shown as it is, see {@link getText}.
     * @param enumType - Enum object.
     * @param value - The value of the member.
     * @returns The local text key of the member, or `undefined` when it uses the one its enum implies.
     */
    getTextKey: (enumType: any, value: string | number) => string | undefined;
    /**
     * Returns the text that a member of an enum shows as it is, e.g. the one of a member that has no local text key, and
     * which the generator sends with the enum. A member with a key gets its text from the local texts instead.
     * @param enumType - Enum object.
     * @param value - The value of the member.
     * @returns The literal text of the member, or `undefined` when it has a key.
     */
    getText: (enumType: any, value: string | number) => string | undefined;
    /**
     * Returns all values of an enum as an array, in their declaration order. A numeric enum returns its numeric
     * values, a string enum returns the string values of its members.
     * @param enumType - Enum object to enumerate.
     * @returns Array of enum values. It is typed as `any[]` by default, and can be narrowed with a type
     * argument, e.g. `Enum.getValues<WidgetCategory>(WidgetCategory)`.
     */
    getValues: <T = any>(enumType: any) => T[];
};
/**
 * Check if a type is an enum. A type is considered an enum if it is not a function
 * and it's [Symbol.typeInfo].typeKind is "enum".
 * @param type Type to check
 * @returns True if the type is an enum
 */
export declare const isEnum: (type: any) => boolean;
/**
 * Initialize a form type. This is used in the XYZForm.ts files that are generated
 * by the Serenity server typings code generator. It defines getters that call this.w() to
 * initialize form fields on the prototype of a form class.
 * @param typ Form type to initialize
 * @param nameWidgetPairs Array of name-widget pairs
 */
export declare function initFormType(typ: Function, nameWidgetPairs: any[]): void;
/**
 * Get a proxy for form fields. This proxy returns the field name for any property
 * accessed on it. This is used in form initialization to avoid having to declare
 * a variable for the fields type. There is no actual runtime check for field names,
 * so it is only used to provide intellisense and compile-time checks.
 * @returns A readonly record of form field names and same string values
 */
export declare function fieldsProxy<TRow>(): Readonly<Record<keyof TRow, string>>;
/**
 * Check if an object is array-like. An object is considered array-like if it is
 * not null, is of type object, has a numeric length property and does not have
 * a nodeType property (to exclude DOM nodes).
 * @param obj Object to check
 * @returns True if the object is array-like
 */
export declare function isArrayLike(obj: any): obj is ArrayLike<any>;
/**
 * Check if an object is Promise-like, meaning it is either a native Promise
 * or an object with then and catch methods (like jQuery Deferred).
 * @param obj Object to check
 * @returns True if the object is Promise-like
 */
export declare function isPromiseLike(obj: any): obj is PromiseLike<any>;
/**
 * Runs a callback with a value at once when it is not a promise, or once it resolves when it is, so that the code after
 * a call that may or may not wait doesn't wait when it doesn't, which `await` would, as it always yields. E.g. a widget
 * that defers its initialization goes on after its base class's `deferredInit()`, so that `init()` still does the work
 * before the first wait: `return nowOrThen(super.deferredInit(), () => this.initMyPart());`.
 * @param value - The value, or a promise of it.
 * @param then - The callback.
 * @returns What the callback returns, or a promise of it when the value is a promise.
 */
export declare function nowOrThen<T, TResult>(value: T | PromiseLike<T>, then: (value: T) => TResult | PromiseLike<TResult>): TResult | PromiseLike<TResult>;
/**
 * Utility type that prevents TypeScript from inferring `T` from a specific position.
 * Prefers the inferred type from other positions. TypeScript 5.4+ provides a built-in `NoInfer<T>` that can be used instead.
 * @typeParam T - Type to block inference for.
 */
export type SNoInfer<T> = [T][T extends any ? 0 : never];
/**
 * Attribute that marks a class as a Serenity editor.
 * Added automatically by {@link registerEditor} / {@link editorTypeInfo}. Can also be applied manually via `classTypeInfo`.
 */
export declare class EditorAttribute extends CustomAttribute {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
}
/**
 * Marker interface for SleekGrid / DataGrid formatters.
 * Formatters implementing this interface declare a `format(ctx)` method and are registered via {@link registerFormatter} / {@link formatterTypeInfo}.
 */
export declare abstract class ISlickFormatter {
    static [Symbol.typeInfo]: InterfaceTypeInfo<"Serenity.">;
}
/**
 * Register a SleekGrid formatter.
 * @param type Formatter type
 * @param name Formatter name
 * @param intfAndAttr Optional attributes and interface(s) to implement
 */
export declare function registerFormatter(type: any, name: string, intfAndAttr?: (InterfaceType | AttributeSpecifier)[]): void;
/**
 * Register an editor type. Adds EditorAttribute if not already present.
 * @param type Editor type
 * @param name Editor name
 * @param intfAndAttr Optional attributes and interface(s) to implement
 */
export declare function registerEditor(type: any, name: string, intfAndAttr?: (InterfaceType | AttributeSpecifier)[]): void;
/**
 * Attaches a custom attribute instance to a type's metadata.
 * JavaScript has no native attribute support, so Serenity stores attributes on `typeInfo.customAttributes`.
 * @param type - Target type (class / enum object) to attach the attribute to.
 * @param attr - Attribute instance to add.
 */
export declare function addCustomAttribute(type: any, attr: CustomAttribute): void;
/**
 * Get a custom attribute of a type.
 * @param type Type to get the attribute from
 * @param attrType Attribute type to get
 * @param inherit Indicates whether to search in base types
 * @returns The custom attribute or null if not found
 */
export declare function getCustomAttribute<TAttr extends CustomAttribute>(type: any, attrType: {
    new (...args: any[]): TAttr;
}, inherit?: boolean): TAttr;
/**
 * Get whether a type has a specific custom attribute.
 * @param type Type to check
 * @param attrType Attribute type to check
 * @param inherit Indicates whether to search in base types
 * @returns True if the type has the attribute
 */
export declare function hasCustomAttribute<TAttr extends CustomAttribute>(type: any, attrType: {
    new (...args: any[]): TAttr;
}, inherit?: boolean): boolean;
/**
 * Get all custom attributes of a type.
 * @param type Type to get the attributes from
 * @param attrType Attribute type to get. If not specified, all attributes are returned.
 * @param inherit Indicates whether to search in base types
 * @returns An array of custom attributes
 */
export declare function getCustomAttributes<TAttr>(type: any, attrType: {
    new (...args: any[]): TAttr;
}, inherit?: boolean): TAttr[];
/**
 * TypeInfo for a class. Used with `static override [Symbol.typeInfo] = classTypeInfo("...")` to embed the type name in declaration files (decorators are erased in `.d.ts`).
 * This is one of the helper types that are used to make the type name available in declaration files, unlike decorators that does not show in .d.ts files.
 * @typeParam TypeName - String-literal type of the fully-qualified class name.
 */
export type ClassTypeInfo<TypeName> = TypeInfo<TypeName>;
/**
 * TypeInfo for an editor class. Like {@link ClassTypeInfo} but automatically includes {@link EditorAttribute}.
 * This is one of the helper types that are used to make the type name available in declaration files, unlike decorators that does not show in .d.ts files.
 * @typeParam TypeName - String-literal editor type name.
 */
export type EditorTypeInfo<TypeName> = TypeInfo<TypeName>;
/**
 * TypeInfo for a formatter class. Like {@link ClassTypeInfo} but automatically includes {@link ISlickFormatter}.
 * This is one of the helper types that are used to make the type name available in declaration files, unlike decorators that does not show in .d.ts files.
 * @typeParam TypeName - String-literal formatter type name.
 */
export type FormatterTypeInfo<TypeName> = TypeInfo<TypeName>;
/**
 * TypeInfo for an interface. Used with `static [Symbol.typeInfo] = interfaceTypeInfo("...")`.
 * This is one of the helper types that are used to make the type name available in declaration files, unlike decorators that does not show in .d.ts files.
 * @typeParam TypeName - String-literal interface name.
 */
export type InterfaceTypeInfo<TypeName> = TypeInfo<TypeName>;
/**
 * Union of forms accepted where an attribute can be specified: an attribute instance, an attribute class (instantiated with `new`), or a factory function returning an attribute. Factories are marked with `isAttributeFactory === true`.
 */
export type AttributeSpecifier = CustomAttribute | ({
    new (): CustomAttribute;
}) | (() => CustomAttribute);
/** Interface type — a constructor function carrying an {@link InterfaceTypeInfo} via `[Symbol.typeInfo]`. */
export type InterfaceType = Function & {
    [Symbol.typeInfo]: InterfaceTypeInfo<string>;
};
/**
 * Creates {@link ClassTypeInfo} for a class. Use as `static override [Symbol.typeInfo] = classTypeInfo("MyApp.MyClass")`.
 * @typeParam TypeName - String-literal fully-qualified type name.
 * @param typeName - Fully-qualified type name (e.g. `"MyApp.MyClass"`).
 * @param intfAndAttr - Optional interfaces and attributes the class implements / carries.
 * @returns A {@link ClassTypeInfo} object to assign to `[Symbol.typeInfo]`.
 */
export declare function classTypeInfo<TypeName>(typeName: StringLiteral<TypeName>, intfAndAttr?: (InterfaceType | AttributeSpecifier)[]): ClassTypeInfo<TypeName>;
/**
 * Creates {@link EditorTypeInfo} for an editor class. Like {@link classTypeInfo} but automatically adds {@link EditorAttribute}.
 * @typeParam TypeName - String-literal editor type name.
 * @param typeName - Fully-qualified editor name (e.g. `"MyApp.MyEditor"`).
 * @param intfAndAttr - Optional interfaces and extra attributes.
 * @returns An {@link EditorTypeInfo} to assign to `[Symbol.typeInfo]`.
 */
export declare function editorTypeInfo<TypeName>(typeName: StringLiteral<TypeName>, intfAndAttr?: (InterfaceType | AttributeSpecifier)[]): EditorTypeInfo<TypeName>;
/**
 * Creates {@link FormatterTypeInfo} for a formatter class. Automatically includes {@link ISlickFormatter}.
 * @typeParam TypeName - String-literal formatter type name.
 * @param typeName - Fully-qualified formatter name (e.g. `"MyApp.MyFormatter"`).
 * @param intfAndAttr - Optional interfaces and attributes.
 * @returns A {@link FormatterTypeInfo} to assign to `[Symbol.typeInfo]`.
 */
export declare function formatterTypeInfo<TypeName>(typeName: StringLiteral<TypeName>, intfAndAttr?: (InterfaceType | AttributeSpecifier)[]): FormatterTypeInfo<TypeName>;
/**
 * Creates {@link InterfaceTypeInfo} for an interface.
 * @typeParam TypeName - String-literal interface name.
 * @param typeName - Fully-qualified interface name (e.g. `"MyApp.IMyInterface"`).
 * @param intf - Optional base interfaces this interface extends.
 * @returns An {@link InterfaceTypeInfo} to assign to `[Symbol.typeInfo]`.
 */
export declare function interfaceTypeInfo<TypeName>(typeName: StringLiteral<TypeName>, intf?: InterfaceType[]): InterfaceTypeInfo<TypeName>;
/**
 * Registers a type that already has a `static [Symbol.typeInfo]` declaration.
 * Called automatically by the `static { registerType(this); }` block that follows the typeInfo declaration.
 * Validates that the typeInfo exists and has a `typeName`.
 * @param type - Class / interface object carrying `[Symbol.typeInfo]` and a `name` property.
 * @throws If `type` is null, lacks `[Symbol.typeInfo]`, or its `typeName` is empty.
 */
export declare function registerType(type: {
    [Symbol.typeInfo]: TypeInfo<any>;
    name: string;
}): void;
declare const transformIncludeTypeNameSymbol: unique symbol;
/**
 * Marker interface used to include a basic interface type during code generation (sergen clienttypes).
 * Corresponding types are generated server-side as simple classes; this empty interface exists for typing only.
 */
export interface TransformInclude<TypeName = ""> {
    readonly [transformIncludeTypeNameSymbol]?: TypeName;
}
/**
 * Marker interface used to include a registered class in the lazy type loader during code generation
 * (sergen servertypings / clienttypes), so that it is loaded when it is first requested by its key from a type
 * registry, without a side-effect import. Useful for types that are only referenced by their keys, like the
 * editors of dynamically generated property items. Only the classes directly implementing it are included.
 * Each type gets its own chunk, unless a group name is passed, like `LazyLoadInclude<"Viewer">`, in which case
 * the types of a project with the same group are loaded together, resulting in fewer chunks.
 * This empty interface exists for typing only.
 */
export interface LazyLoadInclude<TGroup extends string = ""> {
}
declare namespace servicesTexts {
    namespace Controls {
        function asKey(): typeof Controls;
        function asTry(): typeof Controls;
        namespace ImageUpload {
            function asKey(): typeof ImageUpload;
            function asTry(): typeof ImageUpload;
            const AddFileButton: string;
            const AddMoreButton: string;
            const ColorboxClose: string;
            const ColorboxCurrent: string;
            const ColorboxNext: string;
            const ColorboxPrior: string;
            const DeleteButtonHint: string;
            const DropFileHint: string;
            const DropFilesHint: string;
            const ExtensionBlacklisted: string;
            const ExtensionNotAllowed: string;
            const FailedScan: string;
            const FileMenuHint: string;
            const ImageExtensionMismatch: string;
            const InfectedFile: string;
            const InfectedFileOrError: string;
            const MaxHeight: string;
            const MaxWidth: string;
            const MinHeight: string;
            const MinWidth: string;
            const NotAnImageFile: string;
            const NotAnImageWithExtensions: string;
            const ReplaceButton: string;
            const TooManyImages: string;
            const UploadFileTooBig: string;
            const UploadFileTooSmall: string;
        }
    }
    namespace Enums {
        function asKey(): typeof Enums;
        function asTry(): typeof Enums;
        namespace ImageCheckResult {
            function asKey(): typeof ImageCheckResult;
            function asTry(): typeof ImageCheckResult;
            const DataSizeTooHigh: string;
            const HeightMismatch: string;
            const HeightTooHigh: string;
            const HeightTooLow: string;
            const ImageIsEmpty: string;
            const InvalidImage: string;
            const SizeMismatch: string;
            const StreamReadError: string;
            const UnsupportedFormat: string;
            const WidthMismatch: string;
            const WidthTooHigh: string;
            const WidthTooLow: string;
        }
    }
    namespace Validation {
        function asKey(): typeof Validation;
        function asTry(): typeof Validation;
        const ArgumentIsNull: string;
        const ArgumentOutOfRange: string;
        const EntityForeignKeyViolation: string;
        const EntityHasDeletedParent: string;
        const EntityIsNotActive: string;
        const EntityNotFound: string;
        const EntityReadAccessViolation: string;
        const EntityWriteAccessViolation: string;
        const FieldInvalidDateRange: string;
        const FieldInvalidValue: string;
        const FieldIsReadOnly: string;
        const FieldIsRequired: string;
        const Recaptcha: string;
        const RequestIsNull: string;
        const UnexpectedError: string;
    }
}
export declare const DataValidationTexts: typeof servicesTexts.Validation;
export declare const FileUploadTexts: typeof servicesTexts.Controls.ImageUpload;
export declare const ImageCheckResultTexts: typeof servicesTexts.Enums.ImageCheckResult;
declare namespace webTexts {
    namespace Controls {
        function asKey(): typeof Controls;
        function asTry(): typeof Controls;
        namespace Buttons {
            function asKey(): typeof Buttons;
            function asTry(): typeof Buttons;
            const Clear: string;
            const ClearFilters: string;
            const Close: string;
            const CopyLink: string;
            const Delete: string;
            const Discard: string;
            const Edit: string;
            const ExportCsv: string;
            const MoreActions: string;
            const Open: string;
            const Refresh: string;
            const Retry: string;
            const Save: string;
        }
        namespace CheckTreeEditor {
            function asKey(): typeof CheckTreeEditor;
            function asTry(): typeof CheckTreeEditor;
            const SelectAll: string;
        }
        namespace ColumnPickerDialog {
            function asKey(): typeof ColumnPickerDialog;
            function asTry(): typeof ColumnPickerDialog;
            const HiddenColumns: string;
            const HideHint: string;
            const ResetAllSettings: string;
            const ResetAllSettingsConfirm: string;
            const RestoreDefaults: string;
            const ShowHint: string;
            const Title: string;
            const VisibleColumns: string;
        }
        namespace DataGrid {
            function asKey(): typeof DataGrid;
            function asTry(): typeof DataGrid;
            const NewButton: string;
        }
        namespace DateTimeEditor {
            function asKey(): typeof DateTimeEditor;
            function asTry(): typeof DateTimeEditor;
            const SetToNow: string;
        }
        namespace EntityDialog {
            function asKey(): typeof EntityDialog;
            function asTry(): typeof EntityDialog;
            const ApplyChangesButton: string;
            const CloneButton: string;
            const DeleteButton: string;
            const DeleteConfirmation: string;
            const EditButton: string;
            const EditRecordTitle: string;
            const LocalizationBack: string;
            const LocalizationButton: string;
            const LocalizationConfirmation: string;
            const KeepEditingButton: string;
            const UnsavedChangesMessage: string;
            const DiscardConfirmation: string;
            const PreviousRecordButton: string;
            const NextRecordButton: string;
            const RecordPosition: string;
            const NewRecordTitle: string;
            const SaveAndCloseHint: string;
            const SaveAndNewButton: string;
            const SaveAndNextButton: string;
            const SaveButton: string;
            const SaveAndKeepOpenHotkeyHint: string;
            const SaveHotkeyHint: string;
            const SaveSuccessMessage: string;
            const UndeleteButton: string;
            const UndeleteConfirmation: string;
            const UpdateButton: string;
            const ViewRecordTitle: string;
        }
        namespace EntityGrid {
            function asKey(): typeof EntityGrid;
            function asTry(): typeof EntityGrid;
            const IncludeDeletedToggle: string;
            const NewButton: string;
            const RefreshButton: string;
            const RowEditActionsTitle: string;
            const SaveChangesButton: string;
            const UndoChangesButton: string;
        }
        namespace FilterPanel {
            function asKey(): typeof FilterPanel;
            function asTry(): typeof FilterPanel;
            const AddFilter: string;
            const All: string;
            const And: string;
            const AndInParens: string;
            const ApplyGroups: string;
            const ChangeAndOr: string;
            const ClearGroups: string;
            const CurrentFilter: string;
            const DialogTitle: string;
            const EditFilter: string;
            const EffectiveEmpty: string;
            const EffectiveFilter: string;
            const FixErrorsMessage: string;
            const GroupBy: string;
            const InvalidDate: string;
            const InvalidNumber: string;
            const InvalidOperator: string;
            namespace OperatorFormats {
                function asKey(): typeof OperatorFormats;
                function asTry(): typeof OperatorFormats;
                const bw: string;
                const contains: string;
                const eq: string;
                const ge: string;
                const gt: string;
                const isnotnull: string;
                const isnull: string;
                const le: string;
                const lt: string;
                const ne: string;
                const startswith: string;
            }
            namespace OperatorNames {
                function asKey(): typeof OperatorNames;
                function asTry(): typeof OperatorNames;
                const bw: string;
                const contains: string;
                const eq: string;
                const ge: string;
                const gt: string;
                const isnotnull: string;
                const isnull: string;
                const le: string;
                const lt: string;
                const ne: string;
                const startswith: string;
            }
            const Or: string;
            const OrInParens: string;
            const RemoveField: string;
            const ResetButton: string;
            const ResetFilterHint: string;
            const SearchButton: string;
            const SelectField: string;
            const ThenBy: string;
            const ValueRequired: string;
        }
        namespace HtmlContentEditor {
            function asKey(): typeof HtmlContentEditor;
            function asTry(): typeof HtmlContentEditor;
            const AlignCenter: string;
            const AlignJustify: string;
            const AlignLeft: string;
            const AlignRight: string;
            const BackgroundColor: string;
            const Bold: string;
            const Copy: string;
            const Cut: string;
            const FindAndReplace: string;
            const Font: string;
            const FontSize: string;
            const Format: string;
            const HeadingLevel: string;
            const HorizontalRule: string;
            const Hyperlink: string;
            const Indent: string;
            const InlineCode: string;
            const InsertImage: string;
            const InsertTable: string;
            const Italic: string;
            const Maximize: string;
            const NormalText: string;
            const OrderedList: string;
            const Outdent: string;
            const Paste: string;
            const PasteAsPlainText: string;
            const PasteFromWord: string;
            const Redo: string;
            const RemoveFormat: string;
            const RemoveHeading: string;
            const RemoveHyperlink: string;
            const StrikeThrough: string;
            const Subscript: string;
            const Superscript: string;
            const TextColor: string;
            const ToggleHeading: string;
            const Underline: string;
            const Undo: string;
            const UnorderedList: string;
            const ViewSource: string;
        }
        namespace Pager {
            function asKey(): typeof Pager;
            function asTry(): typeof Pager;
            const DefaultLoadError: string;
            const LoadingStatus: string;
            const NoRowStatus: string;
            const FirstPage: string;
            const LastPage: string;
            const NextPage: string;
            const Page: string;
            const PageStatus: string;
            const PreviousPage: string;
            const RangeStatus: string;
            const Refresh: string;
            const RowsPerPage: string;
        }
        namespace PropertyGrid {
            function asKey(): typeof PropertyGrid;
            function asTry(): typeof PropertyGrid;
            const RequiredHint: string;
        }
        namespace QuickFilterBar {
            function asKey(): typeof QuickFilterBar;
            function asTry(): typeof QuickFilterBar;
            const ClearFilters: string;
            const ClearFiltersHint: string;
            const Filters: string;
        }
        namespace QuickSearch {
            function asKey(): typeof QuickSearch;
            function asTry(): typeof QuickSearch;
            const FieldSelection: string;
            const Hint: string;
            const Placeholder: string;
        }
        namespace SelectEditor {
            function asKey(): typeof SelectEditor;
            function asTry(): typeof SelectEditor;
            const AjaxError: string;
            const ClearAll: string;
            const ClearAllMatching: string;
            const ClearShown: string;
            const ClickToDefine: string;
            const EmptyItemText: string;
            const InplaceAdd: string;
            const InplaceEdit: string;
            const InputTooLong: string;
            const InputTooShort: string;
            const LoadMore: string;
            const MultipleMatches: string;
            const NoMatches: string;
            const NoResultsClickToDefine: string;
            const Searching: string;
            const SelectedItems: string;
            const SelectionTooBig: string;
            const SelectAll: string;
            const SelectAllMatching: string;
            const SelectShown: string;
            const SingleMatch: string;
            const UnlistedValue: string;
        }
    }
    namespace Dialogs {
        function asKey(): typeof Dialogs;
        function asTry(): typeof Dialogs;
        const AlertTitle: string;
        const CancelButton: string;
        const ConfirmationTitle: string;
        const InformationTitle: string;
        const MaximizeHint: string;
        const NoButton: string;
        const OkButton: string;
        const Prompt: string;
        const RestoreHint: string;
        const SuccessTitle: string;
        const WarningTitle: string;
        const YesButton: string;
    }
    namespace Validation {
        function asKey(): typeof Validation;
        function asTry(): typeof Validation;
        const CaptchaMismatch: string;
        const DateInvalid: string;
        const DayHourAndMin: string;
        const Decimal: string;
        const Digits: string;
        const Email: string;
        const EmailExists: string;
        const EmailMultiple: string;
        const HourAndMin: string;
        const IncorrectPassword: string;
        const Integer: string;
        const InvalidFormMessage: string;
        const MaxDate: string;
        const MaxLength: string;
        const MinDate: string;
        const MinLength: string;
        const PasswordConfirm: string;
        const Range: string;
        const Required: string;
        const UniqueConstraint: string;
        const Url: string;
        const Username: string;
        const UsernameExists: string;
        const Xss: string;
    }
}
/** The texts of the buttons that many pages and dialogs share, e.g. Save, Refresh or Discard changes. */
export declare const ButtonTexts: typeof webTexts.Controls.Buttons;
export declare const CheckTreeEditorTexts: typeof webTexts.Controls.CheckTreeEditor;
export declare const ColumnPickerDialogTexts: typeof webTexts.Controls.ColumnPickerDialog;
export declare const DataGridTexts: typeof webTexts.Controls.DataGrid;
export declare const DateTimeEditorTexts: typeof webTexts.Controls.DateTimeEditor;
export declare const EntityDialogTexts: typeof webTexts.Controls.EntityDialog;
export declare const EntityGridTexts: typeof webTexts.Controls.EntityGrid;
export declare const FilterPanelTexts: typeof webTexts.Controls.FilterPanel;
export declare const FormValidationTexts: typeof webTexts.Validation;
export declare const HtmlContentEditorTexts: typeof webTexts.Controls.HtmlContentEditor;
export declare const PagerTexts: typeof webTexts.Controls.Pager;
export declare const PropertyGridTexts: typeof webTexts.Controls.PropertyGrid;
export declare const QuickFilterBarTexts: typeof webTexts.Controls.QuickFilterBar;
export declare const QuickSearchTexts: typeof webTexts.Controls.QuickSearch;
export declare const SelectEditorTexts: typeof webTexts.Controls.SelectEditor;
/**
 * Options for initializing a Bootstrap/jQuery tooltip.
 */
export interface TooltipOptions {
    /** Text shown inside the tooltip. */
    title?: string;
    /** Trigger events (e.g. `"hover focus"`, `"click"`). Defaults vary by implementation. */
    trigger?: string;
}
/**
 * Thin wrapper around Bootstrap / jQuery tooltip plugins with a fallback to the native
 * `title` attribute. Handles instance reuse, cleanup, and title updates.
 */
export declare class Tooltip {
    private el;
    /**
     * Creates or wraps a tooltip for an element.
     * @param el - Target element or array-like collection (first element is used).
     * @param opt - Tooltip options; if omitted defaults are applied.
     * @param create - When `true` (default) creates a tooltip if none exists; when `false` only wraps an existing instance.
     * @returns A `Tooltip` wrapper instance.
     */
    constructor(el: ArrayLike<HTMLElement> | HTMLElement, opt?: TooltipOptions);
    /** Default options applied when none are supplied. */
    static defaults: TooltipOptions;
    /**
     * Disposes the underlying tooltip instance and clears internal Bootstrap state.
     */
    dispose(): void;
    /**
     * Disposes the tooltip after a delay.
     * @param delay - Delay in milliseconds before disposing. Defaults to `5000`.
     */
    delayedDispose(delay?: number): void;
    /**
     * Hides the tooltip after a delay.
     * @param delay - Delay in milliseconds before hiding. Defaults to `5000`.
     */
    delayedHide(delay?: number): void;
    private static existingInstance;
    /**
     * Gets the existing tooltip wrapper for an element, if any.
     * @param el - Target element or array-like collection.
     * @returns A `Tooltip` wrapper around the existing instance, or `null` if none exists.
     */
    static getInstance(el: ArrayLike<HTMLElement> | HTMLElement): Tooltip;
    /**
     * Whether a tooltip implementation (Bootstrap or jQuery) is available in the current environment.
     * @returns `true` if Bootstrap Tooltip or jQuery tooltip is available, otherwise `false`.
     */
    static get isAvailable(): boolean;
    /**
     * Updates the tooltip title text and synchronizes it with the underlying implementation.
     * @param value - New title text.
     * @returns This instance for chaining.
     */
    setTitle(value: string): Tooltip;
    /**
     * Shows or hides the tooltip.
     * @param show - `true` to show, `false` to hide.
     * @returns This instance for chaining.
     */
    toggle(show: boolean): Tooltip;
    /**
     * Hides the tooltip.
     * @returns This instance for chaining.
     */
    hide(): Tooltip;
    /**
     * Shows the tooltip.
     * @returns This instance for chaining.
     */
    show(): Tooltip;
}
/** Inspired from https://github.com/silverwind/uppie and https://github.com/GoogleChromeLabs/file-drop/blob/master/lib/filedrop.ts */
/**
 * Options controlling file selection, drag-and-drop, batching, and event callbacks for {@link Uploader}.
 */
export interface UploaderOptions {
    /** MIME / extension filter (e.g. `"image/*,.pdf"`). Falls back to the `accept` attribute of {@link UploaderOptions.input} when omitted. */
    accept?: string;
    /** When `true` (default) clears the input value after handling the change event so re-selecting the same file re-triggers the handler. */
    autoClear?: boolean;
    /** Number of files per batch when `multiple` is enabled. Defaults to `1`. Larger values upload files in groups. */
    batchSize?: number;
    /** One or more elements that act as drag-and-drop targets. */
    dropZone?: HTMLElement | ArrayLike<HTMLElement>;
    /** Called once before the first batch starts uploading. */
    allStart?: () => void;
    /** Called once after the last batch completes or fails. */
    allStop?: () => void;
    /** Called when an individual batch is about to be uploaded. */
    batchStart?: (data: {
        batch: UploaderBatch;
    }) => void;
    /** Called when an individual batch finishes uploading or fails. */
    batchStop?: (data: {
        batch: UploaderBatch;
    }) => void;
    /** Called after a batch uploads successfully. */
    batchSuccess?: (data: UploaderSuccessData) => void;
    /** Called periodically with upload progress for the current batch. */
    batchProgress?: (data: {
        batch: UploaderBatch;
        loaded: number;
        total: number;
    }) => void;
    /** Custom handler for uploading a batch. When omitted {@link Uploader.uploadBatch} is used. */
    batchHandler?: (batch: UploaderBatch, uploader: Uploader) => void | Promise<void>;
    /** Called when a change / drop / paste event occurs but no files could be resolved. */
    changeCallback?: (e: Event) => void;
    /** Error handler for upload failures. Defaults to {@link Uploader.errorHandler}. */
    errorHandler?: (data: UploaderErrorData) => void;
    /** When `true` disables MIME-type filtering against `accept`. */
    ignoreType?: boolean;
    /** File input that triggers selection. When `null`, {@link UploaderOptions.dropZone} must be provided. */
    input?: HTMLInputElement;
    /** Allows multiple file selection. Falls back to the `multiple` attribute of {@link UploaderOptions.input} when omitted. */
    multiple?: boolean;
    /** Form field name used when appending files to `FormData`. Defaults to `"files[]"`. */
    name?: string;
}
/**
 * Request configuration for {@link Uploader.uploadBatch}.
 */
export interface UploaderRequest {
    /** Extra headers to send with the upload request. */
    headers?: Record<string, string>;
    /** Expected response type. Defaults to `"json"`. */
    responseType?: "json" | "text";
    /** Endpoint URL for the upload. Defaults to `~/File/TemporaryUpload`. */
    url?: string;
}
/**
 * Represents a single upload batch queued by {@link Uploader}.
 */
export interface UploaderBatch {
    /** Originating DOM event (change / drop / paste). */
    event?: Event;
    /** Relative paths / names of files in this batch. */
    filePaths?: string[];
    /** `FormData` payload containing the batched files. */
    formData: FormData;
    /** `true` for the first batch in a multi-batch sequence. */
    isFirst?: boolean;
}
/**
 * Data passed to {@link UploaderOptions.batchSuccess} after a successful upload.
 */
export interface UploaderSuccessData {
    /** The batch that was uploaded. */
    batch: UploaderBatch;
    /** Request configuration used for the upload. */
    request: UploaderRequest;
    /** XHR load event. */
    event: ProgressEvent;
    /** The underlying `XMLHttpRequest`. */
    xhr: XMLHttpRequest;
    /** Parsed response body (JSON or text depending on {@link UploaderRequest.responseType}). */
    response: any;
}
/**
 * Data passed to error handlers when an upload fails.
 */
export interface UploaderErrorData {
    /** The batch that failed, if available. */
    batch?: UploaderBatch;
    /** XHR progress / error event, if available. */
    event?: ProgressEvent;
    /** Exception thrown during setup or handling, if any. */
    exception?: any;
    /** Request configuration used for the failed attempt. */
    request?: UploaderRequest;
    /** Parsed response body, if available. */
    response?: any;
    /** The underlying `XMLHttpRequest`, if available. */
    xhr?: XMLHttpRequest;
}
/**
 * File uploader that handles `input` change, drag-and-drop, paste, and directory
 * traversal, batching files and uploading each batch via `XMLHttpRequest`.
 * Supports MIME filtering, progress events, CSRF headers, and custom batch handling.
 */
export declare class Uploader {
    private opt;
    private batch;
    /** The first error of a batch handler that the error handler wasn't called for. */
    private batchError;
    /**
     * Creates a new uploader and wires up the configured input and drop zones.
     * @param opt - Uploader configuration; defaults from {@link Uploader.defaults} are applied.
     */
    constructor(opt: UploaderOptions);
    private newBatch;
    private addToBatch;
    private endBatch;
    /** Default {@link UploaderOptions} applied when constructing an instance. */
    static defaults: Partial<UploaderOptions>;
    /** Default {@link UploaderRequest} applied when {@link Uploader.uploadBatch} is called without explicit request options. */
    static requestDefaults: Partial<UploaderRequest>;
    /**
     * Whether the uploader is configured for multiple file selection.
     * @returns `true` if multiple files are allowed.
     */
    isMultiple(): boolean;
    private getTypePredicate;
    private getMatchingItems;
    private watchInput;
    /** Whether the file input is disabled, e.g. as the editor is read-only, when files dropped or pasted are ignored. */
    private isDisabled;
    /** Takes the drop zone out of the dragging state, as no dragleave comes after a drop. */
    private resetDropZone;
    private watchDropZone;
    private arrayApi;
    private entriesApi;
    /**
     * Uploads a single batch via `XMLHttpRequest`.
     * @param batch - Batch payload containing `FormData` and file paths.
     * @param request - Optional request overrides merged over {@link Uploader.requestDefaults}.
     */
    uploadBatch(batch: UploaderBatch, request?: UploaderRequest): Promise<void>;
    /**
     * Default error handler. Logs the exception, surfaces server error messages,
     * and falls back to generic notifications or an iframe dialog for HTML responses.
     * @param data - Error context for the failed upload.
     */
    static errorHandler(data: UploaderErrorData): void;
}
/**
 * An `HTMLElement` that can be validated (`input`, `select`, `textarea`, or `[contenteditable]`).
 * Extends `HTMLElement` with form-associated properties used by the validation engine.
 */
export interface ValidatableElement extends HTMLElement {
    /** Owning form element, if associated. */
    form?: HTMLFormElement;
    /** Field name used as the validation key. */
    name?: string;
    /** Input type (e.g. `"text"`, `"checkbox"`, `"radio"`). */
    type?: string;
    /** Current string value of the element. */
    value?: string;
}
/** Raw value extracted from a {@link ValidatableElement} for validation. */
export type ValidationValue = string | string[] | number | boolean;
/**
 * Validation rule implementation.
 * - `boolean` return: `true` passes, `false` fails using the default message.
 * - `string` return: non-empty string fails and is used as the error message.
 *
 * It can't return a promise, as a form is saved without waiting for its rules. Check such a value while it is saved instead.
 * @param value - Current field value.
 * @param element - Element being validated.
 * @param params - Optional rule parameter (e.g. min value, regex).
 * @returns Validation result.
 */
export type ValidationProvider = (value: ValidationValue, element: ValidatableElement, params?: any) => boolean | string;
/** Map of field name to the current error message or flag for fields failing validation. */
export interface ValidationErrorMap {
    /** Error entry for a field key: `string` message or `true`/`false` flag. */
    [name: string]: (string | boolean);
}
/** Single validation failure entry. */
export interface ValidationErrorItem {
    /** Localized error message to display. */
    message: string;
    /** Element that failed validation. */
    element: ValidatableElement;
    /** Name of the rule / method that failed (e.g. `"required"`, `"email"`). */
    method?: string;
}
/** Ordered list of validation failures for the current validation run. */
export type ValidationErrorList = ValidationErrorItem[];
/** Rule set for a single field: method name to parameter (e.g. `{ required: true, minlength: 3 }`). */
export type ValidationRules = Record<string, any>;
/** Map of field name to its {@link ValidationRules} set. */
export interface ValidationRulesMap {
    /** Rule set for a field keyed by field name. */
    [name: string]: ValidationRules;
}
/**
 * Event delegate for validation triggers (`onclick`, `onfocusout`, `onkeyup`, `onfocusin`).
 * @param element - Source element that raised the event.
 * @param event - DOM event.
 * @param validator - Owning validator instance.
 */
export type ValidateEventDelegate = (element: ValidatableElement, event: Event, validator: Validator) => void;
/**
 * Configuration for a {@link Validator} instance. Mirrors jQuery Validation plugin options
 * with Serenity-specific extensions.
 */
export interface ValidatorOptions {
    /** When `true` enables debug logging and prevents form submit. */
    debug?: boolean;
    /**
     * Use this class to create error labels, to look for existing error labels and to add it to invalid elements.
     *
     * default: "error"
     */
    errorClass?: string | undefined;
    /**
     * Use this element type to create error messages and to look for existing error messages. The default, "label",
     * has the advantage of creating a meaningful link between error message and invalid field using the for attribute (which is always used, regardless of element type).
     *
     * default: "label"
     */
    errorElement?: string | undefined;
    /**
     * Customize placement of created error labels. First argument: The created error label. Second argument: The invalid element.
     *
     * default: Places the error label after the invalid element
     */
    errorPlacement?(error: HTMLElement, element: ValidatableElement, validator: Validator): void;
    /**
     * Focus the last active or first invalid element on submit via validator.focusInvalid(). The last active element is the one
     * that had focus when the form was submitted, avoiding stealing its focus. If there was no element focused, the first one
     * in the form gets it, unless this option is turned off.
     *
     * default: true
     */
    focusInvalid?: boolean | undefined;
    /**
     * How to highlight invalid fields. Override to decide which fields and how to highlight.
     *
     * default: Adds errorClass (see the option) to the element
     */
    highlight?(element: ValidatableElement, errorClass: string, validClass: string): void;
    /**
     * Elements to ignore when validating, simply filtering them out. CSS not-method is used, therefore everything that is
     * accepted by not() can be passed as this option. Inputs of type submit and reset are always ignored, so are disabled elements.
     */
    ignore?: string | undefined;
    /**
     * Callback for custom code when an invalid form is submitted. Called with an event object as the first argument, and the validator
     * as in the second.
     */
    /**
     * Callback invoked when an invalid form is submitted.
     * @param event - Submit / invalid-form event.
     * @param validator - Owning validator instance.
     */
    invalidHandler?(event: Event, validator: Validator): void;
    /**
     * Key/value pairs defining custom messages. Key is the name of an element, value is the message to display for that element. Instead
     * of a plain message, another map with specific messages for each rule can be used. Overrides the title attribute of an element or
     * the default message for the method (in that order). Each message can be a String or a Callback. The callback is called in the scope
     * of the validator, with the rule's parameters as the first argument and the element as the second, and must return a String to display
     * as the message.
     *
     * default: the default message for the method used
     */
    messages?: Record<string, string | Record<string, string>> | undefined;
    /**
     * Optional normalizer that transforms the raw field value before validation.
     * @param val - Raw field value.
     * @param element - Element being validated.
     * @returns Normalized string value.
     */
    normalizer?: (val: ValidationValue, element: ValidatableElement) => string;
    /**
     * Boolean or Function. Validate checkboxes and radio buttons on click. Set to false to disable.
     *
     * Set to a Function to decide for yourself when to run validation.
     * A boolean true is not a valid value.
     */
    onclick?: ValidateEventDelegate | boolean | undefined;
    /**
     * Function. Validate elements when user focuses in. If omitted hides all other fields marked as invalid.
     *
     * Set to a custom Function to decide for yourself when to run validation.
     */
    onfocusin?: ValidateEventDelegate | undefined;
    /**
     * Boolean or Function. Validate elements (except checkboxes/radio buttons) on blur. If nothing is entered, all rules are skipped, except when the field was already marked as invalid.
     *
     * Set to a Function to decide for yourself when to run validation.
     * A boolean true is not a valid value.
     */
    onfocusout?: ValidateEventDelegate | undefined;
    /**
     * Boolean or Function. Validate elements on keyup. As long as the field is not marked as invalid, nothing happens.
     * Otherwise, all rules are checked on each key up event. Set to false to disable.
     *
     * Set to a Function to decide for yourself when to run validation.
     * A boolean true is not a valid value.
     */
    onkeyup?: ValidateEventDelegate | undefined;
    /**
     * Validate the form on submit. Set to false to use only other events for validation.
     * Set to a Function to decide for yourself when to run validation.
     * A boolean true is not a valid value.
     *
     * default: true
     */
    onsubmit?: boolean | undefined;
    /**
     * CSS class applied to elements with a pending async validation.
     * default: `"pending"`
     */
    pendingClass?: string | undefined;
    /**
     * Static rule definitions keyed by field name.
     */
    rules?: ValidationRulesMap | undefined;
    /**
     * Custom error display handler. Receives the current error map and list.
     * Call `this.defaultShowErrors()` to run the built-in display logic in addition to custom handling.
     * @param errorMap - Map of field name to error message.
     * @param errorList - Ordered list of validation failures.
     * @param validator - Owning validator instance.
     */
    showErrors?(errorMap: ValidationErrorMap, errorList: ValidationErrorList, validator: Validator): void;
    /**
     * Called when a pending async validation is aborted (e.g. due to form reset or re-validation).
     * @param validator - Owning validator instance.
     */
    abortHandler?(validator: Validator): void;
    /**
     * Callback for handling the actual submit when the form is valid. Gets the form and the event object. Replaces the default submit.
     * The right place to submit a form via Ajax after it is validated.
     */
    submitHandler?(form: HTMLFormElement, event: Event, validator: Validator): void | boolean;
    /**
     * String or Function. If specified, the error label is displayed to show a valid element. If a String is given, it is added as
     * a class to the label. If a Function is given, it is called with the label and the validated input (as a DOM element).
     * The label can be used to add a text like "ok!".
     */
    success?: string | ((label: HTMLElement, validatedInput: ValidatableElement) => void) | undefined;
    /**
     * Called to revert changes made by option highlight, same arguments as highlight.
     *
     * default: Removes the errorClass
     */
    unhighlight?(element: ValidatableElement, errorClass: string, validClass: string, validator: Validator): void;
    /**
     * This class is added to an element after it was validated and considered valid.
     *
     * default: "valid"
     */
    validClass?: string | undefined;
}
/**
 * Form validation engine inspired by jQuery Validation and ASP.NET client validation.
 * Manages rules, messages, error display, and async pending state for a single form.
 */
export declare class Validator {
    /**
     * Checks whether a field is optional (not required and empty).
     * @param element - Element to test.
     * @param value - Optional explicit value; when omitted the element's current value is used.
     * @returns Truthy optional marker or falsy when required / non-empty; `"dependency-mismatch"` when the required rule is absent and value is empty.
     */
    static optional(element: ValidatableElement, value?: ValidationValue): "" | "dependency-mismatch";
    /**
     * Compares a form value against a min/max/range bound. When the bound is a `bigint`
     * (used for 64-bit integer bounds beyond the safe integer range), the value is compared
     * exactly as a bigint instead of losing precision through `Number` coercion.
     * @param value - The value to compare.
     * @param param - The bound (number, string or bigint).
     * @returns Negative if value &lt; bound, positive if value &gt; bound, `0` if equal, or `NaN` when not comparable.
     */
    static compareBound(value: any, param: any): number;
    /** When `true` automatically combines `min`+`max` into `range` and `minlength`+`maxlength` into `rangelength` during rule normalization. */
    static autoCreateRanges: boolean;
    /** Default options applied to every new validator instance. */
    static defaults: ValidatorOptions;
    /** Default messages keyed by validation method name. Values may be translation keys or functions. */
    static readonly messages: Record<string, string | Function>;
    /** Built-in validation methods keyed by rule name. Extend via {@link Validator.addMethod}. */
    static readonly methods: Record<string, ValidationProvider>;
    /** Effective settings for this validator instance (merged defaults + constructor options). */
    readonly settings: ValidatorOptions;
    /** Last element that received focus, used by {@link Validator.focusInvalid}. */
    lastActive: ValidatableElement;
    private cancelSubmit;
    private currentElements;
    private currentForm;
    private errorMap;
    private errorList;
    private formSubmitted;
    private submitted;
    private submitButton;
    private pendingRequest;
    private invalid;
    private pending;
    private successList;
    private toHide;
    private toShow;
    /**
     * Creates a validator for a form and wires up submit / focus / key handlers.
     * @param form - Form element to validate.
     * @param options - Validator options merged over {@link Validator.defaults}.
     */
    constructor(form: HTMLFormElement, options: ValidatorOptions);
    /**
     * Gets the validator instance associated with a form or an element inside a form.
     * @param element - Form element, form-associated element, or array-like collection.
     * @returns The validator instance, or `null` if not found.
     */
    static getInstance(element: HTMLFormElement | Node | ArrayLike<HTMLElement>): Validator;
    private init;
    /**
     * Checks if `element` is validatable (`input`, `select`, `textarea`).
     * @param element The element to check.
     * @returns `true` if validatable, otherwise `false`.
     */
    static isValidatableElement(element: EventTarget): element is ValidatableElement;
    /**
     * Whether the element is a checkbox or radio input.
     * @param element - Element to test.
     * @returns `true` if checkbox or radio.
     */
    static isCheckOrRadio(element: Node): element is HTMLInputElement;
    /**
     * Gets the logical length of a value for `minlength` / `maxlength` checks.
     * Handles selects, checkbox groups, and plain strings.
     * @param value - Raw field value.
     * @param element - Source element (used for select / checkbox groups).
     * @returns Length of the value.
     */
    static getLength(value: ValidationValue, element: HTMLElement): number;
    /**
     * Whether the element is content-editable.
     * @param element - Element to test.
     * @returns `true` if `contenteditable` is set and not `"false"`.
     */
    static isContentEditable(element: HTMLElement): boolean;
    /**
     * Extracts the current value from a form element, normalizing special cases
     * (radio / checkbox groups, number inputs, file inputs, contenteditable).
     * @param element - Source element.
     * @returns The extracted value (`string`, `number`, `string[]`, or `null`).
     */
    static elementValue(element: HTMLElement): any;
    /**
     * Validates a form or a single element using its associated validator.
     * @param element - Form or field element (or array-like collection; first element is used).
     * @returns `true` if valid, `false` otherwise (or `false` if no validator is found).
     */
    static valid(element: HTMLFormElement | ValidatableElement | ArrayLike<ValidatableElement>): boolean;
    /**
     * Gets or mutates the validation rules for an element.
     * @param element - Target element.
     * @param command - `"add"` to add rules, `"remove"` to remove rules, or omitted to read.
     * @param argument - Rules to add or space-separated method names to remove.
     * @returns The aggregated rules (or removed rules when `command` is `"remove"`).
     */
    static rules(element: ValidatableElement, command?: "add" | "remove", argument?: any): ValidationRules;
    /**
     * Validates the entire form, updates error state, and shows errors.
     * @returns `true` if the form is valid.
     */
    form(): boolean;
    /**
     * Validates all elements in the form without updating the display.
     * @returns `true` if all elements are valid.
     */
    checkForm(): boolean;
    /**
     * Validates a single element and updates error display.
     * @param element - Element to validate.
     * @returns `true` if the element is valid.
     */
    element(element: ValidatableElement): boolean;
    /**
     * Displays validation errors, merging optional additional errors into the current state.
     * @param errors - Optional additional error map to merge before display.
     */
    showErrors(errors?: ValidationErrorMap): void;
    /**
     * Resets form validation state, hides errors, and clears `aria-invalid` attributes.
     */
    resetForm(): void;
    /**
     * Resets visual validation state for a set of elements.
     * @param elements - Elements to reset.
     */
    resetElements(elements: ValidatableElement[]): void;
    /**
     * Gets the count of currently invalid fields.
     * @returns Number of invalid entries.
     */
    numberOfInvalids(): number;
    private static objectLength;
    /** Hides currently tracked error labels. */
    hideErrors(): void;
    /**
     * Hides a set of error labels.
     * @param errors - Error label elements to hide.
     */
    hideThese(errors: HTMLElement[]): void;
    /**
     * Whether there are currently no validation errors.
     * @returns `true` if valid.
     */
    valid(): boolean;
    /**
     * Gets the number of current validation errors.
     * @returns Error count.
     */
    size(): number;
    /**
     * Focuses the last active invalid element or the first invalid element.
     * Honors `abortHandler` and `focusInvalid` settings.
     */
    focusInvalid(): void;
    /**
     * Finds the last active element among current errors, if it is still invalid.
     * @returns The last active invalid element, or falsy if none.
     */
    findLastActive(): ValidatableElement;
    /**
     * Gets all validatable elements in the form that have rules and are not ignored.
     * @returns Array of elements to validate.
     */
    elements(): ValidatableElement[];
    /**
     * Gets existing error label elements in the form.
     * @returns Array of error label elements.
     */
    errors(): HTMLElement[];
    /** Resets internal error tracking without touching the DOM. */
    resetInternals(): void;
    /** Resets internal state and clears the current element list. */
    reset(): void;
    /** Resets all validation state including displayed errors. */
    resetAll(): void;
    /** Prepares state for a full form validation pass. */
    prepareForm(): void;
    /**
     * Prepares state for validating a single element.
     * @param element - Element to prepare for.
     */
    prepareElement(element: ValidatableElement): void;
    /**
     * Runs all applicable validation rules for an element.
     * @param element - Element to check.
     * @returns `true` if valid, `false` if invalid, or `undefined` for dependency mismatch.
     */
    check(element: ValidatableElement): boolean;
    /**
     * Gets a custom message from HTML5 `data-msg*` attributes for an element/method.
     * @param element - Source element.
     * @param method - Validation method name.
     * @returns The data message, if present.
     */
    customDataMessage(element: ValidatableElement, method: string): string;
    /**
     * Gets a custom message from `settings.messages` for a field/method.
     * @param name - Field name.
     * @param method - Validation method name.
     * @returns The configured message, if present.
     */
    customMessage(name: string, method: string): any;
    /**
     * Returns the first defined argument, allowing empty strings.
     * @param args - Values to test in order.
     * @returns The first non-`undefined` value.
     */
    findDefined(...args: any[]): any;
    /**
     * Resolves the default error message for a rule, checking custom messages, data attributes, and {@link Validator.messages}.
     * @param element - Target element.
     * @param rule - Rule descriptor with method and parameters.
     * @returns The resolved message string.
     */
    defaultMessage(element: ValidatableElement, rule: {
        method: string;
        parameters?: any;
    }): any;
    /**
     * Formats the error message for a failed rule and records it in the error map/list.
     * @param element - Element that failed.
     * @param rule - Rule that failed.
     */
    formatAndAdd(element: ValidatableElement, rule: {
        method: string;
        parameters: any;
    }): void;
    /** Default error display: highlights invalid elements, shows labels, and hides stale errors. */
    defaultShowErrors(): void;
    /**
     * Gets elements among {@link Validator.currentElements} that are currently valid.
     * @returns Valid elements.
     */
    validElements(): ValidatableElement[];
    /**
     * Gets elements that are currently invalid.
     * @returns Invalid elements.
     */
    invalidElements(): ValidatableElement[];
    /**
     * Creates or updates the error label for an element.
     * @param element - Target element.
     * @param message - Error message; when omitted shows the success state if configured.
     */
    showLabel(element: ValidatableElement, message?: string): void;
    /**
     * Gets error labels associated with an element via `for` attribute or `aria-describedby`.
     * @param element - Target element.
     * @returns Matching error label elements.
     */
    errorsFor(element: ValidatableElement): HTMLElement[];
    /**
     * Gets the identifier used for error label association (`name` for radio/checkbox, otherwise `id` or `name`).
     * @param element - Target element.
     * @returns The identifier string.
     */
    idOrName(element: ValidatableElement): string;
    /**
     * Resolves the actual element to validate (first member of a radio/checkbox group, filtered by `ignore`).
     * @param element - Source element.
     * @returns The validation target, or `undefined` if filtered out.
     */
    validationTargetFor(element: ValidatableElement): ValidatableElement;
    /**
     * Finds all elements in the form with the given name.
     * @param name - Field name to search for.
     * @returns Matching elements.
     */
    findByName(name: string): ValidatableElement[];
    /** Handlers for depend-type checks used by {@link Validator.depend}. */
    dependTypes: {
        boolean: (param: any) => any;
        string: (param: any, element: ValidatableElement) => boolean;
        function: (param: any, element: ValidatableElement) => any;
    };
    /**
     * Evaluates whether a dependency condition is met.
     * @param param - Boolean, selector string, or function.
     * @param element - Context element.
     * @returns `true` if the dependency is satisfied.
     */
    depend(param: any, element: ValidatableElement): any;
    /**
     * Marks an async validation request as pending for an element.
     * @param element - Element with a pending remote check.
     */
    startRequest(element: ValidatableElement): void;
    /**
     * Clears a pending async request and triggers form submit / invalid-form handling as needed.
     * @param element - Element whose request completed.
     * @param valid - Whether the async result was valid.
     */
    stopRequest(element: ValidatableElement, valid: boolean): void;
    /**
     * Aborts a pending async request for an element, if any.
     * @param element - Element whose pending request should be aborted.
     */
    abortRequest(element: ValidatableElement): void;
    /**
     * Gets or creates the cached previous value for a remote validation method.
     * @param element - Target element.
     * @param method - Validation method name (defaults to `"remote"`).
     * @returns The cached previous value object.
     */
    previousValue(element: ValidatableElement, method: string): any;
    /**
     * Cleans up event handlers and removes the validator instance from the form.
     */
    destroy(): void;
    /** CSS-class to rule mapping (e.g. `"required"` → `{ required: true }`). */
    static classRuleSettings: Record<string, ValidationRules>;
    /**
     * Adds validation rules associated with a CSS class.
     * @param className - Class name or map of class names to rules.
     * @param rules - Rules to associate when `className` is a string.
     */
    static addClassRules(className: (string | any), rules: ValidationRules): void;
    /**
     * Gets rules derived from the element's CSS classes.
     * @param element - Target element.
     * @returns Rules inferred from classes.
     */
    static classRules(element: ValidatableElement): ValidationRules;
    /**
     * Normalizes a single attribute rule value (e.g. coercing `min`/`max`/`step` to numbers).
     * @param rules - Rules object to mutate.
     * @param type - Element `type` attribute.
     * @param method - Rule method name.
     * @param value - Raw attribute value.
     */
    static normalizeAttributeRule(rules: ValidationRules, type: string, method: string, value: ValidationValue | bigint): void;
    /**
     * Gets rules derived from HTML attributes (e.g. `required`, `minlength`, `type`).
     * @param element - Target element.
     * @returns Attribute-derived rules.
     */
    static attributeRules(element: ValidatableElement): ValidationRules;
    /**
     * Gets rules derived from `data-rule-*` attributes.
     * @param element - Target element.
     * @returns Data-attribute rules.
     */
    static dataRules(element: ValidatableElement): any;
    /**
     * Gets rules from the validator's static `settings.rules` for the element's name.
     * @param element - Target element.
     * @returns Static rules object.
     */
    static staticRules(element: ValidatableElement): ValidationRules;
    /**
     * Normalizes a merged rules object: handles `depends`, coerces numeric params, and optionally auto-creates ranges.
     * @param rules - Raw merged rules.
     * @param element - Target element.
     * @returns Normalized rules.
     */
    static normalizeRules(rules: ValidationRules, element: ValidatableElement): ValidationRules;
    /**
     * Registers a new validation method.
     * @param name - Method / rule name.
     * @param method - Validation function.
     * @param message - Optional default error message for the method.
     */
    static addMethod(name: string, method: ValidationProvider, message?: string): void;
    /**
     * Gets the element that should be highlighted for validation feedback.
     * Checks `data-vx-highlight`, hidden `textarea` editors, and `select2-offscreen`.
     * @param el - Source form element.
     * @returns The highlight target element, or `undefined` if none.
     */
    static getHighlightTarget(el: HTMLElement): HTMLElement;
    /**
     * Adds a custom validation callback for an element. Multiple callbacks can be registered under distinct `uniqueName` keys.
     * @param element - Target element or array-like collection (first element is used).
     * @param rule - Callback returning an error message string when invalid, or `null`/`undefined` when valid.
     * @param uniqueName - Optional key to allow independent removal; defaults to `""`.
     */
    static addCustomRule(element: HTMLElement | ArrayLike<HTMLElement>, rule: (input: ValidatableElement) => string, uniqueName?: string): void;
    private static customRuleDisposingHandler;
    /**
     * Removes a custom validation callback previously added with {@link Validator.addCustomRule}.
     * @param element - Target element or array-like collection.
     * @param uniqueName - Key under which the rule was registered.
     */
    static removeCustomRule(element: HTMLElement | ArrayLike<HTMLElement>, uniqueName: string): void;
    /** Modifier / navigation keys that should not trigger `onkeyup` re-validation. */
    static readonly excludedModifierKeys: Set<string>;
}
/** Alias for {@link Validator.addCustomRule}. */
export declare const addValidationRule: typeof Validator.addCustomRule;
/** Alias for {@link Validator.removeCustomRule}. */
export declare const removeValidationRule: typeof Validator.removeCustomRule;
/** What a validation rule is checked with, besides the value and its parameters. */
export interface ValidationRuleContext {
    /** The element being validated, e.g. the input of an editor. */
    element?: HTMLElement;
    /** Gets the value of another field of the form, e.g. for a rule comparing two fields. */
    getValue?: (field: string) => any;
}
/**
 * The base of a validation rule that the forms check, for the fields whose properties have a validation attribute on the
 * server with the type key of the rule as its rule name, e.g. `Serenity.Pro.DataSources.DefinitionCodeValidationRule`. It is
 * found by its key in the type registry, see ValidationRuleTypeRegistry, so implementing LazyLoadInclude lets it be loaded on
 * demand by the forms that use it, wherever they are, instead of being imported by them.
 * @example
 * ```ts
 * export class EvenValidationRule extends ValidationRule implements LazyLoadInclude {
 *     static override [Symbol.typeInfo] = this.registerRule("MyApp.");
 *     override textKey = "Validation.Even";
 *     override defaultText = "Please enter an even number.";
 *     check(value: any) { return Number(value) % 2 === 0; }
 * }
 * ```
 */
export declare abstract class ValidationRule {
    /**
     * The local text key of the message of the rule, which can have the parameters of the rule as `{0}`, `{1}`, used when
     * the attribute gives no message of its own.
     */
    textKey: string;
    /** The text of the message for when its key has no text, e.g. the English one. */
    defaultText?: string;
    /**
     * Checks a value by the rule. It is not called for an empty value, i.e. null, an empty string or an empty list, as
     * being required is a rule of its own.
     * @param value - The value, e.g. a number for a decimal editor, or a text.
     * @param params - The parameters of the rule, as the server sends them.
     * @param context - The element and the other fields.
     * @returns Whether the value is valid.
     */
    abstract check(value: any, params: any, context: ValidationRuleContext): boolean;
    /**
     * Gets the local text key of the message, by default {@link textKey}, which a rule can choose by its parameters, e.g.
     * a length rule by whether it has a minimum.
     * @param params - The parameters of the rule.
     */
    getTextKey(params: any): string;
    /**
     * Gets the text of the message for when its key has no text, by default {@link defaultText}.
     * @param params - The parameters of the rule.
     */
    getDefaultText(params: any): string | undefined;
    /**
     * Gets what the message has as `{0}`, `{1}` and so on, by default the parameters of the rule.
     * @param params - The parameters of the rule.
     */
    getMessageArgs(params: any): any[];
    /**
     * Registers a rule class by its type key, e.g. `this.registerRule("MyApp.")` for `MyApp.EvenValidationRule`.
     * @param typeName - The full name of the type, or its namespace ending with a dot.
     */
    protected static registerRule<TypeName>(typeName: StringLiteral<TypeName>): ClassTypeInfo<TypeName>;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
}
/**
 * Tests whether any element in the array satisfies the predicate.
 * @param array - Array to test.
 * @param predicate - Function invoked per element; should return `true` for a match.
 * @returns `true` if at least one element matches, otherwise `false`.
 * @deprecated Prefer native `Array.prototype.some` — e.g. `array.some(predicate)`. Retained as a `any` compat shim.
 * @example
 * any([1, 2, 3], x => x > 2); // true
 */
export declare function any<TItem>(array: TItem[], predicate: (x: TItem) => boolean): boolean;
/**
 * Counts elements that satisfy the predicate.
 * @param array - Array to count over.
 * @param predicate - Function invoked per element; return `true` to count the element.
 * @returns Number of matching elements.
 * @deprecated Prefer `array.filter(predicate).length` or a manual loop. Retained as a `count` compat shim.
 * @example
 * count([1, 2, 3], x => x % 2 === 1); // 2
 */
export declare function count<TItem>(array: TItem[], predicate: (x: TItem) => boolean): number;
/**
 * Returns the first element that satisfies the predicate (LINQ `First` semantics).
 * @param array - Array to search.
 * @param predicate - Function invoked per element; return `true` for the desired element.
 * @returns The first matching element.
 * @throws {Error} If no element satisfies the predicate (`"first:No element satisfies the condition."`).
 * @deprecated Prefer `array.find(predicate)` with explicit not-found handling. Retained as a `first` compat shim.
 * @example
 * first([1, 2, 3], x => x > 1); // 2
 */
export declare function first<TItem>(array: TItem[], predicate: (x: TItem) => boolean): TItem;
/**
 * Single group produced by {@link groupBy}.
 * @typeParam TItem - Element type of the source array.
 * @example
 * const g = groupBy(users, u => u.department);
 * g.inOrder[0].key; // department key
 */
export type GroupByElement<TItem> = {
    /** Zero-based position of this group in the {@link GroupByResult.inOrder} array. */
    order: number;
    /** Group key as returned by the `getKey` callback (normalized to string). */
    key: string;
    /** Elements belonging to this group, in original encounter order. */
    items: TItem[];
    /** Index of the first element of this group in the original source array. */
    start: number;
};
/**
 * Result returned by {@link groupBy}.
 * @typeParam TItem - Element type of the source array.
 * @remarks Provides both dictionary (`byKey`) and ordered (`inOrder`) access to groups.
 */
export type GroupByResult<TItem> = {
    /** Dictionary mapping stringified key to its {@link GroupByElement}. */
    byKey: {
        [key: string]: GroupByElement<TItem>;
    };
    /** Groups in order of first encounter in the source array. */
    inOrder: GroupByElement<TItem>[];
};
/**
 * Groups an array with keys determined by specified getKey() callback.
 * Resulting object contains group objects in order and a dictionary to access by key.
 * This is similar to LINQ's ToLookup function with some additional details like start index.
 * @param items Array to group.
 * Groups an array by keys derived from each element.
 * @param items - Array to group.
 * @param getKey - Callback returning the group key for an element; `null`/`undefined` is normalized to `""`.
 * @returns A {@link GroupByResult} with `byKey` dictionary and `inOrder` array. Each group records its `order`, `key`, `items`, and `start` index.
 * @remarks Similar to LINQ `ToLookup` with extra `order`/`start` metadata. Uses `Object.create(null)` so prototype keys are safe.
 * @example
 * groupBy([{k:'a'}, {k:'b'}, {k:'a'}], x => x.k).inOrder.length; // 2
 */
export declare function groupBy<TItem>(items: TItem[], getKey: (x: TItem) => any): GroupByResult<TItem>;
/**
 * Returns the index of the first element satisfying the predicate.
 * @param array - Array to search.
 * @param predicate - Function invoked per element; return `true` for the target element.
 * @returns Zero-based index of the first match, or `-1` if none matches.
 * @deprecated Prefer `Array.prototype.findIndex` — `array.findIndex(predicate)`. Retained as a `indexOf` compat shim (note the predicate overload differs from `Array.indexOf`).
 * @example
 * indexOf([1, 2, 3], x => x === 2); // 1
 */
export declare function indexOf<TItem>(array: TItem[], predicate: (x: TItem) => boolean): number;
/**
 * Inserts an item into an array at the given index.
 * @param obj - Target array or array-like object with an `insert(index, item)` method.
 * @param index - Zero-based index at which to insert.
 * @param item - Item to insert.
 * @throws {Error} If `obj` is neither an array nor exposes `insert`.
 * @remarks If `obj.insert` exists it is delegated to; otherwise `Array.prototype.splice` is used. No return value.
 * @deprecated Prefer `array.splice(index, 0, item)` directly. Retained as a `insert` compat shim.
 * @example
 * insert([1, 2, 3], 1, 4); // [1, 4, 2, 3]
 */
export declare function insert(obj: any, index: number, item: any): void;
/**
 * Tests whether a value is an array.
 * @remarks Thin re-export of `Array.isArray` for legacy `isArray` call sites.
 * @deprecated Use `Array.isArray` directly.
 * @example
 * isArray([1, 2, 3]); // true
 * isArray({}); // false
 */
export declare const isArray: (arg: any) => arg is any[];
/**
 * Returns the single element satisfying the predicate (LINQ `Single` semantics).
 * @param array - Array to search.
 * @param predicate - Function invoked per element; exactly one element must return `true`.
 * @returns The sole matching element.
 * @throws {Error} If no element matches (`"single:No element satisfies the condition."`) or more than one matches (`"single:sequence contains more than one element."`).
 * @deprecated Retained as a `single` compat shim; prefer explicit `filter` + length check for clarity.
 * @example
 * single([1, 2, 3], x => x == 2); // 2
 */
export declare function single<TItem>(array: TItem[], predicate: (x: TItem) => boolean): TItem;
/**
 * Dictionary mapping a stringified key to the array of items sharing that key.
 * Produced by {@link toGrouping}.
 * @typeParam TItem - Element type of the source array.
 */
export type Grouping<TItem> = {
    [key: string]: TItem[];
};
/**
 * Groups an array into a dictionary keyed by `getKey`.
 * @param items - Array to group.
 * @param getKey - Callback returning the group key for an element; `null`/`undefined` is normalized to `""`.
 * @returns A {@link Grouping} dictionary whose values are arrays of matching elements. Uses a null-prototype object.
 * @remarks Lighter alternative to {@link groupBy} when ordered metadata is not needed.
 * @example
 * toGrouping([1, 2, 3], x => x % 2 == 0 ? "even" : "odd"); // { odd: [1, 3], even: [2] }
 */
export declare function toGrouping<TItem>(items: TItem[], getKey: (x: TItem) => any): Grouping<TItem>;
/**
 * Returns the first element satisfying the predicate, or `undefined` if none matches (LINQ `FirstOrDefault`).
 * @param array - Array to search.
 * @param predicate - Function invoked per element; return `true` for the desired element.
 * @returns The first matching element, or `undefined` when no match is found.
 * @deprecated Prefer `Array.prototype.find` — `array.find(predicate)`. Retained as a `tryFirst` compat shim.
 * @example
 * tryFirst([1, 2, 3], x => x == 2); // 2
 * tryFirst([1, 2, 3], x => x == 4); // undefined
 */
export declare function tryFirst<TItem>(array: TItem[], predicate: (x: TItem) => boolean): TItem;
/**
 * Legacy `alert` alias.
 * @deprecated Use {@link alertDialog} from `"@serenity-is/corelib"` instead. This re-export is retained for compat with code that imports `alert` / `Serenity.alert`.
 * @see {@link alertDialog}
 */
export declare const alert: typeof alertDialog;
/**
 * Legacy `confirm` alias.
 * @deprecated Use {@link confirmDialog} instead.
 * @see {@link confirmDialog}
 */
export declare const confirm: typeof confirmDialog;
/**
 * Legacy `information` alias.
 * @deprecated Use {@link informationDialog} instead.
 * @see {@link informationDialog}
 */
export declare const information: typeof informationDialog;
/**
 * Legacy `success` alias.
 * @deprecated Use {@link successDialog} instead.
 * @see {@link successDialog}
 */
export declare const success: typeof successDialog;
/**
 * Legacy `warning` alias.
 * @deprecated Use {@link warningDialog} instead.
 * @see {@link warningDialog}
 */
export declare const warning: typeof warningDialog;
/**
 * Lowercases a string with Turkish-specific handling (`İ` → `i`, `I` → `ı`).
 * @param a - Input string; if falsy, returned as-is.
 * @returns Lowercased string with Turkish dotted/dotless-I mapping preserved.
 * @remarks Compat shim retained because native `String.prototype.toLocaleLowerCase('tr')` behaves differently across engines; prefer locale-aware APIs for new code.
 * @deprecated Retained for legacy `turkishLocaleToLower` call sites.
 * @example
 * turkishLocaleToLower("İSTANBUL"); // "istanbul" with ı handling
 */
export declare function turkishLocaleToLower(a: string): string;
/**
 * Uppercases a string with Turkish-specific handling (`i` → `İ`, `ı` → `I`).
 * @param a - Input string; if falsy, returned as-is.
 * @returns Uppercased string with Turkish dotted/dotless-I mapping preserved.
 * @remarks Compat shim; for new code prefer `toLocaleUpperCase('tr')`.
 * @deprecated Retained for legacy `turkishLocaleToUpper` call sites.
 * @example
 * turkishLocaleToUpper("istanbul"); // handles dotted i
 */
export declare function turkishLocaleToUpper(a: string): string;
/**
 * Legacy alias for {@link Culture.stringCompare}.
 * @deprecated Use `Culture.stringCompare` directly.
 * @see {@link Culture.stringCompare}
 */
export declare let turkishLocaleCompare: (a: string, b: string) => number;
/**
 * Legacy alias for {@link stringFormat} (`format`).
 * @deprecated Use {@link stringFormat} directly.
 * @see {@link stringFormat}
 */
export declare let format: typeof stringFormat;
/**
 * Legacy alias for {@link stringFormatLocale}.
 * @deprecated Use {@link stringFormatLocale} directly.
 * @see {@link stringFormatLocale}
 */
export declare let localeFormat: typeof stringFormatLocale;
/**
 * Formats a duration given in minutes as `"d.hh:mm"` (days, hours, minutes).
 * @param n - Total minutes; `null`/`undefined` yields `""`, `0` yields `"0"`.
 * @returns Formatted string — e.g. `1500` → `"1.01:00"`, `90` → `"01:30"`.
 * @remarks Days are omitted when zero; minutes part `"00:00"` is omitted when zero unless days is also zero. Compat helper from `formatDayHourAndMin`.
 * @example
 * formatDayHourAndMin(1500); // "1.01:00"
 * formatDayHourAndMin(0);    // "0"
 */
export declare function formatDayHourAndMin(n: number): string;
/**
 * Parses a `"hh:mm"` time string into total minutes.
 * @param value - String to parse (accepts `h:mm` or `hh:mm`; surrounding whitespace is trimmed).
 * @returns Total minutes (`h*60+m`), `null` for empty/whitespace input, or `NaN` if the format or range is invalid (hours must be 0–23, minutes 0–59, length 4–5 chars).
 * @remarks Compat helper from `parseHourAndMin`.
 * @example
 * parseHourAndMin("02:30"); // 150
 * parseHourAndMin("2:05");  // 125
 */
export declare function parseHourAndMin(value: string): number;
/**
 * Parses a `"d.hh:mm"` duration string into total minutes (also accepts plain `"hh:mm"` or day count).
 * @param s - String to parse; whitespace is trimmed.
 * @returns Total minutes, `null` for empty input, or `NaN` for invalid format/range (hours 0–23, minutes 0–59).
 * @remarks Accepts `"d"` (days), `"hh:mm"`, or `"d.hh:mm"` (two-part split on `.`). Delegates the time part to {@link parseHourAndMin}. Compat helper from `parseDayHourAndMin`.
 * @example
 * parseDayHourAndMin("1.01:00"); // 1500
 * parseDayHourAndMin("01:30");   // 90
 */
export declare function parseDayHourAndMin(s: string): number;
/**
 * Appends an empty (placeholder) option to a `<select>` element.
 * @deprecated Use {@link addOption} with an empty key.
 * @param select - Target `<select>` or array-like/jQuery-like wrapper containing it.
 * @remarks Uses {@link SelectEditorTexts.EmptyItemText} as the display text and `""` as the value; delegates to {@link addOption}. Compat helper from `addEmptyOption`.
 */
export declare function addEmptyOption(select: ArrayLike<HTMLElement> | HTMLSelectElement): void;
/**
 * Appends an `<option>` to a `<select>` element.
 * @param select - Target `<select>` or array-like/jQuery-like wrapper containing it.
 * @param key - Value attribute for the option (`null`/`undefined` → `""`).
 * @param text - Display text for the option (`null`/`undefined` → `""`).
 * @remarks Creates an `HTMLOptionElement` via `document.createElement("option")`. No-op if the resolved select element is falsy. Compat helper from `addOption`.
 */
export declare function addOption(select: ArrayLike<HTMLElement> | HTMLSelectElement, key: string, text: string): void;
/**
 * Legacy alias for {@link htmlEncode}.
 * @deprecated Use {@link htmlEncode} directly (it also encodes quotes). Retained as `attrEncode` compat shim.
 * @see {@link htmlEncode}
 */
export declare const attrEncode: typeof htmlEncode;
/**
 * Removes all child options/content from a `<select>` element.
 * @deprecated Use `select.replaceChildren()`.
 * @param select - Target element or array-like/jQuery-like wrapper containing it.
 * @remarks Resolves array-like wrappers via `isArrayLike` and clears with `innerHTML = ''`. No-op if the resolved element is falsy. Compat helper from `clearOptions`.
 */
export declare function clearOptions(select: HTMLElement | ArrayLike<HTMLElement>): void;
/**
 * Resolves a sibling/related element by a suffix relative to a source element's id.
 * @param element - Source element or array-like/jQuery-like wrapper containing it.
 * @param relativeId - Suffix to append to the source id (with/without leading `_`) when searching.
 * @param context - Scope element for `querySelector`; defaults to the source element's root node. When omitted the search also falls back to `document.getElementById`.
 * @returns The matched `HTMLElement`, or `null` if the source is `null` or no match is found.
 * @remarks Tries `"#" + fromId + relativeId` then `"#" + fromId + "_" + relativeId`, progressively stripping trailing `"_segment"` segments from `fromId` until a match or exhaustion. Compat helper from `findElementWithRelativeId`.
 * @example
 * findElementWithRelativeId(document.getElementById("Customer_Name"), "_City"); // finds #Customer_City if present
 */
export declare function findElementWithRelativeId(element: HTMLElement | ArrayLike<HTMLElement>, relativeId: string, context?: HTMLElement): HTMLElement;
/**
 * Creates a new `<div>` and appends it to `document.body`.
 * @deprecated Use `document.body.appendChild(document.createElement("div"))`.
 * @returns The newly created and appended `HTMLDivElement`.
 * @remarks Compat helper from `newBodyDiv`; prefer `document.createElement` + explicit append in new code.
 */
export declare function newBodyDiv(): HTMLDivElement;
/**
 * Returns the outer HTML markup of an element (including the element itself).
 * @param element - Target element, `Element`, or array-like/jQuery-like wrapper containing it.
 * @returns Outer HTML string. For non-Elements, clones the node into a temporary `<i>` wrapper and returns `innerHTML`; yields `""` for falsy targets.
 * @remarks Compat helper from `outerHtml`; for new code prefer `element.outerHTML` directly.
 */
export declare function outerHtml(element: Element | ArrayLike<HTMLElement>): string;
/**
 * Options bag for {@link initGlobalMappings}.
 */
export interface InitGlobalMappingsOptions {
    /** Global object to install mappings on; defaults to {@link getGlobalObject}. */
    globals?: any;
    /** Core library exports to expose as `Serenity` / `Q` globals. */
    corelib?: any;
    /** `domwise` package exports to merge into `Serenity`. */
    domwise?: any;
    /** `sleekgrid` package exports to expose as `Slick` and merge into `Serenity`. */
    sleekgrid?: any;
    /** `extensions` package exports to merge into `Serenity` / `Serenity.Extensions`. */
    extensions?: any;
    /** `proextensions` package exports to merge into `Serenity`. */
    proextensions?: any;
    /** Bootstrap module (unwraps `.default` if needed) to expose as `bootstrap`. */
    bootstrap?: any;
    /** flatpickr module to expose as `flatpickr` (also calls {@link initFlatpickrLocale}). */
    flatpickr?: any;
    /** GLightbox module to expose as `GLightbox`. */
    glightbox?: any;
    /** Mousetrap module to expose as `Mousetrap`. */
    mousetrap?: any;
    /** NProgress module to expose as `NProgress` (also calls {@link initNProgress}). */
    nprogress?: any;
    /** SortableJS module to expose as `Sortable`. */
    sortable?: any;
}
/**
 * Installs legacy global namespace mappings (`Serenity`, `Slick`, `Q`, and vendor globals) for
 * compatibility with feature packages that consume globals via `tsbuild`'s `importAsGlobals`.
 * @param options - Bag of package exports / vendor modules to expose on the global object.
 * @remarks
 * - When `corelib` is provided it becomes `globals.Serenity` (or is merged via live getters if `Serenity` already exists).
 * - `sleekgrid` populates `globals.Slick` and is merged into `Serenity`; `Aggregators`/`AggregateFormatting` sub-objects and `RemoteView` are synced between `Slick` and `Serenity`.
 * - `extensions`/`proextensions`/`domwise` are merged into `Serenity` (extensions also under `Serenity.Extensions`).
 * - `bootstrap`/`mousetrap`/`sortable`/`nprogress`/`glightbox`/`flatpickr` unwrap `.default` when needed and are assigned to `bootstrap`/`Mousetrap`/`Sortable`/`NProgress`/`GLightbox`/`flatpickr` respectively.
 * - Missing or already-present targets are merged via getter/setter proxies (`copyProps`) so later assignments stay in sync.
 * @example
 * initGlobalMappings({ corelib: SerenityCore, sleekgrid: SlickGrid, globals: window });
 */
export declare function initGlobalMappings({ corelib, globals, domwise, sleekgrid, extensions, proextensions, bootstrap, flatpickr, glightbox, mousetrap, nprogress, sortable }: InitGlobalMappingsOptions): void;
/**
 * Localizes a flatpickr instance to the document language.
 * @param flatpickr - flatpickr module/instance with a `l10ns` dictionary and `localize` method; no-op if missing `l10ns`.
 * @remarks Reads `document.documentElement.lang` (falls back to `"en"`), tries the full locale (e.g. `"tr-tr"`) then the base language (e.g. `"tr"`) if available in `flatpickr.l10ns`. Called automatically by {@link initGlobalMappings} when a flatpickr module is provided.
 * @example
 * initFlatpickrLocale(flatpickr);
 */
export declare function initFlatpickrLocale(flatpickr: any): void;
/**
 * Wires NProgress to global `ajaxStart`/`ajaxStop` events (via {@link Fluent}).
 * @param nprogress - NProgress instance; defaults to `getGlobalObject().NProgress` when omitted.
 * @returns `true` once initialized (`nprogress.serenityInit` is set); `undefined`/falsy if already initialized, missing, or `document` is unavailable.
 * @remarks Starts the progress bar 200 ms after `ajaxStart` (debounced) and completes it on `ajaxStop`. No-ops if `start`/`done` are missing, already initialized, or running outside a browser. Called automatically by {@link initGlobalMappings} when an `nprogress` module is provided.
 * @example
 * initNProgress(NProgress);
 */
export declare function initNProgress(nprogress?: any): boolean;
/**
 * Returns the widget name for a type, derived from its full type name with
 * dots replaced by underscores.
 * @param type - The widget type.
 * @returns The widget name.
 */
export declare function getWidgetName(type: Function): string;
/**
 * Associates a widget with its DOM node so it can later be retrieved via
 * {@link tryGetWidget} or {@link getWidgetFrom}.
 * @param widget - The widget to associate.
 */
export declare function associateWidget(widget: {
    domNode: HTMLElement;
}): void;
/**
 * Removes the association between a widget and its DOM node.
 * @param widget - The widget to deassociate.
 */
export declare function deassociateWidget(widget: {
    domNode: HTMLElement;
}): void;
/**
 * Tries to find a widget associated with an element, optionally filtering by
 * type.
 * @param element - The element (or selector/array-like) to search.
 * @param type - Optional widget type to filter by; when omitted, the first
 *   associated widget is returned.
 * @returns The matching widget, or null if none is found.
 */
export declare function tryGetWidget<TWidget>(element: Element | ArrayLike<HTMLElement> | string, type?: {
    new (...args: any[]): TWidget;
}): TWidget;
/**
 * Finds a widget associated with an element, throwing an error if none is
 * found.
 * @param element - The element (or selector/array-like) to search.
 * @param type - Optional widget type to filter by.
 * @param context - Optional DOM node used to resolve a selector.
 * @returns The matching widget.
 */
export declare function getWidgetFrom<TWidget>(element: ArrayLike<HTMLElement> | Element | string, type?: {
    new (...args: any[]): TWidget;
}, context?: HTMLElement): TWidget;
/**
 * A helper object that resolves prefix-relative ids, with special handling for
 * the `Form`, `Tabs`, `Toolbar` and `PropertyGrid` keys.
 */
export type IdPrefixType = {
    [key: string]: string;
    Form: string;
    Tabs: string;
    Toolbar: string;
    PropertyGrid: string;
};
/**
 * Creates an id prefix helper for resolving child element ids.
 * @param prefix - The id prefix to use.
 * @returns An {@link IdPrefixType} proxy.
 */
export declare function useIdPrefix(prefix: string): IdPrefixType;
/**
 * Props accepted by all widgets, including the target element and common
 * element attributes.
 * @typeParam P - The widget's specific options type.
 */
export type WidgetProps<P> = {
    /** Optional id for the widget's DOM node. */
    id?: string;
    /** Optional CSS class(es) for the widget's DOM node. */
    class?: string;
    /** The element to bind the widget to, as an element, array-like, selector
     *  or a callback that receives the created element. */
    element?: ((el: HTMLElement) => void) | HTMLElement | ArrayLike<HTMLElement> | string;
    /**
     * Asks a widget whose class has `Attributes.deferInit("optional")` to defer its initialization (true), or to
     * initialize in its constructor (false), as its creator can wait for it, e.g. a form that defers its own, or
     * can't. The other classes ignore it, see Widget.isDeferredInit.
     */
    deferInit?: boolean;
} & SNoInfer<P>;
/**
 * The base class for all Serenity widgets. A widget wraps a DOM node, manages
 * its lifecycle (create/destroy), associates itself with its element for later
 * lookup, and provides helpers for id prefixes, validation and rendering.
 * @typeParam P - The widget's options/props type.
 */
export declare class Widget<P = {}> {
    private static nextWidgetNumber;
    /** The widget's options/props. */
    protected readonly options: WidgetProps<P>;
    /** A unique name for this widget instance, used for event namespacing. */
    readonly uniqueName: string;
    /** The id prefix used for this widget's child element ids. */
    readonly idPrefix: string;
    /** The DOM node this widget is bound to. */
    readonly domNode: HTMLElement;
    /**
     * Whether the classes that neither have a DeferInitAttribute (see Attributes.deferInit) nor override
     * {@link deferredInit}, nor have a base class that says `true` or `false`, defer their initialization; false by
     * default. An application whose widgets are written for deferred
     * initialization turns it on in its script init, before any widget is created.
     */
    static defaultDeferInit: boolean;
    /**
     * Gets whether a widget of a type defers its initialization to {@link deferredInit}, which {@link init} or
     * {@link initAsync} runs once all the constructors are done, and which may wait. It is as the DeferInitAttribute
     * (see Attributes.deferInit) of the type or a base class says, `true` for a class that overrides
     * {@link deferredInit}, else as {@link defaultDeferInit} says. It throws when the type and its base classes say
     * conflicting things, e.g. a class has `false` but overrides {@link deferredInit}.
     * @param type - The widget type.
     * @param requested - Whether the creator of the widget asks for it, see WidgetProps.deferInit, which counts
     * only for a class whose own attribute says `"optional"`.
     */
    static isDeferredInit(type: Function, requested?: boolean): boolean;
    /**
     * Whether this widget defers its initialization, see {@link isDeferredInit}.
     */
    protected get usesDeferredInit(): boolean;
    /**
     * Whether the widget is initialized: always for one that initializes in its constructor, and for one that
     * defers its initialization (see {@link isDeferredInit}), once its {@link deferredInit} is done.
     */
    protected get initialized(): boolean;
    /**
     * Starts the initialization of a widget that defers it, if it hasn't started, and tells whether it is
     * initialized now, e.g. as it had nothing to wait for. A method that needs the widget initialized waits for
     * {@link initAsync} when it is not, e.g. `if (!this.initNow()) return void this.initAsync().then(...)`.
     */
    protected initNow(): boolean;
    /**
     * Creates a widget bound to the given props, resolving the DOM node,
     * associating the widget with it and rendering its contents.
     * @param props - The widget props, including the target element.
     */
    constructor(props: WidgetProps<P>);
    /**
     * Destroys the widget, removing its association with the DOM node, its CSS
     * classes and its event handlers.
     */
    destroy(): void;
    /**
     * Creates the default DOM element for a widget.
     * @returns A new `div` element.
     */
    static createDefaultElement(): HTMLElement;
    /**
     * Returns a Fluent(this.domNode) object
     */
    get element(): Fluent;
    /**
     * Adds the widget's CSS class to its DOM node.
     */
    protected addCssClass(): void;
    /**
     * Returns the CSS class(es) applied to the widget's DOM node.
     * @returns The space-separated CSS class string.
     */
    protected getCssClass(): string;
    /**
     * Returns the widget name for a type, used for association and unique names.
     * @param type - The widget type.
     * @returns The widget name.
     */
    static getWidgetName(type: Function): string;
    /**
     * Adds a validation rule to the widget's DOM node.
     * @param rule - The validation rule function, or a unique name when the
     *   two-argument overload is used.
     * @param uniqueName - A unique name for the rule, or the rule function when
     *   the two-argument overload is used.
     */
    addValidationRule(rule: (input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement) => string, uniqueName?: string): void;
    addValidationRule(uniqueName: string, rule: (input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement) => string): void;
    /**
     * Finds a child element by its prefix-relative id.
     * @param id - The id relative to the widget's id prefix.
     * @returns A {@link Fluent} wrapper for the matching element.
     */
    protected byId<TElement extends HTMLElement = HTMLElement>(id: string): Fluent<TElement>;
    /**
     * Finds a child element by its prefix-relative id.
     * @param id - The id relative to the widget's id prefix.
     * @returns The matching element, or null if not found.
     */
    protected findById<TElement extends HTMLElement = HTMLElement>(id: string): TElement;
    /**
     * Returns the closest `.field` element containing the widget's DOM node.
     * @returns A {@link Fluent} wrapper for the grid field.
     */
    getGridField(): Fluent;
    /**
     * Registers a `change` handler on the widget's DOM node.
     * @param handler - The change event handler.
     */
    change(handler: (e: Event) => void): void;
    /**
     * Registers a `change` handler that ignores changes originating from
     * combobox setting values.
     * @param handler - The change event handler.
     */
    changeSelect2(handler: (e: Event) => void): void;
    /**
     * Creates a widget instance from the given params, appending its element to
     * the container and invoking the init/init callbacks.
     * @param params - The widget creation params.
     * @returns The created widget instance.
     */
    static create<TWidget extends Widget<P>, P>(params: CreateWidgetParams<TWidget, P>): TWidget;
    /**
     * Returns a custom attribute applied to the widget's type.
     * @param attrType - The attribute type to look up.
     * @param inherit - Whether to search inherited types; defaults to true.
     * @returns The matching attribute, or null.
     */
    protected getCustomAttribute<TAttr extends CustomAttribute>(attrType: {
        new (...args: any[]): TAttr;
    }, inherit?: boolean): TAttr;
    /**
     * Queues a callback to run after the widget's contents are rendered.
     * @param callback - The callback to run after rendering.
     */
    protected afterRender(callback: () => void): void;
    /**
     * Initializes the widget: one that defers its initialization (see {@link isDeferredInit}) starts it, and it may end
     * later, see {@link initAsync}; others are initialized by their constructors already.
     * @returns This widget instance.
     */
    init(): this;
    /**
     * Initializes the widget once and waits until it is initialized: one that defers its initialization (see
     * {@link isDeferredInit}) runs its {@link deferredInit}, the first time it is called; others are initialized by their
     * constructors.
     * @returns A promise of this widget, which is rejected when its initialization fails.
     */
    initAsync(): Promise<this>;
    /**
     * Does the initialization of a widget that defers it (see {@link isDeferredInit}), once, when {@link init} or
     * {@link initAsync} is called after all its constructors are done. The base classes initialize what their
     * constructors would, e.g. the contents, the form or the columns, and a subclass does the work its constructor
     * would do after `await super.deferredInit()`, which may wait too. The part before its first await runs at once,
     * so a widget that is made and inited has its contents.
     */
    protected deferredInit(): void | PromiseLike<void>;
    /**
     * Returns the main element for this widget or the document fragment.
     * As widgets may get their elements from props unlike regular JSX widgets,
     * this method should not be overridden. Override renderContents() instead.
     */
    render(): any;
    /**
     * Renders the widget's contents and runs any queued after-render callbacks.
     */
    internalRenderContents(): void;
    /**
     * Renders the widget's contents. Override this to provide custom content.
     * @returns The rendered contents.
     */
    protected renderContents(): any;
    /**
     * Renders the widget from a legacy `getTemplate` string, if defined.
     * @returns True if a legacy template was rendered.
     */
    protected legacyTemplateRender(): boolean;
    /**
     * Returns the widget's props/options.
     */
    get props(): WidgetProps<P>;
    /**
     * Runs a method synchronously or asynchronously depending on the widget's
     * `useAsync` flag, then invokes a continuation.
     * @param syncMethod - The synchronous method to run.
     * @param asyncMethod - The asynchronous method to run.
     * @param then - The continuation invoked with the result.
     */
    protected syncOrAsyncThen<T>(syncMethod: (() => T), asyncMethod: (() => PromiseLike<T>), then: (v: T) => void): void;
    /**
     * Returns an id prefix helper for resolving child element ids.
     * @returns An {@link IdPrefixType} proxy for this widget's id prefix.
     */
    protected useIdPrefix(): IdPrefixType;
    static readonly isComponent = true;
    /**
     * Registers this type as a class with the given type name.
     * @param typeName - The type name to register.
     * @param intfAndAttr - Optional interfaces and attributes.
     * @returns The class type info.
     */
    protected static registerClass<TypeName>(typeName: StringLiteral<TypeName>, intfAndAttr?: (InterfaceType | AttributeSpecifier)[]): ClassTypeInfo<TypeName>;
    /**
     * Registers this type as an editor with the given type name.
     * @param typeName - The type name to register.
     * @param intfAndAttr - Optional interfaces and attributes.
     * @returns The editor type info.
     */
    protected static registerEditor<TypeName>(typeName: StringLiteral<TypeName>, intfAndAttr?: (InterfaceType | AttributeSpecifier)[]): EditorTypeInfo<TypeName>;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
}
/** @deprecated Use {@link Widget} */
export declare const TemplatedWidget: typeof Widget;
/**
 * Parameters for {@link Widget.create}.
 * @typeParam TWidget - The widget type to create.
 * @typeParam P - The widget's options type.
 */
export interface CreateWidgetParams<TWidget extends Widget<P>, P> {
    /** The widget type to instantiate. */
    type?: {
        new (options?: P): TWidget;
        prototype: TWidget;
    };
    /** The options to pass to the widget. */
    options?: P & WidgetProps<{}>;
    /** The container to append the widget's element to. */
    container?: HTMLElement | ArrayLike<HTMLElement>;
    /** Callback invoked with the created element. */
    element?: (e: Fluent) => void;
    /** Callback invoked after the widget is initialized. */
    init?: (w: TWidget) => void;
}
/**
 * Defaults of {@link gridPageInit} and {@link panelPageInit}.
 */
export declare const pageInitDefaults: {
    /**
     * Whether a grid that gridPageInit or panelPageInit creates puts its title, and the toolbar buttons with the
     * actions in pageHeaderActions, in the header of its page, the `section.content-header` of the `section.content`
     * that contains it, which is created when the layout has none, see {@link pageHeaderPlacement}. It is skipped
     * when that header already has an `h1`, when the props set titleElement or buttonElement, and for a widget that
     * is passed already created. Other widgets ignore these options. Default is null, which is false.
     */
    pageHeader: boolean;
    /** The actions of the toolbar buttons that go into the header of the page. Default is null, which is `["add"]`. */
    pageHeaderActions: string[];
};
/**
 * Initializes a full-height grid page from a widget class and props object.
 * Compat shim for the legacy `GridPageInit` global; wraps {@link initWidgetPage} with `#GridDiv` as the default container.
 * @param type - The widget class to instantiate.
 * @param props - Optional widget properties passed to the widget constructor.
 * @returns The root {@link HTMLElement} (`domNode`) of the initialized grid widget.
 * @deprecated Prefer calling `initWidgetPage` / `gridPageInit` directly or using the modern `Fluent` / widget APIs. Kept for backward compatibility with pre-corelib page scripts.
 */
export declare function GridPageInit<TGrid extends Widget<P>, P>({ type, props }: {
    type: CreateWidgetParams<TGrid, P>["type"];
    props?: WidgetProps<P>;
}): HTMLElement;
/**
 * Initializes a full-height panel page from a widget class and props object.
 * Compat shim for the legacy `PanelPageInit` global; wraps {@link initWidgetPage} with `#Panel` as the default container.
 * @param type - The panel widget class to instantiate.
 * @param props - Optional widget properties.
 * @returns The root {@link HTMLElement} of the initialized panel widget.
 * @deprecated Prefer `panelPageInit` or direct widget construction. Kept for backward compatibility.
 */
export declare function PanelPageInit<TPanel extends Widget<P>, P>({ type, props }: {
    type: CreateWidgetParams<TPanel, P>["type"];
    props?: WidgetProps<P>;
}): HTMLElement;
/**
 * Initializes a Serenity grid page that fills the available viewport height.
 * Compat shim for the legacy `gridPageInit` / `Serenity.gridPageInit` API. Accepts either an existing widget instance or a widget class + props.
 * @param grid - An existing grid widget instance (must expose `domNode`).
 * @returns The same grid widget after full-height layout initialization.
 */
export declare function gridPageInit<TGrid extends Widget<P>, P>(grid: TGrid & {
    domNode: HTMLElement;
}): TGrid;
/**
 * Initializes a Serenity grid page that fills the available viewport height.
 * @param type - Grid widget class to instantiate.
 * @param props - Optional widget properties (supports `element` as selector or callback).
 * @returns The newly created and initialized grid widget.
 */
export declare function gridPageInit<TGrid extends Widget<P>, P>(type: CreateWidgetParams<TGrid, P>["type"], props?: WidgetProps<P>): TGrid;
/**
 * Initializes a Serenity panel page. It resolves the hash route on load only when the panel has a route handler, e.g. an entity grid.
 * Compat shim for the legacy `panelPageInit` / `Serenity.panelPageInit` API. Accepts either an existing panel instance or a widget class + props.
 * @param panel - An existing panel widget instance (must expose `domNode`).
 * @returns The same panel widget after layout initialization.
 */
export declare function panelPageInit<TGrid extends Widget<P>, P>(panel: TGrid & {
    domNode: HTMLElement;
}): TGrid;
/**
 * Initializes a Serenity panel page. It resolves the hash route on load only when the panel has a route handler, e.g. an entity grid.
 * @param type - Panel widget class to instantiate.
 * @param props - Optional widget properties.
 * @returns The newly created and initialized panel widget.
 */
export declare function panelPageInit<TGrid extends Widget<P>, P>(type: CreateWidgetParams<TGrid, P>["type"], props?: WidgetProps<P>): TGrid;
/**
 * Configures a full-height page layout for a grid or panel container.
 * Compat shim for the legacy `initFullHeightGridPage`. Adds `full-height-page` / `responsive-height` classes, wires resize or `layout` events, and optionally resolves the hash router.
 * @param gridDiv - Target container: an {@link HTMLElement}, array-like collection, or an object with a `domNode` property.
 * @param opt - Layout options.
 * @param opt.noRoute - When `true`, skips the one-time {@link Router}.`resolve()` call on initial page load. Defaults to `false`.
 * @param opt.setHeight - When `true` forces height filling via {@link layoutFillHeight}; when `false` disables it; when omitted auto-detects via jQuery and element classes. Defaults to auto.
 * [DEPRECATED] Prefer CSS flex / grid layouts or `Fluent` responsive utilities. Kept for legacy full-height pages.
 */
export declare function initFullHeightGridPage(gridDiv: HTMLElement | ArrayLike<HTMLElement> | {
    domNode: HTMLElement;
}, opt?: {
    noRoute?: boolean;
    setHeight?: boolean;
}): void;
/**
 * Calculates the available height for an element to fill its parent.
 * Compat shim for `layoutFillHeightValue`. Sums the outer heights of visible siblings and subtracts from the parent height, adjusting for `box-sizing`.
 * @param element - Target element or array-like collection (first element is used).
 * @returns The computed fill height in pixels (rounded from computed styles). Returns `0` if the element is not found.
 * [DEPRECATED] Use CSS flexbox or `calc()` based layouts. Kept for legacy height calculations that depend on jQuery.
 */
export declare function layoutFillHeightValue(element: HTMLElement | ArrayLike<HTMLElement>): number;
/**
 * Sets an element's height to fill the remaining vertical space in its parent.
 * Compat shim for `layoutFillHeight`. Computes the value via {@link layoutFillHeightValue} and applies it as an inline `height` style.
 * @param element - Target element or array-like collection (first element is used).
 * [DEPRECATED] Prefer CSS flex / grid layouts. Kept for legacy full-height grid pages.
 */
export declare function layoutFillHeight(element: HTMLElement | ArrayLike<HTMLElement>): void;
/**
 * Determines whether the current viewport is considered a mobile view.
 * Compat helper wrapping `window.matchMedia('(max-width: 767px)')` with a fallback to `window.innerWidth < 768`.
 * @returns `true` if the viewport width is at most 767 px; otherwise `false`.
 */
export declare function isMobileView(): boolean;
/**
 * Triggers a `layout` event each time the element becomes visible.
 * @deprecated Use a CSS layout, or a `ResizeObserver`.
 * Compat shim for `triggerLayoutOnShow`. Uses {@link executeEverytimeWhenVisible} to fire `Fluent.trigger(element, 'layout')` on visibility transitions.
 * @param element - Target element or array-like collection (first element is used). No-op if the element is missing.
 */
export declare function triggerLayoutOnShow(element: HTMLElement | ArrayLike<HTMLElement>): void;
/**
 * Centers a jQuery UI dialog containing the given element within the viewport.
 * Compat shim for `centerDialog`. Requires jQuery and jQuery UI `position`; clamps negative `left` / `top` to `0`.
 * @param el - An element inside the dialog (e.g., `.ui-dialog-content`) or the dialog element itself; array-like collections use the first element.
 * @deprecated Prefer native dialog centering or Bootstrap modal positioning. Kept for legacy jQuery UI dialogs.
 */
export declare function centerDialog(el: HTMLElement | ArrayLike<HTMLElement>): void;
/**
 * Legacy polling-based layout timer that detects size and visibility changes.
 * Compat shim for the old `LayoutTimer` / `Serenity.LayoutTimer` API. Polls registered elements every ~100 ms,
 * supports optional debouncing, and fires handlers when width, height, or visibility transitions occur.
 * Prefer `ResizeObserver` or `Fluent.on(..., 'layout')` with CSS-based layouts for new code.
 * [DEPRECATED] Kept for backward compatibility with legacy `layoutFillHeight` and `triggerLayoutOnShow` callers. Use `ResizeObserver` instead.
 */
export declare namespace LayoutTimer {
    /**
     * Captures and stores the current size of a registered element without firing its handler.
     * Used to reset the baseline so the next poll compares against the current dimensions.
     * @param key - Registration key returned by {@link onSizeChange} / {@link onShown} / etc.
     */
    function store(key: number): void;
    /**
     * Manually triggers the handler for a registration if the element is currently visible (positive width and height).
     * Re-stores the baseline before and after invoking the handler.
     * @param key - Registration key returned by {@link onSizeChange}.
     */
    function trigger(key: number): void;
    /**
     * Registers a handler invoked when the size of the element returned by `element()` changes.
     * Polls via an internal timer; supports filtering by width / height and optional debouncing.
     * @param element - Factory returning the target `HTMLElement` or `Window` to watch.
     * @param handler - Callback invoked when a matching size change is detected.
     * @param opt - Watch options.
     * @param opt.width - When `false`, width changes are ignored. Defaults to `true`.
     * @param opt.height - When `false`, height changes are ignored. Defaults to `true`.
     * @param opt.debounceTimes - Number of polls to debounce before firing. `0` fires immediately. Defaults to `0`.
     * @returns A numeric registration key that can be passed to {@link store}, {@link trigger}, or {@link off}.
     */
    function onSizeChange(element: () => (HTMLElement | Window), handler: () => void, opt?: {
        width?: boolean;
        height?: boolean;
        debounceTimes?: number;
    }): number;
    /**
     * Registers a handler invoked only when the width of the element changes.
     * Convenience wrapper around {@link onSizeChange} with `height: false`.
     * @param element - Factory returning the target `HTMLElement`.
     * @param handler - Callback invoked on width change.
     * @param opt - Optional debounce configuration.
     * @param opt.debounceTimes - Number of polls to debounce before firing.
     * @returns A numeric registration key.
     */
    function onWidthChange(element: () => HTMLElement, handler: () => void, opt?: {
        debounceTimes?: number;
    }): number;
    /**
     * Registers a handler invoked only when the height of the element changes.
     * Convenience wrapper around {@link onSizeChange} with `width: false`.
     * @param element - Factory returning the target `HTMLElement`.
     * @param handler - Callback invoked on height change.
     * @param opt - Optional debounce configuration.
     * @param opt.debounceTimes - Number of polls to debounce before firing.
     * @returns A numeric registration key.
     */
    function onHeightChange(element: () => HTMLElement, handler: () => void, opt?: {
        debounceTimes?: number;
    }): number;
    /**
     * Registers a handler invoked when the element becomes visible (transitions from zero to non-zero size).
     * Wrapper around {@link onSizeChange} with both `width` and `height` set to `false` so only hidden-to-visible transitions fire.
     * @param element - Factory returning the target `HTMLElement`.
     * @param handler - Callback invoked when the element is shown.
     * @param opt - Optional debounce configuration.
     * @param opt.debounceTimes - Number of polls to debounce before firing.
     * @returns A numeric registration key.
     */
    function onShown(element: () => HTMLElement, handler: () => void, opt?: {
        debounceTimes?: number;
    }): number;
    /**
     * Unregisters a handler previously registered with {@link onSizeChange} / {@link onWidthChange} / {@link onHeightChange} / {@link onShown}.
     * Stops the internal polling timer when no registrations remain.
     * @param key - Registration key to remove.
     * @returns `0` for compatibility with the legacy API.
     */
    function off(key: number): number;
}
/**
 * Executes a callback once when the element becomes visible.
 * If the element is already visible (positive `offsetWidth` / `offsetHeight`), the callback is invoked immediately and `null` is returned.
 * Otherwise registers via {@link LayoutTimer.onShown} and auto-unregisters after the first fire.
 * @param el - Target element or array-like collection (first element is used).
 * @param callback - Function to invoke when visible.
 * @returns The {@link LayoutTimer} registration key, or `null` if already visible / element missing.
 * [DEPRECATED] Prefer `IntersectionObserver` or `ResizeObserver`. Kept for legacy `triggerLayoutOnShow` compatibility.
 */
export declare function executeOnceWhenVisible(el: HTMLElement | ArrayLike<HTMLElement>, callback: Function): number | null;
/**
 * Executes a callback every time the element becomes visible.
 * Unlike {@link executeOnceWhenVisible}, the registration persists and fires on each hidden-to-visible transition.
 * @param el - Target element or array-like collection (first element is used).
 * @param callback - Function to invoke each time the element is shown.
 * @param callNowIfVisible - When `true` and the element is already visible, invokes the callback immediately before registering.
 * @returns The {@link LayoutTimer} registration key, or `null` if the element is missing.
 * [DEPRECATED] Prefer `IntersectionObserver` / `ResizeObserver`. Kept for legacy `triggerLayoutOnShow` compatibility.
 */
export declare function executeEverytimeWhenVisible(el: HTMLElement | ArrayLike<HTMLElement>, callback: Function, callNowIfVisible: boolean): number | null;
/**
 * Event payload for the `handleroute` event dispatched by {@link ClassicRouter}.
 * Extends the native {@link Event} with parsed hash-route information.
 */
export interface HandleRouteEvent extends Event {
    /** The route segment being handled for the current index (e.g., `"new"` or `"edit/5"`). */
    route: string;
    /** All route parts split by `"/+/"` from the full hash. */
    parts: string[];
    /** Zero-based index of {@link route} within {@link parts}. */
    index: number;
    /** `true` during the initial few resolves after page load; may affect handler behavior. */
    isInitial: boolean;
}
/**
 * A handler of the routes of a page that are not of dialogs, e.g. "view/12" for the record a page shows, see
 * {@link registerPageRoute}. Such a route is the first part of the hash, before the ones of the dialogs
 * that are opened on the page, e.g. "view/12/+/!1".
 */
export interface PageRouteHandler {
    /** Whether a route is one of the page, e.g. "view/12". */
    match(route: string): boolean;
    /**
     * Shows what a route of the page says, or the page without one for an empty route, e.g. when the Back button of the
     * browser takes it out of the hash. It is not called for a change the page made itself, e.g. with a silent navigate.
     */
    handle(route: string): void;
}
/**
 * Contract for the legacy hash-based router.
 * Compat shim for the old `Router` / `Serenity.Router` singleton. The router synchronizes dialog open/close state
 * with the URL hash using `"/+/"` delimited segments and fires `handleroute` events on designated handlers.
 * [DEPRECATED] Hash-based dialog routing is legacy. Prefer explicit client-side routing or modern dialog state management. Kept for backward compatibility.
 */
export interface IClassicRouter {
    /** When `false`, all routing operations become no-ops. */
    enabled: boolean;
    /**
     * Navigates to a new hash, optionally attempting `history.back()` when the URL matches the previous one.
     * @param newHash - Hash string with or without leading `#`. Empty string clears the hash.
     * @param tryBack - When `true`, uses `history.back()` if the target matches {@link ClassicRouter.oldURL}.
     * @param silent - When `true`, suppresses the subsequent `hashchange` handling via {@link ignoreHashChange}.
     */
    navigate(newHash: string, tryBack?: boolean, silent?: boolean): void;
    /**
     * Replaces the current hash without adding a history entry (silent navigation).
     * @param newHash - Target hash (with or without `#`).
     * @param tryBack - When `true`, prefers `history.back()` if applicable.
     */
    replace(newHash: string, tryBack?: boolean): void;
    /**
     * Replaces only the last `"/+/"` segment of the current hash.
     * @param newHash - Replacement for the last segment; when empty/falsy the last segment is removed.
     * @param tryBack - When `true`, prefers `history.back()` if applicable.
     */
    replaceLast(newHash: string, tryBack?: boolean): void;
    /**
     * Registers a dialog open for hash tracking. The actual hash mutation is deferred until the dialog is confirmed open.
     * @param owner - Owner element that triggered the dialog (array-like collections use the first element).
     * @param element - Dialog content element whose `data-qroute` / `data-qprhash` attributes will be managed.
     * @param dialogHash - Factory returning the hash segment for this dialog (e.g., `"!a1"`).
     */
    dialog(owner: HTMLElement | ArrayLike<HTMLElement>, element: HTMLElement | ArrayLike<HTMLElement>, dialogHash: () => string): void;
    /** Regex used to heuristically detect whether a single hash segment might represent a dialog route (e.g., `new`, `edit/…`, `!…`). */
    mightBeRouteRegex: RegExp;
    /**
     * Resolves the current (or provided) hash by closing/opening dialogs and dispatching `handleroute`.
     * @param newHash - Hash to resolve; defaults to `getWindowLocation().hash` when omitted.
     * @returns A status string: `"disabled"` if the router is disabled, `"skipped"` if a recent anchor click looks like a non-route hash, `"shebang"` for `!` prefixed routes, `"missinghandler"` when a handler element cannot be found, or `"calledhandler"` when a `handleroute` event was dispatched.
     */
    resolve(newHash?: string): "disabled" | "skipped" | "shebang" | "missinghandler" | "calledhandler";
    /**
     * Temporarily ignores the next `hashchange` event(s).
     * @param expiration - Duration in milliseconds to ignore hash changes. Defaults to `1000`.
     */
    ignoreHashChange(expiration?: number): void;
    /** Removes all event listeners registered by the router and releases resources. */
    destroy(): void;
    /**
     * Registers a handler of the routes of a page that are not of dialogs, e.g. "view/12". They are kept before the
     * routes of the dialogs opened on the page, e.g. "view/12/+/!1", and work besides the `handleroute` event of the
     * `.route-handler` element, e.g. of an entity grid.
     * @param handler - The handler.
     * @returns A function that unregisters the handler.
     */
    registerPageRoute?(handler: PageRouteHandler): () => void;
}
/**
 * Legacy hash-based router that maps dialog stack to `"/+/"` delimited hash segments.
 * Compat shim for the old `Router` implementation. Listens to `hashchange`, dialog open/close, and anchor clicks to keep the URL in sync with visible dialogs and to dispatch `handleroute` events.
 * [DEPRECATED] Use explicit routing or state-driven dialog management. Kept solely for backward compatibility with legacy Serenity pages.
 */
export declare class ClassicRouter implements IClassicRouter {
    private oldURL;
    private resolving;
    private autoinc;
    private ignoreHashLock;
    private ignoreHashUntil;
    private hashAnchorClickValue;
    private hashAnchorClickTime;
    /** The hash of a change the router made itself, whose hashchange event is ignored, see {@link expectHash}. */
    private expectedHash;
    private pageRoutes;
    /** The route of the page in the hash, e.g. "view/12", or an empty string. */
    private pageRoute;
    enabled: boolean;
    private isEquivalentUrl;
    /** @inheritdoc */
    navigate(newHash: string, tryBack?: boolean, silent?: boolean): void;
    /**
     * Replaces the hash without adding an entry to the history, and without a hashchange event. When the entry was
     * added for a dialog that is closing, and the new hash is the one before it, it goes back to that entry instead,
     * so the dialog leaves no entry behind for the Back button.
     * @inheritdoc
     */
    replace(newHash: string, tryBack?: boolean): void;
    /**
     * Adds an entry with the hash to the history, e.g. for a dialog that is opened, without a hashchange event. The entry
     * keeps the hash before it, so {@link replace} goes back to it when the dialog closes.
     */
    private push;
    /** The URL of the page with a hash. */
    private urlOf;
    /** Ignores the hashchange event of a change to the hash that the router makes itself. */
    private expectHash;
    /** @inheritdoc */
    registerPageRoute(handler: PageRouteHandler): () => void;
    private findPageRoute;
    /** The route of a page in the first part of a hash, or an empty string. */
    private pageRouteOf;
    /** @inheritdoc */
    replaceLast(newHash: string, tryBack?: boolean): void;
    private isIgnoredDialog;
    /**
     * Whether a dialog is a static panel that the page opened by itself. As it can't be closed, it is a part of the page
     * and not a step of the history, whose Back button would close it and leave the page empty. One that is opened with a
     * route, e.g. for a record of a grid, is still a step.
     */
    private isPartOfPage;
    private isVisibleOrHiddenBy;
    private getVisibleOrHiddenByDialogs;
    private pendingDialogHash;
    private pendingDialogElement;
    private pendingDialogOwner;
    private pendingDialogPreHash;
    /** Whether an element is, or has, the dialog that `dialog` was called for last. */
    private isPendingDialog;
    private onDialogOpen;
    /** @inheritdoc */
    dialog(owner: HTMLElement | ArrayLike<HTMLElement>, element: HTMLElement | ArrayLike<HTMLElement>, dialogHash: () => string): void;
    private resolvingPreRoute;
    private resolveIndex;
    /** @inheritdoc */
    mightBeRouteRegex: RegExp;
    /** @inheritdoc */
    resolve(newHash?: string): "disabled" | "skipped" | "shebang" | "missinghandler" | "calledhandler";
    private hashChange;
    /** @inheritdoc */
    ignoreHashChange(expiration?: number): void;
    private routerOrder;
    private boundThis;
    private onDocumentDialogOpen;
    private onDocumentClick;
    private shouldTryBack;
    private closeHandler;
    constructor();
    /** @inheritdoc */
    destroy(): void;
}
/**
 * Singleton instance of the legacy hash router.
 * Compat shim for the global `Router` / `Serenity.Router`. Initialized at module load and wired to `hashchange` and dialog events.
 * [DEPRECATED] Prefer not to use hash-based dialog routing in new code. Kept for legacy pages that rely on `Router.resolve()` / `Router.navigate()`.
 */
export declare const Router: IClassicRouter;
/**
 * Legacy `ScriptData` namespace compat shim.
 * Wraps the modern `../base` script-data APIs (`getScriptData`, `setScriptData`, `ensureScriptDataSync`, etc.)
 * under the old `ScriptData` / `Serenity.ScriptData` surface. All members delegate to the new APIs.
 * [DEPRECATED] Prefer importing `getScriptData`, `setScriptData`, `ensureScriptDataSync`, `peekScriptData`, etc. directly from `@serenity-is/corelib`. Kept for backward compatibility.
 */
export declare namespace ScriptData {
    /** Alias for {@link canLoadScriptData}. @deprecated Use {@link canLoadScriptData} or `peekScriptData` / `getScriptDataHash` directly. */
    const canLoad: typeof canLoadScriptData;
    /** Alias for {@link ensureScriptDataSync}. [DEPRECATED] Use `ensureScriptDataSync` directly. */
    const ensure: typeof ensureScriptDataSync;
    /** Alias for {@link setScriptData}. @deprecated Use `setScriptData` directly. */
    const set: typeof setScriptData;
    /**
     * Binds a callback to the `scriptdatachange.<name>` document event.
     * @param name - Dynamic script name (event namespace suffix).
     * @param onChange - Callback invoked when script data for `name` changes.
     * @returns An unbind function that removes the listener and clears the callback, or `void` when `document` is unavailable.
     */
    function bindToChange(name: string, onChange: () => void): void | (() => void);
    /**
     * Synchronously reloads a dynamic script by clearing its cache and re-ensuring it.
     * @param name - Dynamic script name.
     * @param dynJS - When `true`, passed through to the underlying `ensure` call (legacy flag).
     * @returns The reloaded script data.
     * [DEPRECATED] Prefer `getScriptData(name, true)` or `getScriptDataAsync`. Kept for legacy callers.
     */
    function reload<TData = any>(name: string, dynJS?: boolean): TData;
    /**
     * Asynchronously reloads a dynamic script, bypassing the cache.
     * @param name - Dynamic script name.
     * @returns A promise resolving to the reloaded script data.
     * @deprecated Prefer `getScriptData(name, true)` directly.
     */
    function reloadAsync<TData = any>(name: string): Promise<TData>;
}
/**
 * Checks whether a dynamic script with the given name is available in the cache or is a registered script name.
 * Compat shim for the legacy `canLoadScriptData` global; delegates to `peekScriptData` and `getScriptDataHash`.
 * @param name - Dynamic script name (e.g., `"Lookup.Administration.User"`).
 * @returns `true` if the script is already cached or its hash is registered; otherwise `false`.
 * [DEPRECATED] Prefer `peekScriptData` / `getScriptDataHash` checks or `getScriptData` directly.
 */
export declare function canLoadScriptData(name: string): boolean;
/**
 * Synchronously retrieves a lookup by key.
 * Compat shim for `getLookup`; delegates to `ScriptData.ensure('Lookup.' + key)`.
 * [DEPRECATED] Prefer `getLookupAsync` or direct `getScriptData` usage. Kept for legacy synchronous callers.
 * @param key - Lookup key (e.g., `"Administration.User"`).
 * @returns The {@link Lookup} instance for the key.
 */
export declare function getLookup<TItem>(key: string): Lookup<TItem>;
/**
 * Synchronously reloads a lookup by key.
 * Compat shim for `reloadLookup`; delegates to `ScriptData.reload('Lookup.' + key)`.
 * @param key - Lookup key.
 * @returns The reloaded {@link Lookup} instance.
 * [DEPRECATED] Prefer `reloadLookupAsync` or `getScriptData(key, true)`.
 */
export declare function reloadLookup<TItem = any>(key: string): Lookup<TItem>;
/**
 * Synchronously retrieves column metadata for a row/form key.
 * Compat shim for `getColumns`; delegates to `getColumnsData(key).items`.
 * @param key - Columns key (usually a row or entity type name).
 * @returns The array of {@link PropertyItem} column definitions, or an empty array if not found.
 * [DEPRECATED] Prefer `getColumnsAsync` / `getColumnsScript` for async loading. Kept for legacy synchronous callers.
 */
export declare function getColumns(key: string): PropertyItem[];
/**
 * Asynchronously retrieves column metadata for a row/form key.
 * @deprecated Use {@link getColumnsScript}, whose `items` are the same.
 * Compat shim for `getColumnsAsync`; delegates to `getColumnsScript(key)`.
 * @param key - Columns key.
 * @returns A promise resolving to the array of {@link PropertyItem} column definitions.
 */
export declare function getColumnsAsync(key: string): Promise<PropertyItem[]>;
/**
 * Synchronously retrieves the full columns data object for a key.
 * Compat shim for `getColumnsData`; delegates to `ScriptData.ensure('Columns.' + key)`.
 * @param key - Columns key.
 * @returns The {@link PropertyItemsData} containing `items` and related metadata.
 * [DEPRECATED] Prefer `getColumnsDataAsync` / `getColumnsScript`.
 */
export declare function getColumnsData(key: string): PropertyItemsData;
/** Alias for {@link getColumnsScript}. Compat shim for `getColumnsDataAsync`. */
export declare const getColumnsDataAsync: typeof getColumnsScript;
/**
 * Synchronously retrieves form metadata for a key.
 * Compat shim for `getForm`; delegates to `getFormData(key).items`.
 * @param key - Form key (usually a form type name).
 * @returns The array of {@link PropertyItem} form field definitions, or an empty array if not found.
 * [DEPRECATED] Prefer `getFormAsync` / `getFormScript` for async loading.
 */
export declare function getForm(key: string): PropertyItem[];
/**
 * Asynchronously retrieves form metadata for a key.
 * Compat shim for `getFormAsync`; delegates to `getFormScript(key)`.
 * @param key - Form key.
 * @returns A promise resolving to the array of {@link PropertyItem} form field definitions.
 */
export declare function getFormAsync(key: string): Promise<PropertyItem[]>;
/**
 * Synchronously retrieves the full form data object for a key.
 * Compat shim for `getFormData`; delegates to `ScriptData.ensure('Form.' + key)`.
 * @param key - Form key.
 * @returns The {@link PropertyItemsData} containing `items` and related metadata.
 * [DEPRECATED] Prefer `getFormDataAsync` / `getFormScript`.
 */
export declare function getFormData(key: string): PropertyItemsData;
/** Alias for {@link getFormScript}. Compat shim for `getFormDataAsync`. */
export declare const getFormDataAsync: typeof getFormScript;
/**
 * Sets an equality filter value on a list request.
 * Compat shim for the legacy `setEquality` helper. Lazily initializes `request.EqualityFilter` if needed.
 * @param request - The {@link ListRequest} whose `EqualityFilter` map will be mutated.
 * @param field - Field name to set in the equality filter.
 * @param value - Value to assign for the field (any JSON-serializable value, or `null` to clear).
 * @deprecated Prefer setting `request.equalityFilter` / `EqualityFilter` directly or using modern list request builders. Kept for legacy compatibility.
 */
export declare function setEquality(request: ListRequest, field: string, value: any): void;
/**
 * Options for posting data to a Serenity service endpoint via a hidden form.
 * Compat shim for the legacy `PostToServiceOptions` type.
  */
export interface PostToServiceOptions {
    /** Absolute or app-relative URL to post to. When provided, takes precedence over {@link service}. Resolved via `resolveUrl`. */
    url?: string;
    /** Service identifier (e.g., `"Administration/User/List"`) resolved via `resolveServiceUrl` when {@link url} is not provided. */
    service?: string;
    /** Form `target` attribute (e.g., `"_blank"` or a frame name). When omitted the form posts in the current window. */
    target?: string;
    /** Request payload that will be JSON-stringified into a hidden `request` field. */
    request: any;
}
/**
 * Options for posting arbitrary parameters to a URL via a hidden form.
 * Compat shim for the legacy `PostToUrlOptions` type.
 * Prefer `fetch` or standard form handling. Kept for legacy file-export / report post flows.
 */
export interface PostToUrlOptions {
    /** Target URL to post to (app-relative or absolute). Resolved via `resolveUrl`. */
    url?: string;
    /** Form `target` attribute (e.g., `"_blank"`). */
    target?: string;
    /** Map of form field names to values; each entry becomes a hidden `<input>` in the posted form. */
    params: any;
}
/**
 * Posts a service request by creating and submitting a hidden form.
 * Compat shim for `postToService`. Resolves the URL from `options.url` or `options.service`, injects a CSRF token when same-origin, and auto-removes the form after submission.
 * @param options - Post options including service/url, request payload, and optional target.
 * [DEPRECATED] Prefer `serviceCall` / `fetch` with JSON. Kept for legacy file-download and export scenarios that require form POST.
 */
export declare function postToService(options: PostToServiceOptions): void;
/**
 * Posts arbitrary parameters to a URL by creating and submitting a hidden form.
 * Compat shim for `postToUrl`. Each key in `options.params` becomes a hidden input field.
 * @param options - Post options including target URL, params map, and optional target window/frame.
 * [DEPRECATED] Prefer `fetch` or programmatic form construction. Kept for legacy export / report flows.
 */
export declare function postToUrl(options: PostToUrlOptions): void;
/**
 * Determines whether a string ends with the specified suffix.
 * @deprecated Use {@link String.prototype.endsWith} directly — e.g. `s.endsWith(suffix)`.
 * @param s - The string to test.
 * @param suffix - The suffix to look for at the end of `s`.
 * @returns `true` if `s` ends with `suffix`; otherwise `false`.
 */
export declare function endsWith(s: string, suffix: string): boolean;
/**
 * Determines whether a string is `null`, `undefined`, or empty (`""`).
 * @deprecated Prefer a direct falsy check `!s` or `s == null || s.length === 0` over this shim.
 * @param s - The string to test; may be `null` or `undefined`.
 * @returns `true` if `s` is `null`/`undefined` or has zero length.
 */
export declare function isEmptyOrNull(s: string): boolean;
/**
 * Determines whether a string is `null`, `undefined`, empty, or whitespace-only.
 * @deprecated Prefer `!s?.trim()` over this shim.
 * @param s - The string to test; may be `null` or `undefined`.
 * @returns `true` if `s` is `null`/`undefined`, empty, or contains only whitespace.
 */
export declare function isTrimmedEmpty(s: string): boolean;
/**
 * Pads the string representation of `s` on the left to reach `len` characters.
 * @deprecated Use {@link String.prototype.padStart} directly — e.g. `String(s ?? "").padStart(len, ch)`.
 * @param s - The value to pad; `null`/`undefined` is treated as an empty string.
 * @param len - The desired total length after padding.
 * @param ch - The character to pad with. Defaults to a single space.
 * @returns The left-padded string; already-longer strings are returned unchanged.
 */
export declare function padLeft(s: string | number, len: number, ch?: string): any;
/**
 * Determines whether a string starts with the specified prefix.
 * @deprecated Use {@link String.prototype.startsWith} directly — e.g. `s.startsWith(prefix)`.
 * @param s - The string to test.
 * @param prefix - The prefix to look for at the start of `s`.
 * @returns `true` if `s` starts with `prefix`; otherwise `false`.
 */
export declare function startsWith(s: string, prefix: string): boolean;
/**
 * Collapses a string to a single line by replacing CR/LF and LF with spaces and trimming the result.
 * @param str - The input string; `null`/`undefined` is treated as an empty string.
 * @returns The single-line, trimmed string.
 */
export declare function toSingleLine(str: string): string;
/**
 * Removes trailing whitespace from a string.
 * @deprecated Use {@link String.prototype.trimEnd} / `trimRight` directly.
 * @param s - The input string; `null`/`undefined` yields `""`.
 * @returns The string without trailing whitespace.
 */
export declare const trimEnd: (s: string) => any;
/**
 * Removes leading whitespace from a string.
 * @deprecated Use {@link String.prototype.trimStart} / `trimLeft` directly.
 * @param s - The input string; `null`/`undefined` yields `""`.
 * @returns The string without leading whitespace.
 */
export declare const trimStart: (s: string) => any;
/**
 * Removes leading and trailing whitespace from a string.
 * @deprecated Use {@link String.prototype.trim} directly — this shim exists only for legacy `trim` call sites.
 * @param s - The input string; `null`/`undefined` yields `undefined` (optional-chain semantics).
 * @returns The trimmed string, or `undefined` if `s` is `null`/`undefined`.
 */
export declare function trim(s: string): string;
/**
 * Trims leading and trailing whitespace, coercing `null`/`undefined` to an empty string.
 * @param s - The input string; `null`/`undefined` is treated as `""`.
 * @returns The trimmed string, or `""` if the input is `null`/`undefined`.
 */
export declare function trimToEmpty(s: string): string;
/**
 * Trims leading and trailing whitespace, returning `null` for empty or whitespace-only results.
 * @param s - The input string; `null`/`undefined` yields `null` directly.
 * @returns The trimmed string, or `null` if the input is `null`/`undefined` or trims to `""`.
 */
export declare function trimToNull(s: string): string;
/**
 * Replaces all occurrences of `find` in `str` with `replace`.
 * @deprecated Prefer {@link String.prototype.replaceAll} when targeting modern runtimes; this shim falls back to `split/join`.
 * @param str - The source string; `null`/`undefined` is treated as `""`.
 * @param find - The substring to search for. Must be a non-empty string.
 * @param replace - The replacement string.
 * @returns A new string with all occurrences replaced.
 */
export declare function replaceAll(str: string, find: string, replace: string): string;
/**
 * Left-pads the decimal representation of `n` with `"0"` to reach `len` characters.
 * @param n - The number to format; `null`/`undefined` yields `""`.
 * @param len - The desired total length of the resulting string.
 * @returns The zero-padded string.
 */
export declare function zeroPad(n: number, len: number): string;
/**
 * A plain-object dictionary mapping string keys to values of type `TItem`.
 * @deprecated Prefer {@link Record}`<string, TItem>` or {@link Map}`<string, TItem>` over this legacy alias.
 * @typeParam TItem - The type of each dictionary value.
 */
export type Dictionary<TItem> = {
    [key: string]: TItem;
};
/**
 * Returns the first argument if it is not `null`/`undefined`, otherwise the second argument.
 * @deprecated Use the nullish-coalescing operator `??` directly — e.g. `a ?? b`.
 * @param a - The preferred value; returned when it is not `null`/`undefined`.
 * @param b - The fallback value returned when `a` is `null`/`undefined`.
 * @returns `a` if `a != null`, otherwise `b`.
 */
export declare function coalesce(a: any, b: any): any;
/**
 * Determines whether a value is neither `null` nor `undefined`.
 * @deprecated Use `a != null` (or `a !== null && a !== undefined`) directly.
 * @param a - The value to test.
 * @returns `true` if `a` is not `null` and not `undefined`.
 */
export declare function isValue(a: any): boolean;
/**
 * Shallow-copies properties from `b` onto `a`, mutating `a` — equivalent to `Object.assign(a, b)`.
 * @deprecated Use {@link Object.assign} directly.
 * @typeParam T - The common object type.
 * @param a - The target object to extend (mutated and returned).
 * @param b - The source object whose own properties are copied onto `a`.
 * @returns The mutated target object `a`.
 */
export declare function extend<T = any>(a: T, b: T): T;
/**
 * Returns the current local date with the time component zeroed to midnight.
 * @returns A `Date` representing today at 00:00:00 in the local time zone.
 */
export declare let today: () => Date;
/**
 * Deep clones an object or value.
 * @param a The value to clone.
 * @returns A deep clone of the input value.
 */
export declare function deepClone<T = any>(a: T): T;
/**
 * Describes a single type member collected via the legacy {@link addTypeMember} / option-decorator mechanism.
 * Preserved for backward compatibility; prefer {@link Symbol.metadata} / `Symbol.typeInfo` where possible.
 */
export interface TypeMember {
    /** Member name (field or property name). */
    name: string;
    /** Bitmask indicating the member kind (field vs. property). */
    kind: TypeMemberKind;
    /** Optional attribute/metadata objects attached to the member. */
    attr?: any[];
    /** Optional getter method name for property members. */
    getter?: string;
    /** Optional setter method name for property members. */
    setter?: string;
}
/**
 * Bitmask discriminating type-member kinds stored in {@link TypeMember.kind}.
 * Values are powers of two so they can be combined and filtered with bitwise operators.
 */
export declare enum TypeMemberKind {
    /** A plain field member. */
    field = 4,
    /** A property member (with optional getter/setter). */
    property = 16
}
/** Gets type members including inherited ones. Optionally filters by member kinds.
 * @param type The type to get members for.
 * @param memberKinds Optional bitmask of TypeMemberKind to filter by.
 * @returns An array of TypeMember objects.
 * @remarks The members should be registered using addTypeMember function or option decorator.
 */
export declare function getTypeMembers(type: any, memberKinds?: TypeMemberKind): TypeMember[];
/**
 * Adds a new member to a type or updates an existing member.
 * @param type The type to add the member to.
 * @param member The member information to add.
 * @returns The added or updated member.
 */
export declare function addTypeMember(type: any, member: TypeMember): TypeMember;
/**
 * Gets all registered types.
 * @deprecated Use the registry of what you look for, e.g. `EditorTypeRegistry` or `DialogTypeRegistry`.
 * @returns All registered types.
 */
export declare function getTypes(): any[];
/**
 * Removes all own enumerable properties from the given object.
 * @param d - The dictionary/object to clear. All own properties are deleted in place.
 */
export declare function clearKeys(d: any): void;
/**
 * Identity helper that preserves a property key's type, useful for type-safe `keyof` references.
 * @typeParam T - The type whose key is being referenced.
 * @param prop - A key of `T`.
 * @returns The same key, typed as `keyof T`.
 */
export declare function keyOf<T>(prop: keyof T): keyof T;
/**
 * Casts `instance` to `type`, throwing if the instance is not assignable to the target type.
 * @param instance - The value to cast; `null`/`undefined` is returned as-is.
 * @param type - The target {@link Type} to assert.
 * @returns `instance` typed as the target, if the runtime check passes.
 * @throws Error string when `instance` is not an instance of `type`.
 */
export declare function cast(instance: any, type: Type): any;
/**
 * Attempts to cast `instance` to `type`, returning `null` on failure instead of throwing.
 * @param instance - The value to cast.
 * @param type - The target {@link Type} to test against.
 * @returns `instance` if it is an instance of `type`; otherwise `null`.
 */
export declare function safeCast(instance: any, type: Type): any;
/**
 * Abort handler that disables further validation submission for the given validator.
 * Clears `settings.abortHandler` and replaces `settings.submitHandler` with a no-op that returns `false`.
 * Intended for use as `ValidatorOptions.abortHandler` during async form submission flows.
 * @param validator - The {@link Validator} instance whose settings should be reset to abort state.
 */
export declare function validatorAbortHandler(validator: Validator): void;
/**
 * Merges caller-supplied {@link ValidatorOptions} with Serenity's default validation behaviour.
 * Default handlers include: generic `errorPlacement` that targets `data-vx-id` / `.field` containers,
 * a `submitHandler` that prevents native submit, an `invalidHandler` that shows {@link FormValidationTexts.InvalidFormMessage},
 * expands collapsed categories/tabs and shows a tooltip on the first error, and a `success` handler that marks labels as `checked`.
 * Caller options override the defaults via `Object.assign`.
 * @param options - Optional overrides to merge on top of the defaults.
 * @returns A new {@link ValidatorOptions} object with defaults applied.
 */
export declare function validateOptions(options?: ValidatorOptions): ValidatorOptions;
/**
 * Legacy helper namespace for imperative form-validation flows.
 * Wraps the underlying {@link Validator} to provide `asyncSubmit` / `submit` patterns
 * that were used by Serenity dialogs before promise-based service calls became standard.
 */
export declare namespace ValidationHelper {
    /**
     * Initiates an asynchronous submit flow: validates the form (if `validateBeforeSave` allows),
     * then triggers a `submit` event so the validator's `submitHandler` invokes `submitHandler`.
     * Sets `abortHandler` to allow cancellation via {@link validatorAbortHandler}.
     * @param form - The form element or array-like wrapper containing the form.
     * @param validateBeforeSave - Optional pre-validation callback; when it returns `false` the submit is cancelled.
     * @param submitHandler - Callback invoked by the validator's `submitHandler` after validation passes.
     * @returns `true` if the submit was initiated; `false` if aborted or pre-validation failed.
     */
    function asyncSubmit(form: ArrayLike<HTMLElement> | HTMLElement, validateBeforeSave: () => boolean, submitHandler: () => void): boolean;
    /**
     * Synchronously validates the form and, if valid, invokes `submitHandler` directly.
     * Unlike {@link ValidationHelper.asyncSubmit}, this path calls `validator.form()` inline
     * instead of triggering a `submit` event.
     * @param form - The form element or array-like wrapper containing the form.
     * @param validateBeforeSave - Optional pre-validation callback; when it returns `false` the submit is cancelled.
     * @param submitHandler - Callback invoked when the form is valid.
     * @returns `true` if validation passed and `submitHandler` was invoked; `false` otherwise.
     */
    function submit(form: ArrayLike<HTMLElement> | HTMLElement, validateBeforeSave: () => boolean, submitHandler: () => void): boolean;
    /**
     * Gets the {@link Validator} instance associated with the given element.
     * @param elem - The form/element (or array-like wrapper) to look up the validator for.
     * @returns The existing {@link Validator} instance, or `null`/`undefined` if none is attached.
     */
    function getValidator(elem: ArrayLike<HTMLElement> | HTMLElement): Validator;
    /**
     * Validates a single element using its associated {@link Validator}.
     * No-ops if no validator is attached to the element's form.
     * @param elem - The element (or array-like wrapper) to validate.
     */
    function validateElement(elem: ArrayLike<HTMLElement> | HTMLElement): void;
}
/**
 * Applies legacy jQuery compatibility patches to the globally registered jQuery instance.
 *
 * Patches applied (when applicable):
 * - **jQuery UI Dialog fixes** — allows interaction with overlays such as dropdowns,
 *   datepickers, Select2, CKEditor and modals; suppresses tabbable focusing in mobile
 *   view; injects a FontAwesome close icon into the title bar.
 * - **cleanData patch** — invokes {@link invokeDisposingListeners} and any `disposing`
 *   event handlers before the original `$.cleanData`, also for the comments and texts that
 *   jQuery removes with `remove`, `empty` and `html`, then polyfills `$.toJSON` /
 *   `$.parseJSON` when missing.
 * - **CSRF token hook** — registers a global `beforeSend` via `$.ajaxSetup` that
 *   attaches the `CSRF-TOKEN` cookie as `X-CSRF-TOKEN` on same-origin requests.
 *
 * This is a compatibility shim for legacy pages that still load jQuery / jQuery UI.
 * New code should avoid a jQuery dependency.
 * @returns `true` if a jQuery instance was found and patches were applied; `false` if no jQuery is registered.
 */
export declare function jQueryPatch(): boolean;
/**
 * Type token for widgets/editors that expose a boolean value.
 * Implement {@link IBooleanValue.get_value} / {@link IBooleanValue.set_value} and register with the interface type system.
 */
export declare abstract class IBooleanValue {
    static [Symbol.typeInfo]: InterfaceTypeInfo<"Serenity.">;
}
export interface IBooleanValue {
    /** Gets the current boolean value. @returns Current value. */
    get_value(): boolean;
    /** Sets the boolean value. @param value - New value to assign. */
    set_value(value: boolean): void;
}
/**
 * Type token for dialog widgets. Implemented by dialogs that can be opened as modal or panel.
 */
export declare abstract class IDialog {
    static [Symbol.typeInfo]: InterfaceTypeInfo<"Serenity.">;
}
export interface IDialog {
    /**
     * Opens the dialog.
     * @param asPanel - When true, opens as an in-page panel instead of a modal dialog.
     */
    dialogOpen(asPanel?: boolean): void;
}
/**
 * Type token for editors that expose a numeric (double) value.
 */
export declare abstract class IDoubleValue {
    static [Symbol.typeInfo]: InterfaceTypeInfo<"Serenity.">;
}
export interface IDoubleValue {
    /** Gets the current numeric value. @returns Current value (number or null/undefined). */
    get_value(): any;
    /** Sets the numeric value. @param value - New value to assign. */
    set_value(value: any): void;
}
/**
 * Type token for dialogs that can load an entity by id or instance.
 */
export declare abstract class IEditDialog {
    static [Symbol.typeInfo]: InterfaceTypeInfo<"Serenity.">;
}
export interface IEditDialog {
    /**
     * Loads an entity into the dialog.
     * @param entityOrId - Entity instance or primary key value.
     * @param done - Callback invoked after successful load.
     * @param fail - Optional callback invoked on failure. @param p1 - Error details.
     * @returns Promise-like for the retrieve response.
     */
    load(entityOrId: any, done: () => void, fail?: (p1: any) => void): PromiseLike<RetrieveResponse<any>>;
}
/**
 * Type token for editors that can write their value into a target object.
 */
export declare abstract class IGetEditValue {
    static [Symbol.typeInfo]: InterfaceTypeInfo<"Serenity.">;
}
export interface IGetEditValue {
    /**
     * Writes the editor value into the target object.
     * @param property - Property metadata for the field.
     * @param target - Object to populate.
     */
    getEditValue(property: PropertyItem, target: any): void;
}
/**
 * Type token for widgets that support read-only mode.
 */
export declare abstract class IReadOnly {
    static [Symbol.typeInfo]: InterfaceTypeInfo<"Serenity.">;
}
export interface IReadOnly {
    /** Gets whether the widget is read-only. @returns True if read-only. */
    get_readOnly(): boolean;
    /** Sets read-only state. @param value - True to make read-only, false to make editable. */
    set_readOnly(value: boolean): void;
}
/**
 * Type token for editors that can be populated from a source object.
 */
export declare abstract class ISetEditValue {
    static [Symbol.typeInfo]: InterfaceTypeInfo<"Serenity.">;
}
export interface ISetEditValue {
    /**
     * Populates the editor from a source object.
     * @param source - Object containing property values.
     * @param property - Property metadata for the field.
     */
    setEditValue(source: any, property: PropertyItem): void;
}
/**
 * Type token for editors that expose a string value.
 */
export declare abstract class IStringValue {
    static [Symbol.typeInfo]: InterfaceTypeInfo<"Serenity.">;
}
export interface IStringValue {
    /** Gets the current string value. @returns Current value. */
    get_value(): string;
    /** Sets the string value. @param value - New value to assign. */
    set_value(value: string): void;
}
/**
 * Type token for editors that support a required-field flag.
 */
export declare abstract class IValidateRequired {
    static [Symbol.typeInfo]: InterfaceTypeInfo<"Serenity.">;
}
export interface IValidateRequired {
    /** Gets whether a value is required. @returns True if required. */
    get_required(): boolean;
    /** Sets whether a value is required. @param value - True to require a value. */
    set_required(value: boolean): void;
}
/** Contract for group/total aggregators (avg/min/max/sum etc.). */
export interface IAggregator {
    /** Initializes state before a new group is processed. */
    init(): void;
    /** Accumulates a single item into the aggregator state. @param item - Row item. */
    accumulate(item: any): void;
    /** Writes computed totals into the group totals object. @param totals - Totals container keyed by aggregateKey. */
    storeResult(totals: IGroupTotals): void;
}
/** Built-in aggregator implementations. */
export declare namespace Aggregators {
    /** Average of a numeric field (ignores non-numeric / empty values). */
    class Avg implements IAggregator {
        readonly field: string;
        /** Number of items processed. */
        count: number;
        /** Number of non-null numeric values. */
        nonNullCount: number;
        /** Running sum of valid values. */
        sum: number;
        /**
         * Creates a new average aggregator.
         * @param field - The field to average.
         */
        constructor(field: string);
        /** Initializes the aggregator state for a new group by resetting the item count, non-null count, and running sum to zero so the next group starts from a clean state. @inheritdoc */
        init(): void;
        /** Accumulates a single row item into the running average state for the configured field. @param item - Row item to accumulate; the configured field value is parsed as a number when valid. @inheritdoc */
        accumulate(item: any): void;
        /** Stores the computed average into the group totals container for the configured field. @param groupTotals - Totals container to write the computed average into, keyed by field name. @inheritdoc */
        storeResult(groupTotals: IGroupTotals): void;
        /** Summary type for this aggregator. */
        static readonly summaryType = SummaryType.Avg;
        /** Key used to store/lookup this aggregator in totals. */
        static readonly aggregateKey = "avg";
        /** Localized display name for this aggregator. */
        static get displayName(): string;
    }
    /** Weighted average given a value field and a weight field. */
    class WeightedAvg implements IAggregator {
        readonly field: string;
        readonly weightedField: string;
        /** Weighted sum of values. */
        sum: number;
        /** Sum of weights. */
        weightedSum: number;
        /**
         * Creates a new weighted average aggregator.
         * @param field - The value field name.
         * @param weightedField - The weight field name.
         */
        constructor(field: string, weightedField: string);
        /** Initializes the weighted average aggregator state for a new group by resetting the weighted value sum and total weight to zero for the next group's calculation. @inheritdoc */
        init(): void;
        /** Accumulates a single row item into the weighted average state using the value and weight fields. @param item - Row item to accumulate; both value and weight fields must contain valid numeric values. @inheritdoc */
        accumulate(item: any): void;
        /** Stores the computed weighted average into the group totals container for the configured field. @param groupTotals - Totals container to write the computed weighted average into, keyed by field name. @inheritdoc */
        storeResult(groupTotals: any): void;
        /**
         * Checks if a value is valid for aggregation.
         * @param val - The value to check.
         * @returns True if valid.
         */
        static isValid(val: any): boolean;
        /** Key used to store/lookup this aggregator in totals. */
        static readonly aggregateKey = "weightedAvg";
        /** Localized display name for this aggregator. */
        static get displayName(): string;
    }
    /** Minimum of a field. */
    class Min implements IAggregator {
        /** The field to aggregate. */
        readonly field: string;
        /** Current minimum value. */
        min: any;
        /** What the current value is compared by. */
        private key;
        /**
         * Creates a new minimum aggregator.
         * @param field - The field to aggregate.
         */
        constructor(field: string);
        /** Initializes the minimum aggregator state for a new group by resetting the tracked minimum value to null so the next group can determine its own minimum. @inheritdoc */
        init(): void;
        /** Accumulates a single row item by updating the tracked minimum when the field value is smaller. @param item - Row item to accumulate; numeric field values are compared against the current minimum. @inheritdoc */
        accumulate(item: any): void;
        /** Stores the computed minimum value into the group totals container for the configured field. @param groupTotals - Totals container to write the computed minimum into, keyed by field name. @inheritdoc */
        storeResult(groupTotals: any): void;
        /** Summary type for this aggregator. */
        static readonly summaryType = SummaryType.Min;
        /** Key used to store/lookup this aggregator in totals. */
        static readonly aggregateKey = "min";
        /** Localized display name for this aggregator. */
        static get displayName(): string;
    }
    /** Maximum of a field. */
    class Max implements IAggregator {
        readonly field: string;
        /** Current maximum value. */
        max: any;
        /** What the current value is compared by. */
        private key;
        /**
         * Creates a new maximum aggregator.
         * @param field - The field to aggregate.
         */
        constructor(field: string);
        /** Initializes the maximum aggregator state for a new group by resetting the tracked maximum value to null so the next group can determine its own maximum. @inheritdoc */
        init(): void;
        /** Accumulates a single row item by updating the tracked maximum when the field value is larger. @param item - Row item to accumulate; numeric field values are compared against the current maximum. @inheritdoc */
        accumulate(item: any): void;
        /** Stores the computed maximum value into the group totals container for the configured field. @param groupTotals - Totals container to write the computed maximum into, keyed by field name. @inheritdoc */
        storeResult(groupTotals: any): void;
        /** Summary type for this aggregator. */
        static readonly summaryType = SummaryType.Max;
        /** Key used to store/lookup this aggregator in totals. */
        static readonly aggregateKey = "max";
        /** Localized display name for this aggregator. */
        static get displayName(): string;
    }
    /** Sum of a numeric field. */
    class Sum implements IAggregator {
        /** The field to aggregate. */
        readonly field: string;
        /** Running sum of valid values. */
        sum: number;
        /**
         * Creates a new sum aggregator.
         * @param field - The field to aggregate.
         */
        constructor(field: string);
        /** Initializes the sum aggregator state for a new group by resetting the running sum to zero so aggregation starts fresh for the next group. @inheritdoc */
        init(): void;
        /** Accumulates a single row item into the running sum for the configured field. @param item - Row item to accumulate; the configured field value is parsed as a number when valid. @inheritdoc */
        accumulate(item: any): void;
        /** Stores the computed sum into the group totals container for the configured field. @param groupTotals - Totals container to write the computed sum into, keyed by field name. @inheritdoc */
        storeResult(groupTotals: any): void;
        /** Summary type for this aggregator. */
        static readonly summaryType = SummaryType.Sum;
        /** Key used to store/lookup this aggregator in totals. */
        static readonly aggregateKey = "sum";
        /** Localized display name for this aggregator. */
        static get displayName(): string;
    }
}
/**
 * Constructor interface for aggregator classes.
 */
export interface IAggregatorConstructor {
    /** Creates a new aggregator instance. @param field - The field to aggregate. */
    new (field: string, ...args: any[]): IAggregator;
    /**
     * A unique key for the aggregator (like 'sum', 'avg', etc.). This is also used in the totals object
     * as a property key to store the results of this aggregator.
     */
    aggregateKey: string;
    /**
     * A user-friendly display name for the aggregator (like "Sum", "Average", etc.)
     */
    displayName?: string;
    /**
     * Corresponding SummaryType enum value (like SummaryType.Sum, SummaryType.Avg, etc.),
     * if any.
     */
    summaryType?: SummaryType;
}
/** Registry for aggregator types by key and SummaryType. */
export declare namespace AggregatorTypeRegistry {
    /**
     * Registers a new aggregator class.
     * @param cls The aggregator class to register
     */
    function register(cls: IAggregatorConstructor): void;
    /**
     * Resets the registry by clearing all registered aggregators and re-registering the standard ones.
     */
    function reset(): void;
    /**
     * Tries to get an aggregator constructor by its SummaryType or unique key.
     * @param aggKey The SummaryType enum value or the unique key of the aggregator (like 'sum', 'avg', etc.)
     * @returns The corresponding aggregator constructor, or undefined if not found.
     */
    function tryGet(aggKey: string | SummaryType): IAggregatorConstructor | undefined;
}
declare module "@serenity-is/sleekgrid" {
    interface Column<TItem = any> {
        summaryType?: SummaryType | string;
    }
}
/** Formatting helpers for aggregate / group-totals rows. */
export declare namespace AggregateFormatting {
    /**
     * Formats the value of an aggregate, e.g. a total, as the cells of a totals row show it, so that a text
     * like the totals of a pager uses the same formatting. It uses the formatter of the column, and falls
     * back to a number formatted by its display format.
     * @param column - The column the aggregate belongs to.
     * @param value - The value of the aggregate for that column.
     * @param ctx - The formatter context to take the grid, escaping and sanitizer from, when available.
     * @returns The formatted value, which may be markup when the column formatter returns an element.
     */
    function formatAggregateValue(column: Column, value: any, ctx?: Partial<FormatterContext>): FormatterResult;
    /**
     * Creates an element that shows the value of an aggregate, formatted as the cells of a totals row show
     * it, e.g. to put it in the content a pager shows next to its controls. Use {@link formatAggregateValue}
     * when the formatted value goes into a node of your own.
     * @param column - The column the aggregate belongs to.
     * @param value - The value of the aggregate for that column.
     * @param ctx - The formatter context to take the grid, escaping and sanitizer from, when available.
     * @returns An element with the formatted value.
     */
    function createAggregateValueNode(column: Column, value: any, ctx?: Partial<FormatterContext>): HTMLElement;
    /**
     * Formats a group totals cell (aggregate badge/value) based on the column's summaryType.
     * @param ctx - Formatter context containing group totals item and column.
     * @returns Rendered aggregate markup or empty string.
     */
    function groupTotalsFormat(ctx: FormatterContext<IGroupTotals>): FormatterResult;
    /**
     * Call this method to ensure that `gridDefaults.groupTotalsFormat` is set to `AggregateFormatting.groupTotalsFormat`.
     * It only sets it when it is not already set to some value. This is normally called by `RemoteView` constructor.
     */
    function initGridDefaults(): void;
}
/** Formatter function type that maps a formatter context to a result. @typeParam TItem - Row item type. */
export type Format<TItem = any> = (ctx: FormatterContext<TItem>) => FormatterResult;
declare module "@serenity-is/sleekgrid" {
    interface Column<TItem = any> {
        /** Fields that this column depends on for its formatting or values */
        referencedFields?: string[];
        /** Source PropertyItem from which this column was created */
        sourceItem?: PropertyItem;
        /** If false, the hide column action will be hidden for this column (column picker / via menu) */
        togglable?: boolean;
        /** If false, the move column actions will be hidden for this column (column picker / via menu) */
        movable?: boolean;
    }
}
/** Legacy formatter contract. Prefer {@link Format}. */
export interface Formatter {
    /** Formats a cell value. @param ctx - Formatter context with item/column/value/grid. @returns Formatted result. */
    format(ctx: FormatterContext): FormatterResult;
}
/** Configuration for a single grouping level. */
export interface GroupInfo<TItem> {
    /** Field name or getter for the group value. */
    getter?: string | ((item: TItem) => any);
    /** True if `getter` is a function. */
    getterIsAFn?: boolean;
    /**
     * Formats the group header. Note: group value is in `ctx.item.value`, not `ctx.value`.
     * @param ctx - Formatter context for the group row.
     * @returns Formatter result.
     */
    format?: (ctx: FormatterContext<Group<TItem>>) => FormatterResult;
    /** @deprecated Use `format` instead. @param group - Group object. @returns Formatted group title. */
    formatter?: (group: Group<TItem>) => string;
    /** Comparator for group ordering. @param a - First group. @param b - Second group. @returns Negative / zero / positive. */
    comparer?: (a: Group<TItem>, b: Group<TItem>) => number;
    /** Aggregators applied to this group level. */
    aggregators?: IAggregator[];
    /** Whether to aggregate child groups as well. */
    aggregateChildGroups?: boolean;
    /** Whether collapsed groups still show aggregates. */
    aggregateCollapsed?: boolean;
    /** Whether empty groups still show aggregates. */
    aggregateEmpty?: boolean;
    /** True if groups start collapsed. */
    collapsed?: boolean;
    /**
     * Where the totals of a group of this level are shown, e.g. the aggregates of the summary columns:
     * on a row of their own (`true`), on the row of the group itself (`"groupheader"`), or not at all
     * (`false`). Defaults to `true`.
     */
    displayTotalsRow?: boolean | "groupheader";
    /** True to calculate totals lazily. */
    lazyTotalsCalculation?: boolean;
    /** Predefined group values to ensure groups exist even without data. */
    predefinedValues?: any[];
}
/** Options for the slick pager control. */
export interface PagerOptions {
    /** Data view instance. */
    view?: any;
    /**
     * The grid that shows the rows of the view. It is given to a view that loads its rows as the grid is
     * scrolled, see {@link IGridBoundView.bindToGrid}.
     */
    grid?: ISleekGrid;
    /**
     * Gets the content the pager shows before its controls, e.g. the totals of the page and of all the rows.
     * It is called on every update, so it can follow the rows, and it is not shown when it returns nothing.
     * A string is shown as text, so anything with markup is returned as an element or a fragment instead.
     * The content is only rendered again when what it returns changes, so a function that builds a new
     * element on every call renders on every update too.
     * Default is what the view gives, see {@link IRemoteView.getPagingInfoText}.
     */
    getInfoText?: (info: PagingInfo) => RenderableContent;
    /** Whether to show rows-per-page selector. Default is true, but false for a view that shows a range of its rows, e.g. an infinite scroll view, whose number of rows is set by the developer. */
    showRowsPerPage?: boolean;
    /**
     * Whether to show the buttons that go to the first and last pages, which most pagers leave out, as
     * the page box takes a number anyway. Shift+click on the previous and next buttons goes to the first and last
     * pages instead, while they are left out. Default is `SlickPager.defaults.showFirstLast`, which is false.
     */
    showFirstLast?: boolean;
    /** Whether to show a reload button. Default is true, even when the grid has a refresh button of its own. */
    showReload?: boolean;
    /** Current rows per page. */
    rowsPerPage?: number;
    /** Choices for rows-per-page selector. */
    rowsPerPageOptions?: number[];
    /**
     * Whether to page without the total number of the rows: no last page button, no total of the pages, and a next page button
     * that is only enabled while there are more rows. Default is the setting of the view, see {@link RemoteViewOptions.indeterminatePaging}.
     */
    indeterminatePaging?: boolean;
    /** Callback when page changes. @param newPage - New page index (1-based). */
    onChangePage?: (newPage: number) => void;
    /** Callback when rows-per-page changes. @param n - New rows-per-page value. */
    onRowsPerPageChange?: (n: number) => void;
}
/** Aggregator configuration for view-level summaries. */
export interface SummaryOptions {
    /** Aggregators used for grand totals. */
    aggregators: IAggregator[];
}
/** Paging state for a remote/slick data view. */
export interface PagingOptions {
    /** Rows per page. */
    rowsPerPage?: number;
    /** Current page (1-based). */
    page?: number;
}
/**
 * Arguments for RemoteView data events.
 */
export interface ArgsRemoteView {
    /** The data view that raised the event. */
    dataView: IRemoteView;
}
/**
 * Arguments for group expand/collapse events.
 */
export interface ArgsGroupToggle extends ArgsRemoteView {
    /** The grouping key of the toggled group. */
    groupingKey: string;
    /** The grouping level of the toggled group (0-based). */
    level: number;
}
/**
 * Arguments for paging info changed events.
 */
export interface ArgsPagingInfo extends ArgsRemoteView {
    /** The current paging information. */
    pagingInfo: PagingInfo;
}
/**
 * Arguments for row count changed events.
 */
export interface ArgsRowCountChanged extends ArgsRemoteView {
    /** Previous row count. */
    previous: number;
    /** Current row count. */
    current: number;
}
/**
 * Arguments for rows changed events.
 */
export interface ArgsRowsChanged extends ArgsRemoteView {
    /** Indices of the rows that changed. */
    rows: number[];
}
/**
 * Arguments for rows or row-count changed events.
 */
export interface ArgsRowsOrCountChanged extends ArgsRemoteView {
    /** Indices of the rows that changed. */
    rowsDiff: number[];
    /** Previous row count before the change. */
    previousRowCount: number;
    /** Current row count after the change. */
    currentRowCount: number;
    /** Whether the row count changed. */
    rowCountChanged: boolean;
    /** Whether any rows changed. */
    rowsChanged: boolean;
}
/**
 * Arguments for the recalc rows event.
 */
export interface ArgsRecalcRows extends ArgsRemoteView {
    /** Rows before recalculation. */
    oldRows: any[];
    /** Rows after recalculation. */
    newRows: any[];
}
/**
 * A row that a handler of {@link RemoteView.onRecalcRows} adds to the rows of a view, e.g. the details of an
 * expanded record under its row. It is not a record: it has no id, no stripe, and is left out of the items.
 * The view compares such rows by reference, so a handler that returns the same object for a row that did
 * not change keeps the grid from rendering it again.
 */
export interface ICustomViewRow {
    /** Marks the row as one that is not a record, like the group and totals rows. */
    __nonDataRow: true;
    /** Marks the row as a custom one, which is not a group or a totals row either. */
    __customViewRow: true;
    /** Returns the metadata of the row, e.g. its css classes, column spans and format, instead of the one of the view. */
    getItemMetadata?(row: number): ItemMetadata;
}
/** Whether a row of a view is a custom row, see {@link ICustomViewRow}. */
export declare function isCustomViewRow(row: any): row is ICustomViewRow;
/**
 * A data view that supports remote data loading, sorting, filtering, grouping, and paging.
 * Extends the functionality of SleekGrid's DataView with server-side data operations.
 */
export declare class RemoteView<TItem = any> implements IRemoteView<TItem> {
    private contentType;
    private dataType;
    private errormsg;
    private errorMessage;
    private filter;
    private filterCache;
    private filteredItems;
    private grandAggregators;
    private grandTotals;
    /**
     * The aggregates that were asked from the server with the last request, which the server totals are for. It is null when the
     * view hasn't asked, e.g. before the first request, or when it is not asking.
     */
    private sent;
    /** The sort of the last request, which is null before the first one. */
    private sentSort;
    /** The aggregates the server calculated from all the rows of the last response, if it did. */
    private serverTotals;
    private groupingInfos;
    private groupItemMetadataProvider;
    private groups;
    private idProperty;
    private idxById;
    private itemMetadataCallback?;
    private items;
    /**
     * Whether the first cell of the data rows inside a group is indented, see
     * {@link RemoteViewOptions.indentDataRows}. It is passed to the group item metadata
     * provider the view creates, leaving it undefined keeps the provider defaults.
     */
    private indentDataRows;
    /**
     * Where the totals of a group are shown when its grouping doesn't say, see
     * {@link RemoteViewOptions.displayTotalsRow}.
     */
    private displayTotalsRow;
    private loading;
    private localSort;
    private method;
    /** The page of the rows of the view, which a view that doesn't page by them, e.g. one appending the rows, keeps as 1. */
    protected page: number;
    private populateCalls;
    private populateLocks;
    private prevRefreshHints;
    private refreshHints;
    private rows;
    /** Stripes of the rows while grouping (see {@link getRowStripe}), null when rows are striped by index. */
    private rowStripes;
    private rowsById;
    private rowsPerPage;
    private actualRowsPerPage;
    private sortAsc;
    private sortComparer;
    private suspend;
    private destroyed;
    private toggledGroupsByLevel;
    /** The total number of the rows, or the number of the ones known so far when paging is indeterminate. */
    protected totalCount: number;
    private totalRows;
    private updated;
    /** Additional parameters to send with service requests. */
    params: Record<string, any>;
    /**
     * Whether to ask the server to calculate the aggregates of the summary options, e.g. the totals of the grid footer, from all
     * the rows the request matches, instead of calculating them from the rows of the current page. A server that doesn't
     * support it doesn't return them, in which case the view calculates them from its rows as usual. The
     * aggregators that the server can't calculate, like the weighted average, are also calculated from the rows.
     */
    serverAggregates: boolean;
    /**
     * Whether the view pages without knowing the total number of the rows, which is slow to count for large tables. It asks the
     * server whether there are more rows after the page, instead of their count, so the pager can only go to the next page
     * while there are more. The total count of its paging info is then only the number of the rows known so far, see
     * {@link PagingInfo.indeterminate}.
     */
    indeterminatePaging: boolean;
    /** Whether there are more rows after the ones of the view, which is only known when paging is indeterminate. */
    protected more: boolean;
    /** Whether the server totals of the previous request are kept for the one that is loading, see {@link keepServerTotals}. */
    private totalsKept;
    /** The page number to seek to when loading data. */
    seekToPage: number;
    /** Sort expressions for the data (e.g. "Name" or "Name desc"). */
    sortBy: string[];
    /** The URL of the service endpoint for data requests. */
    url: string;
    /** Callback invoked before AJAX calls are made. */
    onAjaxCall: RemoteViewAjaxCallback<TItem>;
    /** Callback invoked to process data received from the server. */
    onProcessData: RemoteViewProcessCallback<TItem>;
    /** Callback invoked before submitting a request; return false to cancel. */
    onSubmit: CancellableViewCallback<TItem>;
    /** Event fired when the underlying data changes. */
    readonly onDataChanged: EventEmitter<ArgsRemoteView, {}>;
    /** Event fired when data loading completes. */
    readonly onDataLoaded: EventEmitter<ArgsRemoteView, {}>;
    /** Event fired when data loading begins. */
    readonly onDataLoading: EventEmitter<ArgsRemoteView, {}>;
    /** Event fired when a group is collapsed. */
    readonly onGroupCollapsed: EventEmitter<ArgsGroupToggle, {}>;
    /** Event fired when a group is expanded. */
    readonly onGroupExpanded: EventEmitter<ArgsGroupToggle, {}>;
    /** Event fired when paging information changes. */
    readonly onPagingInfoChanged: EventEmitter<ArgsPagingInfo, {}>;
    /** Event fired when rows need to be recalculated. */
    readonly onRecalcRows: EventEmitter<ArgsRecalcRows, {}>;
    /** Event fired when the row count changes. */
    readonly onRowCountChanged: EventEmitter<ArgsRowCountChanged, {}>;
    /** Event fired when row indices change. */
    readonly onRowsChanged: EventEmitter<ArgsRowsChanged, {}>;
    /** Event fired when rows or row count change. */
    readonly onRowsOrCountChanged: EventEmitter<ArgsRowsOrCountChanged, {}>;
    /**
     * Creates a new RemoteView.
     * @param options - Configuration options for the view.
     */
    constructor(options: RemoteViewOptions<TItem>);
    /** Default configuration for grouping information */
    static readonly groupingInfoDefaults: GroupInfo<any>;
    /** Begins a batch update; suspends refresh until endUpdate is called. */
    beginUpdate(): void;
    /** Ends a batch update and refreshes the view if outermost. */
    endUpdate(): void;
    /**
     * Sets hints for the next refresh operation to optimize performance.
     * @param hints Object containing refresh hints like isFilterNarrowing, isFilterExpanding, etc.
     */
    setRefreshHints(hints: any): void;
    private updateIdxById;
    private ensureIdUniqueness;
    /**
     * Gets all items in the view.
     * @returns Array of all items.
     */
    getItems(): TItem[];
    /**
     * Gets the name of the property used as the unique identifier for items.
     * @returns The ID property name.
     */
    getIdPropertyName(): string;
    /**
     * Sets the items in the view and optionally changes the ID property.
     * @param data - Array of items to set.
     * @param newIdProperty - Optional new ID property name.
     */
    setItems(data: any[], newIdProperty?: string | boolean): void;
    /**
     * Sets paging options and triggers a data reload if options changed.
     * @param args - The paging options to set.
     */
    setPagingOptions(args: PagingOptions): void;
    /**
     * Gets the current paging information.
     * @returns Object containing paging state.
     */
    getPagingInfo(): PagingInfo;
    private getSortComparer;
    /**
     * Sorts the items using the specified comparer.
     * @param comparer - Optional custom comparer function.
     * @param ascending - Whether to sort in ascending order.
     */
    sort(comparer?: (a: any, b: any) => number, ascending?: boolean): void;
    /** Sorts the items in place. The equal ones keep their order also in a descending sort. */
    private sortItems;
    /**
     * Gets whether local sorting is enabled.
     * @returns True if local sorting is enabled.
     */
    getLocalSort(): boolean;
    /**
     * Sets whether to use local sorting.
     * @param value - Whether to enable local sorting.
     */
    setLocalSort(value: boolean): void;
    /** Re-sorts the items using the current sort settings. */
    reSort(): void;
    /**
     * Gets the filtered items (after applying the current filter).
     * @returns Array of filtered items.
     */
    getFilteredItems(): TItem[];
    /**
     * Gets the current filter function.
     * @returns The current filter function.
     */
    getFilter(): RemoteViewFilter<TItem>;
    /**
     * Sets the filter function to apply to items.
     * @param filterFn - The filter function to apply.
     */
    setFilter(filterFn: RemoteViewFilter<TItem>): void;
    /**
     * Gets the current grouping configuration.
     * @returns Array of grouping information.
     */
    getGrouping(): GroupInfo<TItem>[];
    /**
     * Sets summary/aggregation options for the view.
     * @param summary - Object containing aggregators and other summary options.
     */
    setSummaryOptions(summary: SummaryOptions): void;
    /**
     * The totals of the server are for the aggregates and the groups that were asked for, so they are still good for the same ones,
     * e.g. when the summary options are set again for a request that is already sent. When they change, they are forgotten and
     * the server is asked again, as the rows it calculated them from are not on the page.
     */
    private syncServerAggregates;
    /**
     * Gets the grand totals for the view.
     * @returns The grand totals object.
     */
    getGrandTotals(): IGroupTotals;
    /**
     * Gets the totals the server calculated by the aggregate key, then the field, as the aggregators store them, or null when
     * the server totals can't be used. They can't when the filter of the view hides some of the rows, as the totals are of all of them.
     * A filter that hides none, like the one a grid always sets, doesn't matter.
     */
    private getServerTotals;
    private canUseServerTotals;
    private copyServerValues;
    /** The text that separates the values of the groups in the grouping key of a group, from the outermost one. */
    static readonly groupingDelimiter: string;
    /**
     * Copies the values of a group of the server by the aggregate key, then the field, as the aggregators store them in the totals.
     * @param node - The group of the server, or its root for the totals of all the rows.
     * @returns The totals, or null when the group has no values.
     */
    static copyServerValues(node: AggregateGroup): Record<string, Record<string, any>>;
    /** Makes the value of a group the same as the key of its group of the server, which are null and undefined for a missing one. */
    static groupKeyText(value: any): string;
    /**
     * Gets the totals the server calculated for a group, which are of all of its rows, and not only the ones on the page, or
     * null when it has none. The group is found by its values from the outermost group, as the server returns the
     * groups by the fields of the groupings in the same order.
     */
    private getServerGroupTotals;
    /** Gets the group of the server for a group of the view, which is of all of its rows, or null when it has none. */
    private getServerGroup;
    /**
     * Finds the group of the server for the grouping key of a group of a view, by its values from the outermost group, as
     * the server returns the groups by the fields of the groupings in the same order.
     * @param root - The aggregates of a response.
     * @param groupingKey - The grouping key of the group.
     * @returns The group of the server, or null when it has none.
     */
    static findServerGroup(root: AggregateGroup, groupingKey: string): AggregateGroup | null;
    private hasServerTotal;
    /**
     * Gets what to ask the server to calculate for the aggregators of the summary options, which are the ones it can calculate.
     */
    /**
     * Gets the sort of a request, which has the fields the rows are grouped by first, as the groups are made from the rows of the
     * page, so the rows of a group follow each other, and so are on the same page unless there are more of them than a page. A field
     * that is also sorted keeps its direction. It only counts for the groupings that are by a field, from the outermost,
     * and when the view doesn't sort the rows itself.
     */
    private getRequestSort;
    /**
     * Gets the sort of a request, which has the fields the rows are grouped by first, so the rows of a group follow each other.
     * A field that is also sorted keeps its direction. It only counts for the groupings that are by a field, from the outermost.
     * @param sortBy - The sort expressions of the view.
     * @param groupingInfos - The groupings of the view.
     * @param localSort - Whether the view sorts the rows itself, so the sort is not changed.
     */
    static getRequestSort(sortBy: string | string[], groupingInfos: GroupInfo<any>[], localSort?: boolean): string[];
    private getServerRequest;
    /**
     * Gets the groups to ask the server for the groupings of a view, which can only be by the fields, so there are none when
     * one of the groupings is by a function.
     * @param groupingInfos - The groupings of the view.
     * @param sortBy - The sort expressions of the view, which the groups of a field that is sorted descending are in the order of.
     */
    static getGroupByToRequest(groupingInfos: GroupInfo<any>[], sortBy: string | string[]): GroupBy[];
    private getAggregatesToRequest;
    /**
     * Gets what to ask the server to calculate for some aggregators, which are the ones it can calculate.
     * @param aggregators - The aggregators of the totals and the groups.
     */
    static getAggregatesToRequest(aggregators: IAggregator[]): AggregateBy[];
    /**
     * Returns the group item metadata provider the view creates when it doesn't have one, with
     * the options of the view applied. Options that are not set are not passed, so the defaults
     * of the provider, which can be changed via `GroupItemMetadataProvider.defaults`, still apply.
     * @returns A new group item metadata provider.
     */
    protected createGroupItemMetadataProvider(): GroupItemMetadataProvider;
    /**
     * Sets the grouping configuration for the view.
     * @param groupingInfo - Grouping information or array of grouping information.
     */
    setGrouping(groupingInfo: GroupInfo<TItem> | GroupInfo<TItem>[]): void;
    /**
     * Gets the groupings of a view from what it is given, with the defaults of a grouping. The groupings in an array
     * are replaced with their copies that have the defaults, and the array itself is returned.
     * @param groupingInfo - Grouping information or array of grouping information.
     * @param defaults - Defaults that replace those of `groupingInfoDefaults` for this view, e.g. the
     * `displayTotalsRow` of its options. A value a grouping sets itself still wins.
     */
    static normalizeGroupingInfos<TItem = any>(groupingInfo: GroupInfo<TItem> | GroupInfo<TItem>[], defaults?: Partial<GroupInfo<TItem>>): GroupInfo<TItem>[];
    /**
     * Gets an item by its index in the items array.
     * @param i - The index of the item.
     * @returns The item at the specified index.
     */
    getItemByIdx(i: number): any;
    /**
     * Gets the index of an item by its ID.
     * @param id - The ID of the item.
     * @returns The index of the item, or undefined if not found.
     */
    getIdxById(id: any): number;
    private ensureRowsByIdCache;
    /**
     * Gets the row index for an item.
     * @param item - The item to find.
     * @returns The row index of the item.
     */
    getRowByItem(item: any): number;
    /**
     * Gets the row index for an item by its ID.
     * @param id - The ID of the item.
     * @returns The row index of the item.
     */
    getRowById(id: any): number;
    /**
     * Gets an item by its ID.
     * @param id - The ID of the item.
     * @returns The item with the specified ID.
     */
    getItemById(id: any): TItem;
    /**
     * Maps an array of items to their corresponding row indices.
     * @param itemArray Array of items to map
     * @returns Array of row indices
     */
    mapItemsToRows(itemArray: any[]): number[];
    /**
     * Maps an array of IDs to their corresponding row indices.
     * @param idArray Array of item IDs to map
     * @returns Array of row indices
     */
    mapIdsToRows(idArray: any[]): any[];
    /**
     * Maps an array of row indices to their corresponding item IDs.
     * @param rowArray Array of row indices to map
     * @returns Array of item IDs
     */
    mapRowsToIds(rowArray: any[]): any[];
    /**
     * Updates an existing item in the view.
     * @param id - The ID of the item to update.
     * @param item - The new item data.
     */
    updateItem(id: any, item: any): void;
    /**
     * Inserts an item at the specified position.
     * @param insertBefore - The index to insert before.
     * @param item - The item to insert.
     */
    insertItem(insertBefore: number, item: any): void;
    /**
     * Adds an item to the end of the items array.
     * @param item - The item to add.
     */
    addItem(item: any): void;
    /**
     * Deletes an item by its ID.
     * @param id - The ID of the item to delete.
     */
    deleteItem(id: any): void;
    /**
     * Adds an item in sorted order.
     * @param item - The item to add.
     */
    sortedAddItem(item: any): void;
    /**
     * Updates an item while maintaining sorted order.
     * @param id - The ID of the item to update.
     * @param item - The new item data.
     */
    sortedUpdateItem(id: any, item: any): void;
    private sortedIndex;
    /**
     * Gets all rows in the view (including group rows and totals rows).
     * @returns Array of all rows.
     */
    getRows(): (TItem | Group<any> | GroupTotals<any>)[];
    /**
     * Gets the number of rows in the view.
     * @returns The row count.
     */
    getLength(): number;
    /**
     * Gets the item at the specified row index.
     * @param i - The row index.
     * @returns The item at the row.
     */
    getItem(i: number): any;
    /**
     * Gets the stripe (odd / even row style) of the specified row. Without grouping, rows are
     * striped by their index. While grouping, the data rows of each group are counted from the
     * group header, so the first row of every group is odd like the first row of the grid, and
     * group header and totals rows have no stripe.
     * @param row - The row index.
     * @returns `"odd"`, `"even"`, or null for a group header or totals row.
     */
    getRowStripe(row: number): "odd" | "even" | null;
    /**
     * Gets metadata for the specified row.
     * @param row - The row index.
     * @returns The item metadata, or null.
     */
    getItemMetadata(row: number): ItemMetadata<TItem>;
    private expandCollapseAllGroups;
    /**
     * Collapses all groups at the specified level, or all levels if not specified.
     * @param level - Optional level to collapse.
     */
    collapseAllGroups(level?: number): void;
    /**
     * Expands all groups at the specified level, or all levels if not specified.
     * @param level - Optional level to expand.
     */
    expandAllGroups(level?: number): void;
    private resolveLevelAndGroupingKey;
    /**
     * Gets the level and the grouping key of a group from the arguments of collapseGroup and expandGroup, which are either
     * its grouping key, or the values of the groups from the outermost one.
     * @param args - The arguments.
     */
    static resolveLevelAndGroupingKey(args: any[]): {
        level: number;
        groupingKey: string;
    };
    private expandCollapseGroup;
    /**
     * Collapses a specific group.
     * @param constArgs - Grouping key or values denoting the group path.
     */
    collapseGroup(constArgs: any[]): void;
    /**
     * Expands a specific group.
     * @param constArgs - Grouping key or values denoting the group path.
     */
    expandGroup(constArgs: any[]): void;
    /**
     * Gets the current groups.
     * @returns Array of groups.
     */
    getGroups(): Group<TItem>[];
    private getOrCreateGroup;
    private extractGroups;
    private isSortedDescending;
    private calculateTotals;
    private addGroupTotals;
    private addTotals;
    private flattenGroupedRows;
    private batchFilter;
    private batchFilterWithCaching;
    private getFilteredAndPagedItems;
    private getRowDiffs;
    private recalc;
    /**
     * Refreshes the view by recalculating rows and notifying changes.
     */
    refresh(): void;
    /***
     * Wires the grid and the DataView together to keep row selection tied to item ids.
     * This is useful since, without it, the grid only knows about rows, so if the items
     * move around, the same rows stay selected instead of the selection moving along
     * with the items.
     *
     * NOTE:  This doesn't work with cell selection model.
     *
     * @param sleekGrid The grid to sync selection with.
     * @param preserveHidden Whether to keep selected items that go out of the
     *     view due to them getting filtered out.
     * @param preserveHiddenOnSelectionChange Whether to keep selected items
     *     that are currently out of the view (see preserveHidden) as selected when selection
     *     changes.
     * @return An event that notifies when an internal list of selected row ids
     *     changes.  This is useful since, in combination with the above two options, it allows
     *     access to the full list selected row ids, and not just the ones visible to the grid.
     */
    syncGridSelection(sleekGrid: ISleekGrid, preserveHidden?: boolean, preserveHiddenOnSelectionChange?: boolean): EventEmitter<any>;
    /**
     * Syncs cell CSS styles between the grid and the data view.
     * @param grid - The grid to sync with.
     * @param key - The CSS style key.
     */
    syncGridCellCssStyles(grid: ISleekGrid, key: string): void;
    /**
     * Adds data received from the server to the view.
     * @param data - The response data from the server.
     * @returns False if the data could not be added.
     */
    addData(data: any): boolean;
    /**
     * Sets the paging state and the items of the view from a response, which replace the ones it has. A view that loads its
     * rows in another way, e.g. by appending them, can override it.
     * @param data - The response, whose TotalCount and Entities are never null.
     * @returns False if the rows of the response are not used, e.g. when another request is made instead.
     */
    protected applyResponse(data: ListResponse<TItem>): boolean | void;
    /**
     * Sets the rows to skip and take of a request, which are the ones of the page to seek to. It is called after
     * onSubmit, so the params are the ones of the request. A view that loads its rows in another way can override it.
     * @param request - The request to set the Skip and Take of.
     */
    protected setRequestPaging(request: ListRequest): void;
    /**
     * Whether the request that is being made keeps the server totals of the previous one instead of asking for them again,
     * which is for a view whose request matches the same rows, e.g. one that loads the rows after the ones it has. It is
     * called after {@link setRequestPaging}, and only when the previous request asked for them.
     */
    protected keepServerTotals(): boolean;
    /**
     * Loads data from the server using the configured URL and parameters.
     * @returns False if the operation was cancelled or no URL is configured.
     */
    populate(): boolean;
    /**
     * Stops the view, which is what a grid does when it is destroyed: the rows it asked for that arrive after that are
     * ignored, and it notifies nothing, as what it notified may not be there anymore.
     */
    destroy(): void;
    /** Locks population to prevent automatic data loading. */
    populateLock(): void;
    /** Unlocks population; executes pending populate calls if any. */
    populateUnlock(skipPending?: boolean): void;
    /**
     * Gets the group item metadata provider.
     * @returns The metadata provider.
     */
    getGroupItemMetadataProvider(): GroupItemMetadataProvider;
    /**
     * Sets the group item metadata provider.
     * @param value - The metadata provider to set.
     */
    setGroupItemMetadataProvider(value: GroupItemMetadataProvider): void;
    /**
     * Gets the callback for retrieving item metadata.
     * @returns The item metadata callback.
     */
    getItemMetadataCallback(): (item: TItem, row: number) => ItemMetadata<TItem> | undefined;
    /**
     * Sets the callback for retrieving item metadata.
     * @param value - The item metadata callback.
     */
    setItemMetadataCallback(value: (item: TItem, row: number) => ItemMetadata<TItem>): void;
    /**
     * @deprecated Gets the ID property name, for compatibility.
     * @returns The ID property name.
     */
    get idField(): string;
    private formatGroupValue;
    /**
     * Formats the value of a group for its row, by the format of its grouping when it has one.
     * @param groupingInfos - The groupings of the view.
     * @param ctx - The formatter context, whose item is the group.
     */
    static formatGroupValue<TItem = any>(groupingInfos: GroupInfo<TItem>[], ctx: FormatterContext<Group<TItem>>): FormatterResult;
}
/**
 * Options for configuring a RemoteView instance
 */
export interface RemoteViewOptions<TItem = any> {
    /** Automatically load data (call populate) on initialization */
    autoLoad?: boolean;
    /** HTTP content type for service requests */
    contentType?: string;
    /** Expected data type of the service response */
    dataType?: string;
    /** Error message to display when requests fail */
    errormsg?: string;
    /** Filter criteria or function to apply to the data */
    filter?: RemoteViewFilter<TItem>;
    /** Callback function to get metadata for individual items */
    getItemMetadata?: (item: TItem, row: number) => ItemMetadata<TItem>;
    /** Provider for group item metadata in grouped views */
    groupItemMetadataProvider?: GroupItemMetadataProvider;
    /**
     * Whether the first cell of the data rows inside a group is indented according to the grouping
     * level, so that the data rows of nested groups line up under their group rows, which is also
     * an option of `GroupItemMetadataProvider` (see `indentDataRows`). It is passed to the provider a
     * view creates for itself; when not set, the provider defaults are used, which is `true`. Data
     * rows are at the leaf level, so two levels of grouping indent them by two steps.
     */
    indentDataRows?: boolean;
    /** Name of the field containing unique item identifiers */
    idField?: string;
    /** Whether to perform sorting locally instead of server-side */
    localSort?: boolean;
    /** HTTP method to use for service requests */
    method?: string;
    /** Callback function invoked before AJAX calls are made */
    onAjaxCall?: RemoteViewAjaxCallback<TItem>;
    /** Callback function to process data received from the server */
    onProcessData?: RemoteViewProcessCallback<TItem>;
    /** Callback function invoked before submitting service requests */
    onSubmit?: CancellableViewCallback<TItem>;
    /** Additional parameters to include in service requests */
    params?: Record<string, object>;
    /** Number of rows to display per page (0 for no paging) */
    rowsPerPage?: number;
    /**
     * Whether to ask the server for the aggregates of the summary options, calculated from all the rows the request
     * matches and not only from the current page, which only a server that supports them returns. Default is false.
     */
    serverAggregates?: boolean;
    /**
     * Where the totals of a group, e.g. the aggregates of the summary columns, are shown by default:
     * on a row of their own (`true`), on the row of the group itself (`"groupheader"`), or not at all
     * (`false`). It is the default of the grouping levels that don't set it, which a grid can override
     * in its `getViewOptions`, like the other options of the view. When it is not set, the
     * `groupingInfoDefaults` of `RemoteView` apply, which is `true`, i.e. a row of their own.
     */
    displayTotalsRow?: boolean | "groupheader";
    /**
     * Whether to page without the total number of the rows, by asking the server whether there are more rows after the page,
     * which is faster for large tables. Default is false.
     */
    indeterminatePaging?: boolean;
    /** Initial page number to seek to on first load */
    seekToPage?: number;
    /** Initial sort criteria for the data */
    sortBy?: string | string[];
    /** URL of the service endpoint for data requests */
    url?: string;
}
/**
 * Interface for an extension of IDataView that support remote data loading
 */
export interface IRemoteView<TItem = any> extends IDataView<TItem> {
    /**
     * Adds data received from the server to the view.
     * @param data The response data from the server
     */
    addData?(data: any): boolean;
    /**
     * Adds an item to the end of the items array.
     * @param item The item to add
     */
    addItem?(item: any): void;
    /**
     * Begins a batch update operation. Multiple changes can be made without triggering refreshes.
     * Call endUpdate() to complete the batch and refresh the view.
     */
    beginUpdate(): void;
    /**
     * Collapses all groups at the specified level, or all levels if not specified.
     * @param level Optional level to collapse. If not specified, applies to all levels.
     */
    collapseAllGroups?(level?: number): void;
    /**
     * Collapses a specific group.
     * @param varArgs Either a Slick.Group's "groupingKey" property, or a
     * variable argument list of grouping values denoting a unique path to the row.
     * For example, calling collapseGroup('high', '10%') will collapse the '10%' subgroup of the 'high' group.
     */
    collapseGroup?(varArgs: any[]): void;
    /**
     * Deletes an item by its ID.
     * @param id The ID of the item to delete
     */
    deleteItem?(id: any): void;
    /**
     * Ends a batch update operation. If this is the outermost endUpdate call,
     * refreshes the view to reflect all changes made during the batch.
     */
    endUpdate(): void;
    /**
     * Expands all groups at the specified level, or all levels if not specified.
     * @param level Optional level to expand. If not specified, applies to all levels.
     */
    expandAllGroups?(level?: number): void;
    /**
     * Expands a specific group.
     * @param varArgs Either a Slick.Group's "groupingKey" property, or a
     * variable argument list of grouping values denoting a unique path to the row.
     * For example, calling expandGroup('high', '10%') will expand the '10%' subgroup of the 'high' group.
     */
    expandGroup?(varArgs: any[]): void;
    /**
     * Gets the current filter function.
     * @returns The current filter function
     */
    getFilter?(): RemoteViewFilter<TItem>;
    /**
     * Gets the filtered items (after applying the current filter).
     * @returns Array of filtered items
     */
    getFilteredItems(): any[];
    /**
     * Gets the current grouping configuration.
     * @returns Array of grouping information
     */
    getGrouping?(): GroupInfo<TItem>[];
    /**
     * Gets the group item metadata provider.
     * @returns The metadata provider
     */
    getGroupItemMetadataProvider?(): GroupItemMetadataProvider;
    /**
     * Gets the current groups.
     * @returns Array of groups
     */
    getGroups?(): Group<TItem>[];
    /**
     * Gets the name of the property used as the unique identifier for items.
     * @returns The ID property name
     */
    getIdPropertyName(): string;
    /**
     * Gets the index of an item by its ID.
     * @param id The ID of the item
     * @returns The index of the item, or undefined if not found
     */
    getIdxById(id: any): number;
    /**
     * Gets an item by its ID.
     * @param id The ID of the item
     * @returns The item with the specified ID
     */
    getItemById(id: any): TItem;
    /**
     * Gets an item by its index in the items array.
     * @param i The index of the item
     * @returns The item at the specified index
     */
    getItemByIdx(i: number): any;
    /**
     * Gets a callback function to retrieve item metadata. This can be used to dynamically assign CSS classes or other properties to items.
     */
    getItemMetadataCallback(): (item: TItem, row: number) => ItemMetadata<TItem> | undefined;
    /**
     * Stops the view when it is no longer used, e.g. with the grid of it, so the rows it asked for before are ignored.
     */
    destroy?(): void;
    /**
     * Gets all items in the view.
     * @returns Array of all items
     */
    getItems(): TItem[];
    /**
     * Gets whether local sorting is enabled.
     * @returns true if local sorting is enabled
     */
    getLocalSort?(): boolean;
    /**
     * Gets the current paging information.
     * @returns Object containing paging state information
     */
    getPagingInfo(): PagingInfo;
    /**
     * Gets the content a pager can show before its controls, e.g. the totals of the page and of all the
     * rows. The pager calls it on every update, and shows nothing when it returns nothing, so a view
     * without aggregates does not have to implement it. A string is shown as text, so anything with
     * markup is returned as an element or a fragment instead.
     * @returns The content to show, or nothing.
     */
    getPagingInfoText?(): RenderableContent;
    /**
     * Gets the row index for an item by its ID.
     * @param id The ID of the item
     * @returns The row index of the item
     */
    getRowById?(id: any): number;
    /**
     * Gets the row index for an item.
     * @param item The item to find
     * @returns The row index of the item
     */
    getRowByItem?(item: any): number;
    /**
     * Gets all rows in the view (including group rows and totals rows).
     * @returns Array of all rows
     */
    getRows(): (TItem | Group<any> | GroupTotals<any>)[];
    /**
     * Inserts an item at the specified position.
     * @param insertBefore The index to insert before
     * @param item The item to insert
     */
    insertItem?(insertBefore: number, item: any): void;
    /** Callback invoked before making AJAX calls */
    onAjaxCall: RemoteViewAjaxCallback<TItem>;
    /** Event fired when the underlying data changes */
    readonly onDataChanged: EventEmitter<ArgsRemoteView>;
    /** Event fired when data loading completes */
    readonly onDataLoaded: EventEmitter<ArgsRemoteView>;
    /** Event fired when data loading begins */
    readonly onDataLoading: EventEmitter<ArgsRemoteView>;
    /** Event fired when a group is collapsed */
    readonly onGroupCollapsed?: EventEmitter<ArgsGroupToggle>;
    /** Event fired when a group is expanded */
    readonly onGroupExpanded?: EventEmitter<ArgsGroupToggle>;
    /** Event fired when paging information changes */
    readonly onPagingInfoChanged: EventEmitter<ArgsPagingInfo>;
    /** Callback invoked to process data received from the server */
    onProcessData: RemoteViewProcessCallback<TItem>;
    /** Event fired when rows need to be recalculated */
    readonly onRecalcRows: EventEmitter<ArgsRecalcRows>;
    /** Event fired when the row count changes */
    readonly onRowCountChanged: EventEmitter<ArgsRowCountChanged>;
    /** Event fired when rows or count change */
    readonly onRowsOrCountChanged?: EventEmitter<ArgsRowsOrCountChanged>;
    /** Callback invoked before submitting a request, can cancel the operation */
    onSubmit: CancellableViewCallback<TItem>;
    /** Additional parameters to send with service requests */
    params: Record<string, any>;
    /**
     * Loads data from the server using the configured URL and parameters.
     * @returns false if the operation was cancelled or no URL is configured
     */
    populate(): boolean;
    /**
     * Locks population to prevent automatic data loading.
     * Use this when you want to make multiple changes without triggering loads.
     */
    populateLock(): void;
    /**
     * Unlocks population. If there were pending populate calls while locked, executes them.
     * @param skipPending - Whether the pending calls are dropped, e.g. as the caller populates the view itself later.
     */
    populateUnlock(skipPending?: boolean): void;
    /**
     * Refresh the view by recalculating the rows and notifying changes.
     * Note that this does not re-fetch the data from the server, use populate
     * method for that purpose.
     */
    refresh(): void;
    /**
     * Re-sorts the items using the current sort settings.
     */
    reSort(): void;
    /** The page number to seek to when loading data */
    seekToPage: number;
    /**
     * Sets the filter function to apply to items.
     * @param filterFn The filter function to apply
     */
    setFilter(filterFn: RemoteViewFilter<TItem>): void;
    /**
     * Sets the grouping configuration for the view.
     * @param groupingInfo Grouping information or array of grouping information
     */
    setGrouping?(groupingInfo: GroupInfo<TItem> | GroupInfo<TItem>[]): void;
    /**
     * Sets the group item metadata provider.
     * @param value The metadata provider to set
     */
    setGroupItemMetadataProvider?(value: GroupItemMetadataProvider): void;
    /**
     * Sets the items in the view and optionally changes the ID property.
     * @param data Array of items to set
     * @param newIdProperty Optional new ID property name, or boolean to reset
     */
    setItems(data: any[], newIdProperty?: string | boolean): void;
    /**
     * Sets a callback function to retrieve item metadata. This can be used to dynamically assign CSS classes or other properties to items.
     * @param value - The item metadata callback.
     */
    setItemMetadataCallback(value: (item: TItem, row: number) => ItemMetadata<TItem>): void;
    /**
     * Sets whether to use local sorting. When enabled, sorting is done client-side.
     * @param value Whether to enable local sorting
     */
    setLocalSort?(value: boolean): void;
    /**
     * Sets paging options and triggers a data reload if options changed.
     * @param args The paging options to set
     */
    setPagingOptions(args: PagingOptions): void;
    /**
     * Sets summary/aggregation options for the view.
     * @param summary Object containing aggregators and other summary options
     */
    setSummaryOptions?(summary: SummaryOptions): void;
    /**
     * Sorts the items using the specified comparer function.
     * @param comparer Optional custom comparer function
     * @param ascending Whether to sort in ascending order (default true)
     */
    sort?(comparer?: (a: any, b: any) => number, ascending?: boolean): void;
    /**
     * Adds an item in sorted order.
     * @param item The item to add
     */
    sortedAddItem?(item: any): void;
    /**
     * Updates an item while maintaining sorted order.
     * @param id The ID of the item to update
     * @param item The new item data
     */
    sortedUpdateItem?(id: any, item: any): void;
    /** Sort expressions for the data */
    sortBy: string[];
    /**
     * Syncs cell CSS styles between the grid and the data view.
     * @param grid - The grid to sync with.
     * @param key - The CSS style key.
     */
    syncGridCellCssStyles?(grid: ISleekGrid, key: string): void;
    /***
     * Wires the grid and the DataView together to keep row selection tied to item ids.
     * @param grid - The grid to sync selection with.
     * @param preserveHidden - Whether to keep selected items that go out of view due to filtering.
     * @param preserveHiddenOnSelectionChange - Whether to keep hidden items selected when selection changes.
     */
    syncGridSelection?(grid: ISleekGrid, preserveHidden?: boolean, preserveHiddenOnSelectionChange?: boolean): EventEmitter<any, {}>;
    /**
     * Updates an existing item in the view.
     * @param id The ID of the item to update
     * @param item The new item data
     */
    updateItem(id: any, item: any): void;
    /** The URL to fetch data from */
    url: string;
}
/**
 * Information about the current paging state of the view
 */
/**
 * The rows a pager tells of, by their numbers, when the view shows a range of them instead of a page of
 * them, e.g. the rows it has loaded, or the ones in the viewport of the grid.
 */
export interface PagingRowRange {
    /** The number of the first row shown, starting from 1. */
    from: number;
    /** The number of the last row shown, starting from 1. */
    to: number;
    /** The number of all the rows, which is not set when it is not known. */
    total?: number;
}
export interface PagingInfo {
    /** Reference to the RemoteView instance */
    dataView: IRemoteView<any>;
    /** Current error message, if any */
    error: string;
    /** Whether data is currently being loaded */
    loading: boolean;
    /** Current page number (1-based) */
    page: number;
    /** Number of rows requested per page */
    rowsPerPage: number;
    /** Number of rows actually used by the server for the current page. May differ from
     * {@link rowsPerPage} when the server applies a maximum or default page size. */
    actualRowsPerPage: number;
    /**
     * Total number of items available, or the number of the rows known so far when the view is {@link indeterminate}, which
     * is more than the rows up to the current page only when there are more.
     */
    totalCount: number;
    /** Whether the view pages without knowing the total number of the rows, so only whether there are more after the page. */
    indeterminate?: boolean;
    /** Whether there are more rows after the current page, for a view that is {@link indeterminate}. */
    hasMore?: boolean;
    /**
     * Whether the view shows a page of the rows, or a range of them, e.g. the rows it has loaded, or the
     * ones in the viewport of the grid. A range view has no pages, so a pager shows no page navigation
     * for it. It is set even before there are any rows, so that a pager knows its layout from the start.
     * Default is `"pages"`.
     */
    pagingMode?: "pages" | "rows";
    /**
     * The rows a pager tells of when {@link pagingMode} is `"rows"`. It is not set when there are none yet.
     */
    rowRange?: PagingRowRange;
}
/**
 * A view that loads its rows as the grid it is bound to is scrolled, so it needs to know the grid, e.g.
 * to load the next rows when its viewport gets near the last one.
 */
export interface IGridBoundView<TItem = any> extends IRemoteView<TItem> {
    /**
     * Binds the view to a grid, so it loads its rows as the grid is scrolled.
     * @param grid - The grid that shows the rows of the view.
     */
    bindToGrid(grid: ISleekGrid): void;
}
/**
 * Callback function that can cancel a view operation
 * @param view The RemoteView instance
 * @returns true to continue, false to cancel
 */
export type CancellableViewCallback<TItem> = (view: IRemoteView<TItem>) => boolean | void;
/**
 * Callback function for AJAX calls made by the view
 * @param view The RemoteView instance
 * @param options The service options for the AJAX call
 * @returns true to continue, false to cancel
 */
export type RemoteViewAjaxCallback<TItem> = (view: IRemoteView<TItem>, options: ServiceOptions<ListResponse<TItem>>) => boolean | void;
/**
 * Filter function for items in the view
 * @param item The item to test
 * @param view The RemoteView instance
 * @returns true if the item should be included
 */
export type RemoteViewFilter<TItem> = (item: TItem, view: IRemoteView<TItem>) => boolean;
/**
 * Callback function for processing data received from the server
 * @param data The raw data response
 * @param view The RemoteView instance
 * @returns The processed data
 */
export type RemoteViewProcessCallback<TItem> = (data: ListResponse<TItem>, view: IRemoteView<TItem>) => ListResponse<TItem>;
/**
 * Indicates whether a dialog should show a close button in its title bar.
 * Applied via `static [Symbol.typeInfo]` metadata or the legacy decorator.
 */
export declare class CloseButtonAttribute extends CustomAttribute {
    value: boolean;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a new {@link CloseButtonAttribute}.
     * @param value - Whether the title bar should display a close button. Defaults to `true`.
     */
    constructor(value?: boolean);
}
/**
 * Specifies the root element tag for a widget (e.g. `"div"`, `"span"`).
 * Used by the widget factory to create the default DOM element.
 */
export declare class ElementAttribute extends CustomAttribute {
    value: string;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a new {@link ElementAttribute}.
     * @param value - Tag name for the widget's root element (e.g. `"div"`).
     */
    constructor(value: string);
}
/**
 * Indicates whether a grid should expose the advanced filter editor.
 * When disabled the filter panel and advanced filter dialog are hidden.
 */
export declare class AdvancedFilteringAttribute extends CustomAttribute {
    value: boolean;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a new {@link AdvancedFilteringAttribute}.
     * @param value - Whether advanced filtering should be enabled. Defaults to `true`.
     */
    constructor(value?: boolean);
}
/**
 * Indicates that a dialog should be maximizable.
 * @remarks Requires jQuery UI and `jquery.dialogextend.js`; not applicable to Bootstrap modals.
 */
export declare class MaximizableAttribute extends CustomAttribute {
    value: boolean;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a new {@link MaximizableAttribute}.
     * @param value - Whether the dialog may be maximized. Defaults to `true`.
     */
    constructor(value?: boolean);
}
/**
 * Indicates that the property is an option. This is no longer used as JSX
 * does not support it, but it is kept for backward compatibility.
 */
export declare class OptionAttribute extends CustomAttribute {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
}
/**
 * Indicates that a dialog should open as a side panel by default.
 * Panels are rendered docked to the side rather than as centered modals.
 */
export declare class PanelAttribute extends CustomAttribute {
    value: boolean;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a new {@link PanelAttribute}.
     * @param value - Whether the dialog should prefer panel mode. Defaults to `true`.
     */
    constructor(value?: boolean);
}
/**
 * Indicates whether a dialog should be resizable (jQuery UI dialogs only).
 * Has no effect on Bootstrap modal dialogs.
 */
export declare class ResizableAttribute extends CustomAttribute {
    value: boolean;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a new {@link ResizableAttribute}.
     * @param value - Whether the dialog may be resized by the user. Defaults to `true`.
     */
    constructor(value?: boolean);
}
/**
 * Sets whether a widget class defers its initialization to `deferredInit()`, which runs once all its constructors are
 * done and may wait, instead of doing it in its constructor, see Widget.isDeferredInit.
 *
 * - `true`: the class defers its initialization, and so must its subclasses. A class that overrides `deferredInit()`
 *   counts as `true` without it; set it for one that defers without overriding it, e.g. to load its columns
 *   asynchronously.
 * - `false`: the class initializes in its constructor, which uses what its base classes initialize, and so must its
 *   subclasses.
 * - `"optional"`: the class supports both, which its subclasses don't inherit; it defers its initialization when its
 *   creator asks for it (WidgetProps.deferInit), else when Widget.defaultDeferInit is on.
 *
 * Without it, and without a base class that sets `true` or `false`, a class follows Widget.defaultDeferInit. A class
 * that is not registered can add it with `static { addCustomAttribute(this, Attributes.deferInit()); }`.
 */
export declare class DeferInitAttribute extends CustomAttribute {
    value: boolean | "optional";
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a new {@link DeferInitAttribute}.
     * @param value - Whether the class defers its initialization, or `"optional"` when it supports both. Defaults
     * to `true`.
     */
    constructor(value?: boolean | "optional");
}
/**
 * Indicates that the widget should render as a static panel (plain div embedded
 * in the page without title bar / modal behavior).
 * Useful for embedding widgets directly in page layout.
 */
export declare class StaticPanelAttribute extends CustomAttribute {
    value: boolean;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a new {@link StaticPanelAttribute}.
     * @param value - Whether the widget should render as a static panel. Defaults to `true`.
     */
    constructor(value?: boolean);
}
/**
 * Factory helpers for common widget attributes. Each method creates an attribute instance
 * and is flagged with `isAttributeFactory` for reflection discovery.
 */
export declare namespace Attributes {
    /** Creates an {@link AdvancedFilteringAttribute}. @param value - True to enable (default `true`). */
    function advancedFiltering(value?: boolean): AdvancedFilteringAttribute;
    /**
     * Creates a {@link DeferInitAttribute}. @param value - True to defer the initialization (default `true`), false to
     * initialize in the constructor, or `"optional"` to support both.
     */
    function deferInit(value?: boolean | "optional"): DeferInitAttribute;
    /** Creates a {@link CloseButtonAttribute}. @param value - True to show close button (default `true`). */
    function closeButton(value?: boolean): CloseButtonAttribute;
    /** Creates a {@link ResizableAttribute}. @param value - True to allow resizing (default `true`). */
    function resizable(value?: boolean): ResizableAttribute;
    /** Creates a {@link MaximizableAttribute}. @param value - True to allow maximizing (default `true`). */
    function maximizable(value?: boolean): MaximizableAttribute;
    /** Creates a {@link PanelAttribute}. @param value - True to prefer panel mode (default `true`). */
    function panel(value?: boolean): PanelAttribute;
    /** Creates a {@link StaticPanelAttribute}. @param value - True for static panel (default `true`). */
    function staticPanel(value?: boolean): StaticPanelAttribute;
}
/** [DEPRECATED] Use Attributes.advancedFiltering() instead */
export declare const FilterableAttribute: typeof AdvancedFilteringAttribute;
/**
 * Base class for type registries that manage registration and lookup of user-defined types.
 * Provides common functionality for finding types by key, lazy loading, and root namespace searching.
 *
 * Subclasses should override {@link isMatchingType} to define which types they handle,
 * and {@link loadError} to provide appropriate error messages.
 */
export declare abstract class BaseTypeRegistry<TType> {
    /** The kind of loading this registry performs for lazy loading */
    protected loadKind: string;
    /** Default suffix to strip from type names (e.g., "Editor", "Dialog") */
    protected defaultSuffix: string;
    /** Cache of registered types indexed by their keys */
    protected registeredTypes: {
        [key: string]: TType;
    };
    /**
     * Creates a new type registry instance.
     * @param options Configuration options for the registry
     */
    constructor(options: {
        /** The kind of loading for lazy type loading */
        loadKind?: string;
        /** Default suffix to strip from type names */
        defaultSuffix?: string;
    });
    /**
     * Gets a secondary type key for the given type.
     * Only enums override this to provide legacy enum key support.
     * @param type The type to get a secondary key for
     * @returns The secondary key, or undefined if none
     */
    protected getSecondaryTypeKey(type: any): string;
    /**
     * Determines if the given type matches the criteria for this registry.
     * Subclasses should override this to define which types they handle.
     * @param type The type to check
     * @returns True if the type matches this registry's criteria
     */
    protected isMatchingType(type: any): boolean;
    /**
     * Called when a type cannot be found or loaded.
     * Subclasses must implement this to provide appropriate error messages.
     * @param key The key that could not be found
     */
    protected abstract loadError(key: string): void;
    /**
     * Searches for a type in the global type registry and root namespaces.
     * @param key The key to search for
     * @returns The found type, or null if not found
     */
    protected searchSystemTypes(key: string): TType;
    /**
     * Initializes the registry by scanning the global type registry
     * and building the local cache of matching types.
     */
    protected init(): void;
    /**
     * Gets a type by key, throwing an error if not found.
     * @param key The key to look up
     * @returns The found type
     * @throws When the type is not found
     */
    get(key: string): TType;
    /**
     * Gets a type by key, attempting lazy loading if not found.
     * @param key The key to look up
     * @returns The found type or a promise that resolves to it
     * @throws When the type cannot be found or loaded
     */
    getOrLoad(key: string): TType | PromiseLike<TType>;
    /**
     * Clears the registry cache, forcing re-initialization on next access.
     */
    reset(): void;
    /**
     * Attempts to get a type by key without throwing errors.
     * @param key The key to look up
     * @returns The found type, or null if not found
     */
    tryGet(key: string): TType;
    /**
     * Gets the forms of a key a lazy type can be registered with, in the order they are tried.
     * @param key The key to look up
     */
    private getLazyKeys;
    /**
     * Checks whether a type seems to be available, either as it is already registered or as `Config.lazyTypeLoader`
     * says it can load it, without loading it. A lazy type may still turn out to be of another kind once it is loaded.
     * @param key The key to look up
     * @returns True if the type seems to be available
     */
    isAvailable(key: string): boolean;
    /**
     * Attempts to get a type by key, with lazy loading support.
     * @param key The key to look up
     * @returns The found type, a promise that resolves to it, or null if not found
     */
    tryGetOrLoad(key: string): TType | PromiseLike<TType>;
}
/**
 * Operation type for data change capture (used by history / audit features).
 */
export declare enum CaptureOperationType {
    /** Fired before the operation; allows cancellation or modification. */
    Before = 0,
    /** Entity deletion. */
    Delete = 1,
    /** Entity insertion. */
    Insert = 2,
    /** Entity update. */
    Update = 3
}
/**
 * Event payload broadcast when an entity is inserted / updated / deleted via a dialog or grid.
 * Listen via bubbled `datachange` events or {@link SubDialogHelper}.
 */
export interface DataChangeInfo extends Event {
    /** Operation that triggered the event (e.g. insert / update / delete). */
    operationType: string;
    /** Primary key of the affected entity, if available. */
    entityId: any;
    /** Full entity payload, if available. */
    entity: any;
}
/**
 * Legacy decorator helpers for Serenity type registration and widget attributes.
 * [DEPRECATED] Prefer direct `static [Symbol.typeInfo] = ...` and `static { registerType(this); }` patterns.
 */
export declare namespace Decorators {
    /** Legacy decorator that registers a type via `registerType`. @returns Class decorator. */
    function registerType(): (target: Function & {
        [Symbol.typeInfo]: any;
    }, _context?: any) => void;
    /** Registers a class with an optional full name and interfaces. @param nameOrIntf - Full type name or interface list. @param intf2 - Additional interfaces. @returns Class decorator. */
    function registerClass(nameOrIntf?: string | InterfaceType[], intf2?: InterfaceType[]): (target: Function, _context?: any) => void;
    /** Registers an interface. @param nameOrIntf - Full type name or interface list. @param intf2 - Additional interfaces. @returns Class decorator. */
    function registerInterface(nameOrIntf?: string | InterfaceType[], intf2?: InterfaceType[]): (target: Function, _context?: any) => void;
    /** Registers an editor class. @param nameOrIntf - Full type name or interface list. @param intf2 - Additional interfaces. @returns Class decorator. */
    function registerEditor(nameOrIntf?: string | InterfaceType[], intf2?: InterfaceType[]): (target: Function, _context?: any) => void;
    /** Registers an enum with optional keys. @param target - Enum object. @param enumKey - Legacy lookup key. @param name - Full type name. */
    function registerEnum(target: any, optOrEnumKey?: string | {
        enumKey?: string;
        enumIcons?: Record<number, string>;
    }, name?: string): void;
    /**
     * Legacy wrapper for {@link registerEnum} kept for backward compatibility.
     * @deprecated Use {@link registerEnum} instead. Prefer direct `static [Symbol.typeInfo]` pattern for new code.
     * @param target - Enum object to register.
     * @param name - Full type name.
     * @param enumKey - Legacy lookup key.
     */
    function registerEnumType(target: any, name?: string, enumKey?: string): void;
    /** Registers a formatter class. @param nameOrIntf - Full type name or interface list (default `[ISlickFormatter]`). @param intf2 - Additional interfaces. @returns Class decorator. */
    function registerFormatter(nameOrIntf?: string | InterfaceType[], intf2?: InterfaceType[]): (target: Function, _context?: any) => void;
    /** Attaches an {@link EnumKeyAttribute} to an enum. @param value - Lookup key for the enum. @returns Class decorator. */
    function enumKey(value: string): (target: Function, _context?: any) => void;
    /** Marks a property/field as a reflective option (adds {@link OptionAttribute}). @returns Property decorator. */
    function option(): (target: Object, propertyKey: string) => void;
    /**
     * Legacy decorator that attaches a {@link CloseButtonAttribute} to a dialog class.
     * @deprecated Prefer `static override [Symbol.typeInfo] = classTypeInfo("...")` with {@link CloseButtonAttribute} metadata instead.
     * @param value - Whether the dialog should show a close button. Defaults to `true`.
     * @returns Class decorator.
     */
    function closeButton(value?: boolean): (target: Function, _context?: any) => void;
    /**
     * Legacy decorator that attaches an {@link EditorAttribute} to an editor class.
     * @deprecated Prefer `static override [Symbol.typeInfo] = editorTypeInfo("...")` instead.
     * @returns Class decorator.
     */
    function editor(): (target: Function, _context?: any) => void;
    /**
     * Legacy decorator that attaches an {@link ElementAttribute} specifying the root element tag.
     * @deprecated Prefer `static override [Symbol.typeInfo] = classTypeInfo("...", [new ElementAttribute(...)])` or widget `createDefaultElement` override instead.
     * @param value - Tag name for the widget root element (e.g. `"div"`).
     * @returns Class decorator.
     */
    function element(value: string): (target: Function, _context?: any) => void;
    /**
     * Legacy decorator that attaches an {@link AdvancedFilteringAttribute} to a grid class.
     * [DEPRECATED] Prefer `static override [Symbol.typeInfo]` with {@link AdvancedFilteringAttribute} metadata instead.
     * @param value - Whether advanced filtering should be enabled. Defaults to `true`.
     * @returns Class decorator.
     */
    function advancedFiltering(value?: boolean): (target: Function, _context?: any) => void;
    /** @deprecated Use `advancedFiltering` instead */
    const filterable: typeof advancedFiltering;
    /**
     * Legacy decorator that attaches a {@link MaximizableAttribute} to a dialog class.
     * @deprecated Prefer `static override [Symbol.typeInfo]` with {@link MaximizableAttribute} metadata instead.
     * @param value - Whether the dialog may be maximized. Defaults to `true`.
     * @returns Class decorator.
     */
    function maximizable(value?: boolean): (target: Function, _context?: any) => void;
    /**
     * Legacy decorator that attaches a {@link PanelAttribute} to a dialog class.
     * @deprecated Prefer `static override [Symbol.typeInfo]` with {@link PanelAttribute} metadata instead.
     * @param value - Whether the dialog should prefer panel mode. Defaults to `true`.
     * @returns Class decorator.
     */
    function panel(value?: boolean): (target: Function, _context?: any) => void;
    /**
     * Legacy decorator that attaches a {@link ResizableAttribute} to a dialog class.
     * @deprecated Prefer `static override [Symbol.typeInfo]` with {@link ResizableAttribute} metadata instead.
     * @param value - Whether the dialog may be resized. Defaults to `true`.
     * @returns Class decorator.
     */
    function resizable(value?: boolean): (target: Function, _context?: any) => void;
    /**
     * Legacy responsive decorator retained for backward compatibility.
     * @deprecated This is no longer used as all dialogs are responsive. Prefer direct `static [Symbol.typeInfo]` pattern.
     * @param value - Whether responsive behavior should be enabled. Defaults to `true`.
     */
    function responsive(value?: boolean): (target: Function, _context?: any) => void;
    /**
     * Legacy decorator that attaches a {@link StaticPanelAttribute} to a widget class.
     * @deprecated Prefer `static override [Symbol.typeInfo]` with {@link StaticPanelAttribute} metadata instead.
     * @param value - Whether the widget should render as a static panel. Defaults to `true`.
     * @returns Class decorator.
     */
    function staticPanel(value?: boolean): (target: Function, _context?: any) => void;
}
/** Constructor type for dialog widgets registered with {@link DialogTypeRegistry}. */
export type DialogType = ({
    new (props?: any): IDialog & {
        init?: () => void;
    };
});
declare class DialogTypeRegistryImpl extends BaseTypeRegistry<DialogType> {
    constructor();
    protected isMatchingType(type: any): boolean;
    protected loadError(key: string): void;
}
/** Singleton registry for dialog types (keyed by full name and short name without `Dialog` suffix). */
export declare const DialogTypeRegistry: DialogTypeRegistryImpl;
/** Constructor type for editor widgets registered with {@link EditorTypeRegistry}. */
export type EditorType = {
    new (props?: WidgetProps<any>): Widget<any>;
};
declare class EditorTypeRegistryImpl extends BaseTypeRegistry<EditorType> {
    constructor();
    protected isMatchingType(type: any): boolean;
    protected loadError(key: string): void;
}
/** Singleton registry for editor types (keyed by full name and short name without `Editor` suffix). */
export declare const EditorTypeRegistry: EditorTypeRegistryImpl;
declare class EnumTypeRegistryImpl extends BaseTypeRegistry<object> {
    constructor();
    protected getSecondaryTypeKey(type: any): string;
    protected isMatchingType(type: any): boolean;
    protected loadError(key: string): void;
}
/** Singleton registry for enum types (keyed by full name and optional {@link EnumKeyAttribute} value). */
export declare const EnumTypeRegistry: EnumTypeRegistryImpl;
/** Constructor type for slick formatters registered with {@link FormatterTypeRegistry}. */
export type FormatterType = ({
    new (props?: any): Formatter;
});
declare class FormatterTypeRegistryImpl extends BaseTypeRegistry<FormatterType> {
    constructor();
    protected isMatchingType(type: any): boolean;
    protected loadError(key: string): void;
}
/** Singleton registry for formatter types (keyed by full name and short name without `Formatter` suffix). */
export declare const FormatterTypeRegistry: FormatterTypeRegistryImpl;
declare class ValidationRuleTypeRegistryImpl extends BaseTypeRegistry<typeof ValidationRule> {
    constructor();
    protected isMatchingType(type: any): boolean;
    protected loadError(key: string): void;
}
/**
 * The registry of the validation rule classes, see {@link ValidationRule}, which finds them by their type keys, loading the
 * ones implementing LazyLoadInclude on demand.
 */
export declare const ValidationRuleTypeRegistry: ValidationRuleTypeRegistryImpl;
/**
 * Reflection-based helper that applies option objects to widgets using members
 * decorated with {@link OptionAttribute}. Handles PascalCase → camelCase mapping
 * and getter/setter (`get_*`/`set_*`) conventions.
 */
export declare namespace ReflectionOptionsSetter {
    /**
     * Gets a property value via `get_<property>` or direct field access.
     * @param o - Target object.
     * @param property - Property name (PascalCase or camelCase).
     * @returns Property value, or undefined if not found.
     */
    function getPropertyValue(o: any, property: string): any;
    /**
     * Sets a property value via `set_<property>` or direct field assignment.
     * @param o - Target object.
     * @param property - Property name (PascalCase or camelCase).
     * @param value - Value to assign.
     */
    function setPropertyValue(o: any, property: string, value: any): void;
    /**
     * Applies an options bag to a widget instance by setting members
     * decorated with {@link OptionAttribute}.
     * @param target - Widget instance to configure.
     * @param options - Options object (keys are matched case-insensitively via camelCase conversion).
     */
    function set(target: any, options: any): void;
}
/**
 * The keys of a hotkey as the user knows them, e.g. `["Ctrl", "Shift", "S"]` for "mod+shift+s", or the symbols of the
 * keys on a Mac.
 * @param hotkey - The hotkey, e.g. "mod+s", see `ToolButton.hotkey`.
 * @returns The names of its keys.
 */
export declare function hotkeyNamesOf(hotkey: string): string[];
/**
 * The hotkey of a button as its item in a menu shows it, e.g. "Ctrl+Shift+S", the first one that works, or null when it
 * has none.
 * @param tb - The button.
 */
export declare function toolButtonHotkeyText(tb: Pick<ToolButton, "hotkey">): string | null;
/**
 * The actions of the toolbar buttons the framework itself creates, see `ToolButton.action`. Use them instead of
 * their strings when finding a button definition by its action, or when hiding or disabling the buttons of an action
 * with `Toolbar.setActionHidden` and `Toolbar.setActionDisabled`. An application or a package can have such an
 * object of its own for the actions of its buttons.
 */
export declare const CommonActionKeys: {
    /** The new record button of a grid. */
    readonly Add: "add";
    /** The button of the actions menu of a toolbar, which has the buttons that are `inActionsMenu`. */
    readonly ActionsMenu: "actions-menu";
    /** The add file button of an upload editor. */
    readonly AddFile: "add-file";
    /** The apply changes button of a dialog, which saves and keeps the dialog open. */
    readonly ApplyChanges: "apply-changes";
    /** The clone button of a dialog, which is hidden unless the dialog shows it. */
    readonly Clone: "clone";
    /** The column picker button of a grid. */
    readonly ColumnPicker: "column-picker";
    /** The delete button of a dialog, or the one that removes the file of an upload editor. */
    readonly Delete: "delete";
    /** The edit button of a dialog in view mode. */
    readonly Edit: "edit";
    /** The edit filter button of a grid. */
    readonly EditFilter: "edit-filter";
    /** The toggle of a grid that shows the deleted records. */
    readonly IncludeDeleted: "include-deleted";
    /** The cancel button of a dialog, which closes it without saving. */
    readonly Cancel: "cancel";
    /** The button that discards the unsaved changes of a dialog and leaves it, see `EntityDialog.useUnsavedChangesGuard`. */
    readonly DiscardChanges: "discard-changes";
    /** The button that goes back to a dialog with unsaved changes, see `EntityDialog.useUnsavedChangesGuard`. */
    readonly KeepEditing: "keep-editing";
    /** The localization button of a dialog. */
    readonly Localization: "localization";
    /** The button of a dialog that loads the next record of the list it was opened from, see `EntityDialog.navigationSource`. */
    readonly NextRecord: "next-record";
    /** The button of a dialog that loads the previous record of the list it was opened from. */
    readonly PreviousRecord: "previous-record";
    /** The stepper of a dialog with its previous and next record buttons. */
    readonly RecordNavigation: "record-navigation";
    /** The refresh button of a grid. */
    readonly Refresh: "refresh";
    /** The save and new item of the save button of a dialog, which saves and loads a new record. */
    readonly SaveAndNew: "save-and-new";
    /** The save and next item of the save button of a dialog, which saves and loads the next record of the list it was opened from. */
    readonly SaveAndNext: "save-and-next";
    /** The save button of a dialog, which saves and closes the dialog. */
    readonly SaveAndClose: "save-and-close";
    /** The select all button of a grid with row selection. */
    readonly SelectAll: "select-all";
    /** The undelete button of a dialog. */
    readonly UndoDelete: "undo-delete";
};
/**
 * The action of a toolbar button: one of {@link CommonActionKeys}, which editors suggest, or any other string for
 * the actions of an application or a package.
 */
export type ActionKey = typeof CommonActionKeys[keyof typeof CommonActionKeys] | (string & {});
/**
 * The look of a toolbar button that is a Bootstrap button, see `ToolButton.kind`: one of the theme colors, e.g.
 * `primary` for the main action or `danger`, one of them with an `outline-` prefix, `outline` for a button with a
 * border that takes the color of whatever it is on, or `link`.
 */
export type ToolButtonKind = ToolButtonKindColor | `outline-${ToolButtonKindColor}` | "outline" | "link";
/** The theme colors of {@link ToolButtonKind}. */
export type ToolButtonKindColor = Exclude<UtilityColor, "muted" | "white">;
/**
 * Returns the Bootstrap button classes of the kind of a toolbar button.
 * @param kind - The kind of the button.
 * @returns The css classes, e.g. `btn btn-primary`, or null without a kind.
 */
export declare function toolButtonKindClass(kind: ToolButtonKind): string;
/**
 * The type of a toolbar button, see `ToolButton.type`: a `button`, a `menu` that opens a dropdown of its items, a
 * `split` button, whose main part is a button and whose arrow opens a dropdown of its items, a `toggle` button that
 * stays pressed until it is clicked again, a `switch`, or a `segmented` control, which is a row of joined buttons one
 * of which is on, or a `stepper`, which is a previous and a next button joined with a text between them, e.g. "3 of 120".
 */
export type ToolButtonType = "button" | "menu" | "split" | "toggle" | "switch" | "segmented" | "stepper";
/**
 * Whether a toolbar button goes into the actions menu of its toolbar, see `ToolButton.inActionsMenu`: true for
 * always, or the width of the toolbar it goes into the menu below, as one of the Bootstrap breakpoints (`sm` 576,
 * `md` 768, `lg` 992, `xl` 1200, `xxl` 1400) or in pixels. `narrow` leaves it to the style sheet: the button has the
 * `in-menu-when-narrow` class and its item `tool-item-when-narrow`, and the theme shows the one or the other, e.g. by
 * a container query on the title bar of a dialog, which is what the toolbars of the dialogs with their buttons in the
 * title bar use.
 */
export type ToolButtonInActionsMenu = boolean | "sm" | "md" | "lg" | "xl" | "xxl" | number | "narrow";
/**
 * Props describing a single toolbar button.
 */
export interface ToolButtonProps {
    /** Optional action name stored on the button's `data-action` attribute, see {@link CommonActionKeys}. */
    action?: ActionKey;
    /** The button's title (text or element). */
    title?: string | HTMLElement | SVGElement | MathMLElement | DocumentFragment;
    /** Optional tooltip hint shown on hover. */
    hint?: string;
    /** Optional CSS class(es) applied to the button. */
    cssClass?: string;
    /** Optional icon class name to display before the title. */
    icon?: IconClassName;
    /**
     * The color of the icon of a plain button, e.g. `green` for the new record button of a grid. It is not used
     * when the button has a {@link kind}, as its icon has the color of its text then, or when the icon has a color
     * class (`text-*`) of its own.
     */
    iconColor?: TextColor;
    /**
     * Makes the button a Bootstrap button of a kind, e.g. `primary` for the main action of a dialog, `danger`, or
     * `outline-secondary`, instead of the plain tool button it is by default. Its icon has the color of its text
     * then, so {@link iconColor} and a color class in the icon are left out.
     */
    kind?: ToolButtonKind;
    /**
     * The type of the button: a `button` by default, or a `menu` when it has {@link items}. A `split` button has
     * its own {@link onClick} for its main part, and an arrow that opens its items.
     */
    type?: ToolButtonType;
    /**
     * The items of a `menu` or `split` button. They are tool buttons themselves, so they have a title, icon,
     * action, `visible`, `disabled` and hotkey like the others, and `Toolbar.setActionHidden` and
     * `Toolbar.setActionDisabled` apply to them by their action. An item whose `kind` is `danger` is red and comes
     * after a divider, as an item with a `separator` does. A menu none of whose items is shown is hidden,
     * and a split button none of whose items is shown has no arrow, so it is a button.
     *
     * For a `segmented` control they are its segments: each has a {@link value}, and a title, an icon or both, and
     * can have a {@link count}, a hint, `visible` and `disabled`.
     *
     * For a `stepper` they are its two buttons, the previous and the next one: each has an action, an icon, a hint,
     * which is also its title in the actions menu, an `onClick`, and can have `disabled` and a hotkey.
     */
    items?: ToolButton[];
    /**
     * The text between the two buttons of a `stepper`, e.g. "3 of 120". A function is called for it again when the
     * toolbar updates its interface. A stepper without a text is only its two buttons.
     */
    text?: string | (() => string);
    /**
     * The value of the segment that is on for a `segmented` control, and the value of the segment for one of its
     * items. With a value, the control keeps what is chosen itself, starting with the value. With a function, it is
     * the state of the application: the function is called for it when the control is created, a segment is chosen,
     * and when the toolbar updates its interface, and {@link onChange} is what changes it.
     */
    value?: string | (() => string);
    /**
     * A number, or a short text, in a badge after the title of a segment of a `segmented` control, e.g. how many
     * records it filters to. A function is called for it again when the toolbar updates its interface.
     */
    count?: number | string | (() => number | string);
    /** The color of the badge of the {@link count}, e.g. `danger` or `success`, which is a neutral one by default. */
    countColor?: UtilityColor;
    /** Called when a segment of a `segmented` control is chosen, with its value. */
    onChange?: (value: string, e: Event) => void;
    /**
     * Whether a `toggle` button is pressed. With a value, the button keeps its state itself, starting with the
     * value and changing when it is clicked. With a function, the state is the one of the application: the
     * function is called for it when the button is created, clicked, and when the toolbar updates its interface,
     * and {@link onToggle} is what changes it.
     */
    pressed?: boolean | (() => boolean);
    /** Whether a `switch` is on, which is a value or a function like {@link pressed}. */
    checked?: boolean | (() => boolean);
    /**
     * Called when a `toggle` button or a `switch` is clicked, with its new state: whether it is pressed, or on.
     */
    onToggle?: (value: boolean, e: MouseEvent & {
        currentTarget: EventTarget & HTMLElement;
    }) => void;
    /** Handler invoked when the button is clicked. */
    onClick?: (e: MouseEvent & {
        currentTarget: EventTarget & HTMLElement;
    }) => void;
    /** Callback invoked with the created button element. */
    ref?: (el: HTMLElement) => void;
    /** Whether the button is visible; may be a function evaluated on update. */
    visible?: boolean | (() => boolean);
    /** Whether the button is disabled; may be a function evaluated on update. */
    disabled?: boolean | (() => boolean);
}
/**
 * A toolbar button definition, extending {@link ToolButtonProps} with hotkey
 * and separator support.
 */
export interface ToolButton extends ToolButtonProps {
    /**
     * Optional hotkey binding, e.g. "alt+n", or several for the same button, e.g. ["mod+s", "alt+a"], of which the
     * first is the one to tell users. "mod" is Ctrl, or Command on a Mac. When several buttons have the same hotkey, it is
     * for the one that is shown, and that has it earlier in its list if more than one is. So a later one in the list is
     * also for when the button that has it as its first one is not there.
     */
    hotkey?: string | string[];
    /**
     * Whether what the browser does for the hotkey is allowed when the button is clicked by it, e.g. its save dialog
     * for Ctrl+S, which is prevented otherwise.
     */
    hotkeyAllowDefault?: boolean;
    /** Optional context element to which the hotkey is bound. */
    hotkeyContext?: any;
    /** Whether (and where) a separator should be rendered before the button. */
    separator?: (false | true | 'left' | 'right' | 'both');
    /**
     * Puts the button into the actions menu of its toolbar, a menu button at the end of the toolbar that is there
     * while it has an item to show: always when true, or while the toolbar is narrower than a width, e.g. `md`.
     * The `inActionsMenu` option of the toolbar can tell it for all its buttons instead. It has no effect on a
     * `menu` or `split` button. A `toggle` button or `switch` is an item with a check mark there, and a
     * `segmented` control is an item for each of its segments, the one that is on with a check mark.
     */
    inActionsMenu?: ToolButtonInActionsMenu;
    /**
     * Where a dialog puts the button: in its `toolbar` by default, or in its `footer`, e.g. its save and cancel
     * buttons. A toolbar that is not the one of a dialog ignores it.
     */
    placement?: "toolbar" | "footer";
}
/**
 * Creates the item of a segment of a `segmented` control in the actions menu of a toolbar: an item with a check mark
 * while its segment is the one that is on.
 * @param tb - The `segmented` control.
 * @param seg - The segment, one of its items.
 * @returns The created item, a `button.dropdown-item.tool-item`.
 */
export declare function ToolbarSegmentMenuItem(tb: ToolButtonProps, seg: ToolButtonProps): HTMLElement;
/**
 * Creates the item of a button in the menu of a `menu` or `split` button, or in the actions menu of a toolbar.
 * @param tb - The button the item is of.
 * @returns The created item, a `button.dropdown-item.tool-item`.
 */
export declare function ToolbarMenuItem(tb: ToolButtonProps): HTMLElement;
/**
 * Adds the item of a button to a menu, after a divider if the button has a separator, or is the first one of the
 * `danger` kind after others.
 * @param menu - The `ul.dropdown-menu` to add to.
 * @param tb - The button the item is of.
 * @returns The created item, whose parent is the `li` added to the menu.
 */
export declare function appendToolbarMenuItem(menu: HTMLElement, tb: ToolButtonProps & {
    separator?: ToolButton["separator"];
}): HTMLElement;
/**
 * Creates a toolbar button element from the given props.
 * @param tb - The button props.
 * @returns The created button element.
 */
export declare function ToolbarButton(tb: ToolButtonProps): HTMLElement;
/**
 * Options for configuring a {@link Toolbar}.
 */
export interface ToolbarOptions {
    /**
     * Whether the Tab key goes to the buttons, and Enter and Space press them, e.g. for the actions at the top of a page.
     * It is off by default, so that Tab goes from a field of a dialog to the next one, and the buttons have hotkeys.
     */
    tabStops?: boolean;
    /** The buttons to render in the toolbar. */
    buttons?: ToolButton[];
    /** Optional default context element for hotkey bindings. */
    hotkeyContext?: any;
    /**
     * Called with each button the toolbar creates, before it is added to the toolbar, so it can be placed somewhere
     * else, e.g. the add button of a grid in the header of its page. A button the callback appends to another element
     * stays there and the toolbar still finds, updates and destroys it; one it leaves detached goes into the toolbar.
     */
    buttonElement?: (button: HTMLElement, tb: ToolButton) => void;
    /**
     * Tells which buttons go into the actions menu of the toolbar, instead of the `inActionsMenu` of each button,
     * e.g. for the dialogs of an application to have their delete, clone and localization buttons there. What it
     * returns is used unless it is undefined, which leaves it to the button.
     */
    inActionsMenu?: (tb: ToolButton) => ToolButtonInActionsMenu | null | undefined;
    /**
     * Changes the button of the actions menu, e.g. its `icon`, which is `commonIcons.moreActions`, its `hint` or
     * `title`, or its `kind`.
     */
    actionsMenuButton?: Partial<ToolButton>;
}
/**
 * A widget that renders a horizontal toolbar of buttons, supporting separators,
 * hotkeys and dynamic visibility/disabled state.
 * @typeParam P - Widget props type, constrained to {@link ToolbarOptions}.
 */
export declare class Toolbar<P extends ToolbarOptions = ToolbarOptions> extends Widget<P> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Renders the toolbar contents, creating button groups and buttons.
     * @returns The rendered tool group element.
     */
    protected renderContents(): any;
    /** The buttons the buttonElement callback placed outside the toolbar. */
    protected movedButtons: HTMLElement[];
    /** The definitions of the buttons the toolbar created. */
    private buttonDefs;
    /** The reasons the actions are hidden or disabled for, see {@link setActionHidden}. */
    private actionReasons;
    /** What replaces the `visible` and `disabled` of the buttons of the actions, see {@link setActionHidden}. */
    private actionOverrides;
    /** The buttons whose state the toolbar itself set for their action. */
    private appliedStates;
    /** The button of the actions menu, once a button went into it. */
    private actionsMenu;
    /** The buttons that go into the actions menu below a width, with their items there. */
    private collapsibles;
    private segmentedGroups;
    private segmentedInMenu;
    private resizeObserver;
    /**
     * Returns the buttons of the toolbar and the items of their menus, which are the elements that are hidden,
     * disabled and updated by their actions.
     */
    protected getActionElements(): HTMLElement[];
    /**
     * Returns the buttons of the toolbar, including the ones placed outside it by the buttonElement callback.
     */
    protected getButtonElements(selector?: string): HTMLElement[];
    /**
     * Destroys the toolbar, removing click handlers and hotkey bindings, and the buttons placed outside it.
     */
    destroy(): void;
    private destroyMouseTrap;
    /** The buttons with a hotkey and the elements it clicks, to bind them again in {@link setHotkeyContext}. */
    private boundHotkeys;
    /**
     * Changes the element that the hotkeys of the buttons work in, see `ToolbarOptions.hotkeyContext`, e.g. to the modal
     * or the panel of a dialog, which is created after its toolbar.
     * @param context - The element.
     */
    setHotkeyContext(context: Element): void;
    /** The Mousetrap instance used for hotkey bindings, if any. */
    protected mouseTrap: any;
    /**
     * Creates a button in the given container, handling separators and hotkeys. The buttonElement callback of the
     * options may place the button somewhere else.
     * @param container - The container (or array-like of containers) to append to.
     * @param tb - The button definition.
     * @returns The created button element.
     */
    createButton(container: ParentNode | ArrayLike<ParentNode>, tb: ToolButton): HTMLElement;
    /** Whether the button goes into the actions menu, as the option of the toolbar or the button itself tells. */
    private inActionsMenu;
    /**
     * Adds the item of a button to the actions menu, which is created with its first item. A segmented control has
     * an item for each of its segments.
     */
    private addActionsMenuItems;
    /** The width the buttons that are `inActionsMenu` below a width are compared with, which is the one of the toolbar. */
    protected getAvailableWidth(): number;
    /**
     * Moves the buttons that are `inActionsMenu` below a width into the actions menu, or out of it, by the width of
     * the toolbar now. The toolbar calls it when its size changes.
     */
    updateActionsMenu(): void;
    /**
     * Hides the dividers of the menus that have no item shown before or after them, and the menu buttons none of
     * whose items is shown.
     */
    private syncMenus;
    /** Binds the hotkey of a button to the first of its elements that is shown: the button, or its item in a menu. */
    private bindHotkey;
    /**
     * Clicks the button that a hotkey is for, as when the key is pressed, see {@link getHotkeyButton}.
     * @param key - The hotkey, as it is in the `hotkey` of the button, e.g. "mod+s".
     * @returns The button that is clicked, or null when there is none.
     */
    clickHotkeyButton(key: string): ToolButton | null;
    /**
     * Returns the button that a hotkey is for now: of the buttons that have it, the first one that is shown, itself or as
     * an item of a menu.
     * @param key - The hotkey, as it is in the `hotkey` of the button, e.g. "mod+s".
     * @returns The button, or null when there is none.
     */
    getHotkeyButton(key: string): ToolButton | null;
    private findHotkeyButton;
    /**
     * Finds a button by its CSS class name.
     * @param className - The button class name, optionally prefixed with `.`.
     * @returns A {@link Fluent} wrapper for the matching button element.
     */
    findButton(className: string): Fluent<HTMLElement>;
    /**
     * Triggers an `updateInterface` event on all buttons so dynamic
     * visibility/disabled functions are re-evaluated, and then hides and disables the ones whose action is hidden or
     * disabled, see {@link setActionHidden} and {@link setActionDisabled}.
     * @param actions - Only updates the buttons of these actions, e.g. when what the others depend on did not change.
     */
    updateInterface(actions?: string[]): void;
    /**
     * Hides or shows the buttons with the given action, see `ToolButton.action`, instead of toggling the buttons
     * themselves, so that the ones that do it don't undo each other: the `updateInterface` of a grid or dialog, the
     * `visible` of the button, and the features that hide a button, e.g. the column picker button while it can't
     * be used.
     *
     * Without a reason, it replaces the `visible` of the buttons: true hides them, false shows them even if their
     * `visible` is false, e.g. the clone button of a dialog, and null leaves it to their `visible` again. With a
     * reason, e.g. the name of a feature, true hides them for that reason, whatever the above tells, and false or
     * null stops hiding them for it. A button is shown while its `visible`, or what replaces it, allows it, and its
     * action is not hidden for any reason.
     *
     * It applies at once, to the buttons created later and to the ones placed outside the toolbar as well.
     * @param action - The action of the buttons.
     * @param hidden - Whether to hide them.
     * @param reason - What hides them, so that it can be undone on its own while the others still apply.
     */
    setActionHidden(action: ActionKey, hidden: boolean | null, reason?: string): void;
    /**
     * Disables or enables the buttons with the given action, see `ToolButton.action`, instead of toggling their
     * `disabled` class. Without a reason, it replaces the `disabled` of the buttons: true disables them, false
     * enables them even if their `disabled` is true, and null leaves it to their `disabled` again. With a reason,
     * true disables them for that reason, and false or null stops disabling them for it. See {@link setActionHidden}.
     * @param action - The action of the buttons.
     * @param disabled - Whether to disable them.
     * @param reason - What disables them, so that it can be undone on its own while the others still apply.
     */
    setActionDisabled(action: ActionKey, disabled: boolean | null, reason?: string): void;
    /**
     * Whether the action is hidden by {@link setActionHidden}, for any reason or without one. It does not tell
     * whether a button with the action is shown, as its own `visible` may hide it too.
     * @param action - The action of the buttons.
     * @param reason - If passed, whether it is hidden for this reason.
     */
    isActionHidden(action: ActionKey, reason?: string): boolean;
    /**
     * Whether the action is disabled by {@link setActionDisabled}, for any reason or without one. It does not
     * tell whether a button with the action is enabled, as its own `disabled` may disable it too.
     * @param action - The action of the buttons.
     * @param reason - If passed, whether it is disabled for this reason.
     */
    isActionDisabled(action: ActionKey, reason?: string): boolean;
    /**
     * Whether the toggle button with the given action is pressed, or the switch with it is on.
     * @param action - The action of the button.
     */
    isActionPressed(action: ActionKey): boolean;
    /**
     * Presses or releases the toggle button with the given action, or turns the switch with it on or off, without
     * calling its `onToggle`. It is for a button that keeps its state itself; one whose `pressed` or `checked` is a
     * function shows what the function returns again.
     * @param action - The action of the button.
     * @param pressed - Whether it is pressed, or on.
     */
    setActionPressed(action: ActionKey, pressed: boolean): void;
    /**
     * Returns the value of the segment that is on in the `segmented` control with the given action.
     * @param action - The action of the control.
     */
    getActionValue(action: ActionKey): string;
    /**
     * Chooses a segment of the `segmented` control with the given action, without calling its `onChange`. It is for a
     * control that keeps what is chosen itself; one whose `value` is a function shows what the function returns again.
     * @param action - The action of the control.
     * @param value - The value of the segment.
     */
    setActionValue(action: ActionKey, value: string): void;
    private findSegmented;
    private findToggle;
    private hasActionState;
    private setActionState;
    /**
     * Hides and disables a button as {@link setActionHidden} and {@link setActionDisabled} tell for its action, and
     * puts back what its own `visible` and `disabled` tell when they don't any more. Only a button whose state the
     * toolbar itself set is put back, so one that something else hides, e.g. the code of a page, stays hidden.
     */
    private applyActionStates;
}
/**
 * Base class for dialog widgets, providing dialog/modal/panel behavior,
 * validation, tabs, and toolbar integration.
 * @typeParam P - Widget props type.
 */
export declare class BaseDialog<P> extends Widget<P> {
    #private;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    static createDefaultElement(): HTMLDivElement;
    protected tabs: Fluent<HTMLElement>;
    protected toolbar: Toolbar;
    protected validator: any;
    protected dialog: Dialog;
    /**
     * Static event raised after any dialog is initialized, e.g. when the form, the tabs and the toolbar of an entity
     * dialog are there, for a feature that adds a tab or a button to some dialogs, e.g. a help or an assistant.
     */
    static readonly onAfterInit: PubSub<DialogEvent>;
    /** Whether the options of the dialog ask for its window to be disposed when it is closed. */
    protected autoDisposeWindow: boolean;
    /** Raised after this dialog is initialized. */
    readonly onAfterInit: PubSub<DialogEvent>;
    /** Whether {@link onAfterInit} is raised. */
    private afterInitRaised;
    /**
     * Creates a base dialog widget.
     * @param props - Widget props forwarded to the base widget.
     */
    constructor(props?: WidgetProps<P>);
    /**
     * Initializes a dialog that defers its initialization (see {@link Widget.isDeferredInit}): its contents, and then what
     * the constructor does for the others.
     */
    protected deferredInit(): void | PromiseLike<void>;
    /**
     * Cleans up tabs, toolbar, validator, and dialog resources.
     */
    destroy(): void;
    /**
     * Hook for subclasses to add CSS classes; the class goes to the dialog/modal/panel element.
     */
    protected addCssClass(): void;
    /**
     * Returns the initial dialog title.
     * @returns The initial title text.
     */
    protected getInitialDialogTitle(): string;
    /**
     * Whether the dialog renders as a static panel.
     * @returns True when static.
     */
    protected isStaticPanel(): boolean;
    /**
     * Whether the dialog opens as a panel when the one that opens it doesn't tell, see `dialogOpen`. It is the value of
     * the `PanelAttribute` of the class by default.
     * @returns True for a panel, false for a modal dialog, undefined to leave it to the dialog provider.
     */
    protected getPreferPanel(): boolean | undefined;
    /**
     * Returns the options used to create the underlying dialog.
     * @returns Dialog options.
     */
    protected getDialogOptions(): DialogOptions;
    /**
     * Initializes the underlying dialog element.
     */
    protected initDialog(): void;
    /**
     * Initializes jQuery UI dialog-specific behavior.
     */
    protected initUIDialog(): void;
    /**
     * Opens the dialog, optionally as a panel.
     * @param asPanel - When true, opens as a panel instead of a modal dialog.
     */
    dialogOpen(asPanel?: boolean): void;
    /**
     * Raises {@link onAfterInit} of the class and of the dialog, once. A dialog that raises it itself, e.g. PropertyDialog, calls
     * it when its initialization ends; others may call it at the end of their constructor, else it is called when the
     * dialog is opened first.
     */
    protected raiseAfterInit(): void;
    /**
     * Hook invoked when the dialog opens; focuses the first input and arranges layout.
     */
    protected onDialogOpen(): void;
    /** Attaches a dialog/modal/panel close event handler. See Dialog.close for more info. */
    onClose(handler: (result?: string, e?: Event) => void, opt?: {
        before?: boolean;
        oneOff?: boolean;
    }): void;
    /** Attaches a dialog/modal/panel open event handler. See Dialog.open for more info. */
    onOpen(handler: (e?: Event) => void, opt?: {
        before?: boolean;
        oneOff?: boolean;
    }): void;
    /**
     * Returns the toolbar buttons for this dialog.
     * @returns Tool button definitions.
     */
    protected getToolbarButtons(): ToolButton[];
    /**
     * Whether the dialog has its toolbar in its title bar, next to its title, instead of above its form, so that with
     * the buttons whose `placement` is `footer` it looks like a modal with a header and a footer, also as a panel.
     * It is false by default; an entity dialog tells it by `EntityDialog.defaultOptions.buttonPlacement`.
     */
    protected useButtonPlacement(): boolean;
    /** The buttons of the toolbar whose `placement` is `footer`, which go into the footer of the dialog. */
    protected footerTools: HTMLElement;
    /**
     * Initializes the toolbar from the Toolbar element.
     */
    protected initToolbar(): void;
    /**
     * Puts the buttons whose `placement` is `footer` into the footer of the dialog, and the toolbar into its title
     * bar if {@link useButtonPlacement} tells so. It is called once, when the dialog is created, as a modal or a panel.
     */
    protected placeButtons(): void;
    /**
     * Returns the content of a pane that is shown beside the form of the dialog, e.g. a summary of the record that
     * stays in view while its tabs are switched; null, the default, for a dialog without one. It is called once, when
     * the dialog is created, so a pane whose content changes returns an element and updates what is in it.
     */
    protected getSidePane(): Exclude<RenderableContent, string> | null;
    /** The pane beside the form, `aside.s-dialog-side-pane`, if {@link getSidePane} returned one. */
    protected sidePane: HTMLElement;
    /**
     * Puts the pane {@link getSidePane} returns into the body of the dialog, after its form, and marks the body with
     * `s-has-side-pane`. Its content is in `div.s-dialog-side-pane-content`. The themes lay them out side by side.
     */
    protected placeSidePane(): void;
    /**
     * Returns the validator options for the form.
     * @returns Validator options.
     */
    protected getValidatorOptions(): any;
    /**
     * Initializes the form validator.
     */
    protected initValidator(): void;
    /**
     * Resets all validation state.
     */
    protected resetValidation(): void;
    /**
     * Validates the form.
     * @returns True when the form is valid.
     */
    protected validateForm(): boolean;
    /**
     * Triggers layout on all elements that require it.
     */
    arrange(): void;
    /**
     * Hook invoked when the dialog closes; destroys the dialog and removes its element.
     * @param result - The close result.
     */
    protected onDialogClose(result?: string): void;
    /**
     * Returns the dialog buttons for this dialog.
     * @returns Dialog button definitions.
     */
    protected getDialogButtons(): DialogButton[];
    /**
     * Closes the dialog with the given result.
     * @param result - The close result.
     */
    dialogClose(result?: string): void;
    /**
     * Returns the current dialog title.
     * @returns The dialog title.
     */
    get dialogTitle(): string;
    /**
     * Sets the dialog title: a text, or an element or fragment, e.g. a text with a badge after it, whose text is
     * what the getter returns.
     */
    set dialogTitle(value: RenderableContent);
    private titleContent;
    private subtitleContent;
    /**
     * Sets a short subtitle under the title of the dialog, e.g. whose record it is, see `Dialog.subtitle`.
     * @param value - The subtitle, or null or an empty string to remove it.
     */
    setSubtitle(value: RenderableContent): void;
    /**
     * Initializes the tabs from the Tabs element.
     */
    protected initTabs(): void;
    /**
     * Handles responsive layout for the dialog.
     */
    protected handleResponsive(): void;
}
/** @deprecated use BaseDialog */
export declare const TemplatedDialog: typeof BaseDialog;
/** The arguments of the events of a dialog, e.g. {@link BaseDialog.onAfterInit}. */
export interface DialogEvent {
    dialog: BaseDialog<any>;
}
/**
 * A single line in a filter panel, describing one filter condition.
 */
export interface FilterLine {
    /** Field name being filtered. */
    field?: string;
    /** Operator key. */
    operator?: string;
    /** Whether this line is OR-combined with the previous line. */
    isOr?: boolean;
    /** Whether this line opens a parenthesis group. */
    leftParen?: boolean;
    /** Whether this line closes a parenthesis group. */
    rightParen?: boolean;
    /** Validation error message, if any. */
    validationError?: string;
    /** The criteria expression for this line. */
    criteria?: any[];
    /** Display text for this line. */
    displayText?: string;
    /** Persisted editor state. */
    state?: any;
}
/**
 * Stores filter lines for a grid and builds criteria and display text from them.
 */
export declare class FilterStore {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a filter store.
     * @param fields - The filterable fields.
     */
    constructor(fields: PropertyItem[]);
    /**
     * Builds a criteria expression from a list of filter lines.
     * @param items - The filter lines.
     * @returns The criteria expression.
     */
    static getCriteriaFor(items: FilterLine[]): any[];
    /**
     * Builds the display text for a list of filter lines.
     * @param items - The filter lines.
     * @returns The display text.
     */
    static getDisplayTextFor(items: FilterLine[]): string;
    private changed;
    private displayText;
    private fields;
    private fieldByName;
    private items;
    /**
     * Returns the filterable fields.
     * @returns The fields.
     */
    get_fields(): PropertyItem[];
    /**
     * Returns the fields by name.
     * @returns The field map.
     */
    get_fieldByName(): {
        [key: string]: PropertyItem;
    };
    /**
     * Returns the filter lines.
     * @returns The filter lines.
     */
    get_items(): FilterLine[];
    /**
     * Notifies listeners that the store changed.
     */
    raiseChanged(): void;
    /**
     * Subscribes a listener to store changes.
     * @param listener - The listener.
     */
    add_changed(listener: (store: FilterStore) => void): void;
    /**
     * Unsubscribes a listener from store changes.
     * @param listener - The listener.
     */
    remove_changed(listener: (store: FilterStore) => void): void;
    /**
     * Returns the active criteria for the current filter lines.
     * @returns The criteria expression.
     */
    get_activeCriteria(): any[];
    /**
     * Returns the display text for the current filter lines.
     * @returns The display text.
     */
    get_displayText(): string;
}
/**
 * Abstraction for data grids that expose the root element, underlying SlickGrid
 * instance, remote view, and filter store.
 */
export interface IDataGrid {
    /**
     * Returns the root DOM element of the grid widget.
     * @returns The grid container element.
     */
    getElement(): HTMLElement;
    /**
     * Returns the underlying SlickGrid / SleekGrid instance.
     * @returns The grid instance used for rendering and interaction.
     */
    getGrid(): ISleekGrid;
    /**
     * Returns the remote view that manages paging, sorting and server communication.
     * @returns The remote view instance.
     */
    getView(): IRemoteView<any>;
    /**
     * Returns the filter store owned by the grid.
     * @returns The current {@link FilterStore} instance.
     */
    getFilterStore(): FilterStore;
}
/**
 * Describes a selectable quick search field.
 */
export interface QuickSearchField {
    /** Field name sent with the search request. */
    name: string;
    /** Display title shown in the field selector. */
    title: string;
}
/**
 * Arguments passed to quick search callbacks.
 */
export interface QuickSearchArgs {
    /** Name of the selected search field, if any. */
    field?: string;
    /** The search query text. */
    query: string;
    /** Callback to signal that the search completed; pass false when no results were found. */
    done: (found?: boolean) => void;
    /** When set, the search was already handled by a callback. */
    handled?: boolean;
}
/**
 * Options for the {@link QuickSearchInput} widget.
 */
export interface QuickSearchInputOptions {
    /** Delay in milliseconds before the search is triggered after typing stops. */
    typeDelay?: number;
    /** CSS class added to the parent element while a search is in progress. */
    loadingParentClass?: string;
    /** Optional list of fields the user can search within. */
    fields?: QuickSearchField[];
    /** CSS class added to the parent element when the search filters results. */
    filteredParentClass?: string;
    /** @deprecated Prefer search */
    onSearch?: (field: QuickSearchArgs["field"], query: QuickSearchArgs["query"], done: QuickSearchArgs["done"]) => void;
    /** Callback invoked before the search is executed. */
    beforeSearch?: (args: QuickSearchArgs) => void;
    /** Callback that performs the actual search. */
    search?: (args: QuickSearchArgs) => void;
}
/**
 * A text input that triggers a search after a short delay, with optional
 * field selection and loading/filtered visual states.
 * @typeParam P - Options type for the widget.
 */
export declare class QuickSearchInput<P extends QuickSearchInputOptions = QuickSearchInputOptions> extends Widget<P> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    static createDefaultElement(): HTMLInputElement;
    readonly domNode: HTMLInputElement;
    private lastValue;
    private field;
    private fieldLink;
    private fieldChanged;
    private timer;
    /**
     * Creates a quick search input widget.
     * @param props - Widget props forwarded to the base widget.
     */
    constructor(props: WidgetProps<P>);
    /**
     * Checks whether the input value changed and schedules a search if so.
     */
    protected checkIfValueChanged(): void;
    /**
     * Returns the current trimmed input value.
     * @returns The search query text.
     */
    get_value(): string;
    /**
     * Returns the currently selected search field.
     * @returns The active {@link QuickSearchField}.
     */
    get_field(): QuickSearchField;
    /**
     * Sets the active search field and refreshes the placeholder.
     * @param value - The field to select.
     */
    set_field(value: QuickSearchField): void;
    /**
     * Updates the field selector link text with the active field title.
     */
    protected updateInputPlaceHolder(): void;
    private setFiltered;
    /** Stops the search that waits for a pause in typing. */
    private stopTimer;
    /** @inheritdoc */
    destroy(): void;
    /**
     * Restores a previously persisted search state (text and field).
     * @param value - The search text to restore.
     * @param field - The search field to restore.
     */
    restoreState(value: string, field: QuickSearchField): void;
    /**
     * Executes the search for the given value, toggling loading/filtered states
     * and invoking the configured search callbacks.
     * @param value - The search query text.
     */
    protected searchNow(value: string): void;
}
/**
 * Arguments passed to the column picker change callback when columns are
 * toggled, reordered, or restored to defaults.
 */
export type ColumnPickerChangeArgs = {
    /** Columns whose visibility was toggled. */
    toggledColumns: Column[];
    /** Whether columns were reordered. */
    reorderedColumns: boolean;
    /** Whether the default column order/visibility was restored. */
    restoredDefaults: boolean;
};
/**
 * Options for the {@link ColumnPickerDialog}.
 */
export interface ColumnPickerDialogOptions {
    /** Columns to display in the picker, or a function returning them. */
    columns?: Column[] | (() => Column[]);
    /** Default column order, or a function returning it. */
    defaultOrder?: string[] | (() => string[]);
    /** Default visible column ids, or a function returning them. */
    defaultVisible?: string[] | (() => string[]);
    /** Data grid the picker is associated with. */
    dataGrid?: IDataGrid;
    /** SleekGrid instance the picker operates on. */
    sleekGrid?: ISleekGrid;
    /** Callback invoked when the picker state changes. */
    onChange?: (args: ColumnPickerChangeArgs) => Promise<any>;
    /** Custom handler for toggling column visibility. */
    toggleColumns?: (columnIds: string[], show?: boolean) => Column[];
    /** Custom handler for reordering columns. */
    reorderColumns?: (columnIds: string[], setVisible?: string[]) => boolean;
}
/**
 * Dialog that lets users show/hide, reorder, and pin grid columns.
 * @typeParam P - Options type for the dialog.
 */
export declare class ColumnPickerDialog<P extends ColumnPickerDialogOptions = ColumnPickerDialogOptions> extends BaseDialog<P> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    private list;
    private colById;
    private defaultOrder;
    private defaultVisible;
    private columns;
    private reorderColumnsHandler;
    private toggleColumnsHandler;
    private toggleAllCheckbox;
    private searchInput;
    private sortable;
    private onChangeHandler;
    /**
     * Creates a column picker dialog.
     * @param opt - Options for the dialog.
     */
    constructor(opt: P);
    /**
     * Cleans up handlers and delegates to the base destroy.
     */
    destroy(): void;
    /**
     * Toggles visibility of the specified columns.
     * @param columnIds - Column ids to toggle.
     * @param show - Whether to show (true) or hide (false) the columns; defaults to toggling.
     * @returns The columns whose visibility changed.
     */
    protected toggleColumns(columnIds: string[], show?: boolean): Column[];
    /**
     * Invokes the change callback with the given arguments.
     * @param args - Change arguments.
     * @returns Result of the change callback.
     */
    protected onChange(args: ColumnPickerChangeArgs): PromiseLike<any>;
    /**
     * Handles clicks on a column's visibility toggle.
     * @param e - Mouse event.
     */
    protected handleToggleClick(e: MouseEvent): void;
    /**
     * Renders the dialog contents.
     * @returns The rendered dialog content.
     */
    protected renderContents(): any;
    /**
     * Creates the quick search input in the dialog.
     * @param div - Container element for the search bar.
     */
    protected createSearch(div: HTMLElement): void;
    /**
     * Reorders columns using the configured handler.
     * @param columnIds - New column order.
     * @param setVisible - Optional column ids to set visible.
     * @param restoredDefaults - Whether this reorder restores defaults.
     */
    protected reorderColumns(columnIds: string[], setVisible?: string[], restoredDefaults?: boolean): void;
    /** Whether the grid of the picker can reset all its settings, see DataGrid.resetSettings. */
    protected canResetAllSettings(): boolean;
    /**
     * Resets all the settings of the grid, not only its columns, after a confirmation, and closes the picker, see
     * DataGrid.resetSettings.
     */
    protected handleResetAllSettings(e: Event): void;
    /**
     * Restores the default column order and visibility.
     */
    protected handleRestoreDefaults(): void;
    /**
     * Handles clicks on the toggle-all checkbox.
     */
    protected handleToggleAllClick(): void;
    /**
     * Updates the toggle-all checkbox to reflect the current visibility state.
     * @returns The new checked state of the toggle-all checkbox.
     */
    protected updateToggleAllValue(): boolean;
    /**
     * Filters the column list based on the search query.
     * @param args - Quick search arguments.
     */
    protected handleSearch({ query, done }: QuickSearchArgs): void;
    /**
     * Creates a toolbar button that opens the column picker dialog.
     * @param optOrDataGrid - Options or a data grid to derive options from.
     * @returns Tool button definition.
     */
    static createToolButton(optOrDataGrid: IDataGrid | ColumnPickerDialogOptions): ToolButton;
    /**
     * Returns the dialog options, sized for the column picker.
     * @returns Dialog options.
     */
    protected getDialogOptions(): DialogOptions;
    /**
     * Returns no dialog buttons; the picker uses its own controls.
     * @returns Null.
     */
    protected getDialogButtons(): DialogButton[];
    private getTitle;
    private isAlwaysHidden;
    private isTogglable;
    private isMovable;
    private getPinInfo;
    private createColumnItem;
    private findItem;
    private handleSortableEnd;
    /**
     * Creates the list items for all columns.
     */
    protected createColumnItems(): void;
    /**
     * Called when the dialog opens; builds the column list and focuses search.
     */
    protected onDialogOpen(): void;
    /**
     * Opens a column picker dialog with the given options.
     * @param opt - Options for the dialog.
     */
    static openDialog(opt: ColumnPickerDialogOptions): void;
}
/**
 * Props for editor widgets, extending widget props with editor-specific options.
 * @typeParam T - Widget props type.
 */
export type EditorProps<T> = WidgetProps<T> & {
    /** Initial value for the editor. */
    initialValue?: any;
    /** Maximum input length. */
    maxLength?: number;
    /** Field name. */
    name?: string;
    /** Placeholder text. */
    placeholder?: string;
    /** Whether the field is required. */
    required?: boolean;
    /** Whether the editor is read-only. */
    readOnly?: boolean;
};
/**
 * Base class for editor widgets, providing read-only handling.
 * @typeParam P - Widget props type.
 */
export declare class EditorWidget<P> extends Widget<EditorProps<P>> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates an editor widget.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Returns whether the editor is read-only.
     * @returns True when read-only.
     */
    get readOnly(): boolean;
    /** Sets whether the editor is read-only. */
    set readOnly(value: boolean);
}
/**
 * Options for the {@link DateEditor}.
 */
export interface DateEditorOptions {
    /** Year range for the date picker (e.g. "-100:+50"). */
    yearRange?: string;
    /** Minimum allowed date as a string. */
    minValue?: string;
    /** Maximum allowed date as a string. */
    maxValue?: string;
    /** Whether to apply SQL min/max date bounds. */
    sqlMinMax?: boolean;
}
/**
 * An editor that renders a date input with a date picker.
 * @typeParam P - Widget props type.
 */
export declare class DateEditor<P extends DateEditorOptions = DateEditorOptions> extends EditorWidget<P> implements IStringValue, IReadOnly {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /** Creates the default text input element for the date editor.
     * @returns The input element. */
    static createDefaultElement(): HTMLInputElement;
    /** The text input element that backs the editor. */
    readonly domNode: HTMLInputElement;
    private flatpickrInput;
    /**
     * Creates a date editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Sets the value to today's date.
     * @param triggerChange - When true, triggers a change event.
     */
    setToToday(triggerChange?: boolean): void;
    /**
     * Cleans up the date picker instance.
     */
    destroy(): void;
    /**
     * Returns the current date value in "yyyy-MM-dd" format.
     * @returns The date value, or null when empty.
     */
    get_value(): string;
    /**
     * Returns the current date value.
     * @returns The date value.
     */
    get value(): string;
    /**
     * Sets the date value.
     * @param value - The date value to set.
     */
    set_value(value: string): void;
    /** Sets the date value.
     * @param v - The date value to set. */
    set value(v: string);
    private get_valueAsDate;
    /**
     * Returns the current date value as a Date.
     * @returns The date value.
     */
    get valueAsDate(): Date;
    private set_valueAsDate;
    /** Sets the date value as a Date.
     * @param v - The date value to set. */
    set valueAsDate(v: Date);
    /**
     * Returns whether the editor is read-only.
     * @returns True when read-only.
     */
    get_readOnly(): boolean;
    /**
     * Sets whether the editor is read-only.
     * @param value - True to enable read-only mode.
     */
    set_readOnly(value: boolean): void;
    /**
     * Returns the minimum allowed date value.
     * @returns The minimum value.
     */
    get_minValue(): string;
    /**
     * Sets the minimum allowed date value.
     * @param value - The minimum value.
     */
    set_minValue(value: string): void;
    /**
     * Returns the maximum allowed date value.
     * @returns The maximum value.
     */
    get_maxValue(): string;
    /**
     * Sets the maximum allowed date value.
     * @param value - The maximum value.
     */
    set_maxValue(value: string): void;
    /**
     * Returns the minimum allowed date as a Date.
     * @returns The minimum date.
     */
    get_minDate(): Date;
    /**
     * Sets the minimum allowed date as a Date.
     * @param value - The minimum date.
     */
    set_minDate(value: Date): void;
    /**
     * Returns the maximum allowed date as a Date.
     * @returns The maximum date.
     */
    get_maxDate(): Date;
    /**
     * Sets the maximum allowed date as a Date.
     * @param value - The maximum date.
     */
    set_maxDate(value: Date): void;
    /**
     * Whether SQL min/max date bounds are applied.
     * @returns True when SQL bounds are set.
     */
    get_sqlMinMax(): boolean;
    /**
     * Sets whether SQL min/max date bounds are applied.
     * @param value - True to apply SQL bounds.
     */
    set_sqlMinMax(value: boolean): void;
    /** Handles date input change events. */
    static dateInputChange: (e: Event) => void;
    /**
     * Handles keyup on date inputs to normalize typed dates.
     * @param e - Keyboard event. */
    static dateInputKeyup(e: KeyboardEvent): void;
    /** Whether to prefer flatpickr over jQuery UI datepicker. */
    static useFlatpickr: boolean;
    /**
     * Returns the flatpickr options for the given input.
     * @param input - The input element.
     * @returns Flatpickr options.
     */
    getFlatpickrOptions(input: HTMLElement): any;
    /**
     * Creates the flatpickr trigger button next to the input.
     * @returns The trigger element. */
    createFlatPickrTrigger(): HTMLElement;
    /**
     * Applies a z-index workaround for the jQuery UI datepicker popup.
     * @param el - The input element or array-like collection. */
    static uiPickerZIndexWorkaround(el: HTMLElement | ArrayLike<HTMLElement>): void;
}
/** Element type that can host a Select2. */
export type Select2Element = HTMLInputElement | HTMLSelectElement;
/** Result of a Select2 formatter. */
export type Select2FormatResult = string | Element | DocumentFragment;
/**
 * Options passed to a Select2 query callback.
 */
export interface Select2QueryOptions {
    /** The element the query is for. */
    element?: Select2Element;
    /** The search term. */
    term?: string;
    /** The page number. */
    page?: number;
    /** Additional context. */
    context?: any;
    /** Callback invoked with the results. */
    callback?: (data: Select2Result) => void;
    /** Custom matcher function. */
    matcher?: (term: string, text: string, data?: any) => boolean;
}
/**
 * A single Select2 item.
 */
export interface Select2Item {
    /** Unique identifier of the select item. */
    id?: string;
    /** Display text. */
    text?: string;
    /** The source item. */
    source?: any;
    /** Icon class for the item. */
    icon?: IconClassName;
    /** CSS class(es) of the item. */
    css?: string;
    /** Child items. */
    children?: Select2Item[];
    /** Whether the item is disabled. */
    disabled?: boolean;
    /** Whether the item is locked. */
    locked?: boolean;
}
/**
 * The texts of the item that selects all the results of a multiple select, or clears them, see
 * {@link Select2Options.selectAll}. The item tells what it acts on: all the results, the ones that match what is typed,
 * or the ones that are shown, when there are more pages of results that are not loaded yet.
 */
export interface SelectAllOptions {
    /** The text of the item, e.g. "Select all". */
    text?: string;
    /** The text of the item when all the results are selected, e.g. "Clear all". */
    clearText?: string;
    /** The text of the item when something is typed, e.g. "Select all matching". */
    matchingText?: string;
    /** The text of the item when something is typed and all the results are selected, e.g. "Clear all matching". */
    clearMatchingText?: string;
    /** The text of the item when there are more results than the ones that are loaded, e.g. "Select shown". */
    shownText?: string;
    /** The text of the item when there are more results than the ones loaded, all selected, e.g. "Clear shown". */
    clearShownText?: string;
}
/**
 * Result of a Select2 query.
 */
export interface Select2Result {
    /** Whether the query failed. */
    hasError?: boolean;
    /** Error information. */
    errorInfo?: any;
    /** The result items. */
    results: Select2Item[];
    /** Whether there are more results. */
    more?: boolean;
    /** Additional context. */
    context?: any;
}
/**
 * Options for ajax-based Select2 queries.
 */
export interface Select2AjaxOptions extends RequestInit {
    /** Request headers. */
    headers?: Record<string, string>;
    /** The URL or a function returning it. */
    url?: string | ((term: string, page: number, context: any) => string);
    /** Delay in milliseconds before the ajax request. */
    quietMillis?: number;
    /** Callback that builds the request data. */
    data?: (term: string, page: number, context: any) => any;
    /** Callback that processes the response. */
    results?: (response: any, page: number, query: Select2QueryOptions) => Select2Result;
    /** Additional request parameters. */
    params?: (() => any) | any;
    /** Callback invoked when the ajax request fails.
     * @param response - The error response payload.
     * @param info - Additional error info. */
    onError?(response: any, info?: any): void | boolean;
    /** Callback invoked when the ajax request succeeds.
     * @param response - The success response payload. */
    onSuccess?(response: any): void;
}
/**
 * Options for the {@link Select2} widget.
 */
export interface Select2Options {
    /** The element to attach Select2 to. */
    element?: Select2Element;
    /** Width of the widget. */
    width?: string | (() => string);
    /** Minimum input length before searching. */
    minimumInputLength?: number;
    /** Maximum input length. */
    maximumInputLength?: number;
    /** Minimum results required to show the search box. */
    minimumResultsForSearch?: number;
    /** Maximum number of selectable items. */
    maximumSelectionSize?: number | (() => number);
    /** Placeholder text. */
    placeholder?: string;
    /**
     * Icon of the placeholder, e.g. the icon of the field or of the filter of an editor, which the control shows before
     * the placeholder text when nothing is selected.
     */
    placeholderIcon?: IconClassName;
    /** Placeholder option. */
    placeholderOption?: "first" | ((select: HTMLSelectElement) => HTMLOptionElement);
    /** Separator for multiple values. */
    separator?: string;
    /** Whether the selection can be cleared. */
    allowClear?: boolean;
    /** Whether multiple items can be selected. */
    multiple?: boolean;
    /** Whether to close the dropdown on select. */
    closeOnSelect?: boolean;
    /** Whether to open the dropdown on enter. */
    openOnEnter?: boolean;
    /** Callback that returns the id of an item. */
    id?: (item: any) => string;
    /** Custom matcher function. */
    matcher?: (term: string, text: string, data?: any) => boolean;
    /** Callback that sorts results. */
    sortResults?: (results: Select2Item[], container: HTMLElement, query: Select2QueryOptions) => Select2Item[];
    /** Formatter for ajax errors. */
    formatAjaxError?: (data: Select2Result, info?: any) => Select2FormatResult;
    /** Formatter for the matches count. */
    formatMatches?: (matches: number) => Select2FormatResult;
    /** Formatter for selected items. */
    formatSelection?: (data: Select2Item, container: HTMLElement, escapeMarkup: (markup: string) => string) => Select2FormatResult;
    /** Formatter for result items. */
    formatResult?: (result: Select2Item, container: HTMLElement, query: Select2QueryOptions, escapeMarkup: (markup: string) => string) => Select2FormatResult;
    /**
     * Formatter for the item that selects all the results of a checklist, or clears them when they are all selected,
     * see {@link selectAll}. It defaults to {@link formatResult}.
     */
    formatSelectAll?: (item: Select2Item, container: HTMLElement, query: Select2QueryOptions) => Select2FormatResult;
    /** Formatter for result CSS classes. */
    formatResultCssClass?: (data: Select2Item) => string;
    /** Formatter for selection CSS classes. */
    formatSelectionCssClass?: (item: Select2Item, container: HTMLElement) => string;
    /** Formatter for no-matches text. */
    formatNoMatches?: (input: string) => Select2FormatResult;
    /** Formatter for load-more text. */
    formatLoadMore?: (pageNumber: number) => Select2FormatResult;
    /** Formatter for searching text. */
    formatSearching?: () => Select2FormatResult;
    /** Formatter for input-too-long text. */
    formatInputTooLong?: (input: string, max: number) => Select2FormatResult;
    /** Formatter for input-too-short text. */
    formatInputTooShort?: (input: string, min: number) => Select2FormatResult;
    /** Formatter for selection-too-big text. */
    formatSelectionTooBig?: (limit: number) => Select2FormatResult;
    /** Callback that creates a search choice. */
    createSearchChoice?: (term: string) => Select2Item;
    /**
     * Adds an item at the top of the results of a multiple select, which selects them all, or clears the ones it shows
     * when they are all selected. The select adds the item itself, to the first page of results, when there is a result
     * it can select, and tells it apart by its identity, not by its id. It is rendered with {@link formatSelectAll}.
     *
     * It acts on the results that are loaded, which a search term filters, and its text tells which, see
     * {@link SelectAllOptions}: "Select all" when nothing is typed, "Select all matching" when something is, and
     * "Select shown" when the source pages its results, see `Select2Result.more`, and the pages that are not loaded yet
     * are not selected. The texts default to the ones of `SelectEditorTexts`.
     */
    selectAll?: boolean | SelectAllOptions;
    /**
     * Makes a multiple select a checklist: the results that are selected stay in the list, marked as selected, see
     * the `aria-selected` attribute of the results, e.g. for a check box that the styles or {@link formatResult} draw,
     * and a click on one of them unselects it, instead of selecting it again. It is usually used with
     * {@link selectionSummary}, as the choices of the selection would repeat the list, and {@link selectAll}.
     */
    checkList?: boolean;
    /**
     * Renders the selection of a multiple select as one element, e.g. a summary of the selected items, instead of a
     * choice for each item, which keeps the search field of the control after it. The items are kept for
     * {@link AbstractSelect2.data}. It does not change how the results behave, see {@link checkList}.
     * @param items - The selected items.
     * @param container - The element to render the selection in.
     */
    selectionSummary?: (items: Select2Item[], container: HTMLElement) => void;
    /** Position of the create-search-choice item. */
    createSearchChoicePosition?: string | ((list: Select2Item[], item: Select2Item) => void);
    /** Callback that initializes the selection. */
    initSelection?: (element: HTMLElement, callback: (data: any) => void) => void;
    /** Tokenizer function. */
    tokenizer?: (input: string, selection: Select2Item[], selectCallback: (data: Select2Item) => void, opts: Select2Options) => string;
    /** Token separators. */
    tokenSeparators?: string[];
    /** Query callback. */
    query?: (query: Select2QueryOptions) => void;
    /** Ajax options. */
    ajax?: Select2AjaxOptions;
    /** Static data. */
    data?: any;
    /** Tags for tag mode. */
    tags?: ((string | Select2Item)[]) | (() => (string | Select2Item)[]);
    /** Container CSS. */
    containerCss?: Record<string, string> | (() => Record<string, string>);
    /** Container CSS class. */
    containerCssClass?: string | (() => string);
    /** Dropdown CSS. */
    dropdownCss?: Record<string, string> | (() => Record<string, string>);
    /** Dropdown CSS class. */
    dropdownCssClass?: string | (() => string);
    /**
     * Whether the dropdown is as wide as its widest result, instead of as wide as the control, though never narrower
     * than the control, nor wider than the `max-width` that the styles give the `select2-drop-auto-width` class. It
     * keeps the widest width it took while it is open, so that it does not shrink as what is typed filters the results.
     */
    dropdownAutoWidth?: boolean;
    /** Callback that returns the dropdown parent. */
    dropdownParent?: (input: HTMLElement) => HTMLElement;
    /** Callback that adapts the container CSS class. */
    adaptContainerCssClass?: (cls: string) => string;
    /** Callback that adapts the dropdown CSS class. */
    adaptDropdownCssClass?: (cls: string) => string;
    /** Callback that escapes markup. */
    escapeMarkup?: (markup: string) => string;
    /** Placeholder for the search input. */
    searchInputPlaceholder?: string;
    /** Whether to select on blur. */
    selectOnBlur?: boolean;
    /** Whether to blur on change. */
    blurOnChange?: boolean;
    /** Padding for load-more. */
    loadMorePadding?: number;
    /** Callback that returns the next search term. */
    nextSearchTerm?: (selectedObject: Select2Item, currentSearchTerm: string) => string;
    /** Callback that populates results. */
    populateResults?: (container: HTMLElement, results: Select2Item[], query: Select2QueryOptions) => void;
    /** Callback that determines whether to focus the input. Defaults to not focusing the input
     * on touch devices, so that the virtual keyboard does not cover the dropdown. Hardware
     * keyboard input is still routed to the widget. */
    shouldFocusInput?: (instance: AbstractSelect2) => boolean;
}
/**
 * A searchable select widget ported from Select2.
 */
export declare class Select2 {
    private el;
    /**
     * Creates a Select2 widget.
     * @param opts - Select2 options.
     */
    constructor(opts?: Select2Options);
    private get instance();
    /**
     * Closes the dropdown.
     */
    close(): void;
    /**
     * Returns the container element.
     * @returns The container element.
     */
    get container(): HTMLElement;
    /**
     * Returns the dropdown element.
     * @returns The dropdown element.
     */
    get dropdown(): HTMLElement;
    /**
     * Destroys the Select2 instance.
     */
    destroy(): void;
    /**
     * Returns the current data.
     * @returns The selected item(s).
     */
    get data(): (Select2Item | Select2Item[]);
    /** Sets the current data.
     * @param value - The data to set. */
    set data(value: Select2Item | Select2Item[]);
    /**
     * Disables the Select2 widget.
     */
    disable(): void;
    /**
     * Enables or disables the Select2 widget.
     * @param enabled - Whether to enable.
     */
    enable(enabled?: boolean): void;
    /**
     * Focuses the search input.
     */
    focus(): void;
    /**
     * Whether the widget is focused.
     * @returns True when focused.
     */
    get isFocused(): boolean;
    /**
     * Whether the widget allows multiple selection.
     * @returns True when multiple.
     */
    get isMultiple(): boolean;
    /**
     * Whether the dropdown is open.
     * @returns True when open.
     */
    get opened(): boolean;
    /**
     * Opens the dropdown.
     * @returns True when opened.
     */
    open(): boolean;
    /**
     * Repositions the dropdown.
     */
    positionDropdown(): void;
    /**
     * Sets the read-only state.
     * @param value - Whether to enable read-only mode.
     */
    readonly(value?: boolean): void;
    /**
     * Returns the search input element.
     * @returns The search input.
     */
    get search(): HTMLInputElement;
    /**
     * Returns the current value.
     * @returns The value.
     */
    get val(): (string | string[]);
    /** Sets the current value.
     * @param value - The value to set. */
    set val(value: string | string[]);
    /**
     * Returns the Select2 instance attached to an element, or null.
     * @param el - The element.
     * @returns The Select2 instance, or null.
     */
    static getInstance(el: Select2Element): Select2;
    /** Default ajax options. */
    static readonly ajaxDefaults: Select2AjaxOptions;
    /** Default options for the Select2 widget. */
    static readonly defaults: Select2Options;
    /**
     * Highlights the matching portion of text for a search term.
     * @param text - The text to highlight.
     * @param term - The search term.
     * @returns The highlighted result.
     */
    static highlightMatch(text: string, term: string): Select2FormatResult;
    /**
     * Strips diacritics from a string for accent-insensitive matching.
     * @param str - The string to process.
     * @returns The string with diacritics removed.
     */
    static stripDiacritics(str: string): string;
}
export declare abstract class AbstractSelect2 {
    private _enabled;
    private _readonly;
    /** Whether the results were touched, when the click that follows selects what is highlighted, see handleDropdownClick. */
    protected _touchEvent: boolean;
    private _touchMoved;
    protected autofocus: boolean;
    container: HTMLElement;
    protected containerId: string;
    protected containerEventName: string;
    protected context: any;
    dropdown: HTMLElement;
    protected elementTabIndex: string;
    protected enabledInterface: boolean;
    protected id: (item: any) => string;
    protected nextSearchTerm: string;
    protected opts: Select2Options;
    protected propertyObserver: MutationObserver;
    protected queryCount: number;
    protected results: HTMLElement;
    protected resultsPage: number;
    search: HTMLInputElement;
    protected selection: HTMLElement;
    protected showSearchInput: boolean;
    /**
     * Whether an item is the one that selects all the results that are shown, or clears them, which the select adds
     * itself, see {@link Select2Options.selectAll}. Only a multiple select has one.
     */
    protected isSelectAllItem(item: Select2Item): boolean;
    /**
     * Returns the first page of results with the item that selects them all, when the select has one, see
     * {@link Select2Options.selectAll}. The results are not changed.
     * @param results - The first page of results.
     */
    protected withSelectAllItem(results: Select2Item[], more?: boolean): Select2Item[];
    /**
     * Handles Space while the dropdown is open, before it is typed in the search input, which it is when this returns
     * false, see {@link MultiSelect2}, whose checklist ticks the item that selects all the results with it.
     * @returns True when Space was handled.
     */
    protected handleSpace(): boolean;
    /**
     * Handles Enter while the dropdown is open, which selects the highlighted result, unless a select does otherwise, see
     * {@link MultiSelect2}, whose checklist accepts its selection with it, and closes.
     */
    protected handleEnter(): void;
    protected abstract createContainer(): HTMLElement;
    abstract data(value?: Select2Item | Select2Item[], triggerChange?: boolean): Select2Item | Select2Item[] | void;
    abstract focus(): void;
    abstract isFocused(): boolean;
    protected abstract initContainer(): void;
    protected abstract initSelection(): void;
    protected abstract onSelect(item: Select2Item, options?: {
        noFocus: boolean;
    }): void;
    protected abstract postprocessResults(data: Select2Result, initial: boolean, noHighlightUpdate?: boolean): void;
    abstract val(value?: string | string[]): string | string[];
    init(opts: Select2Options): void;
    destroy(): void;
    optionToData(element: HTMLOptionElement | HTMLOptGroupElement): Select2Item;
    protected select: HTMLSelectElement;
    protected handleDropdownMouseUp(e: Event): void;
    private handleDropdownTouchStartMoveEnd;
    private handleDropdownTouchMove;
    private handleDropdownTouchStartEnd;
    private handleDropdownClick;
    protected prepareOpts(opts: Select2Options): Select2Options;
    private handleMonitorFocus;
    private handleMonitorChange;
    private handleMonitorSync;
    /**
     * Monitor the original element for changes and update select2 accordingly
     */
    protected monitorSource(): void;
    protected triggerSelect(data: Select2Item): boolean;
    /**
     * Triggers the change event on the source element
     */
    protected triggerChange(details?: any): void;
    protected isInterfaceEnabled(): boolean;
    protected enableInterface(): boolean;
    enable(enabled?: boolean): void;
    disable(): void;
    readonly(enabled?: boolean): void;
    opened(): boolean;
    positionDropdown(): void;
    protected shouldOpen(): boolean;
    protected clearDropdownAlignmentPreference(): void;
    /**
     * Opens the dropdown
     *
     * @return {Boolean} whether or not dropdown was opened. This method will return false if, for example,
     * the dropdown is already open, or if the 'open' event listener on the element called preventDefault().
     */
    open(): boolean;
    /**
     * Performs the opening of the dropdown
     */
    /** The widest the dropdown was while it is open, see {@link Select2Options.dropdownAutoWidth}. */
    private autoDropWidth;
    protected opening(): void;
    close(): void;
    /**
     * Opens control, sets input value, and updates results.
     */
    protected externalSearch(term: string): void;
    protected clearSearch(): void;
    /**
     * Shows or hides the search box of the dropdown, which stays focusable when it is hidden, so that the keys still
     * reach the results. Only a select that has its search box in the dropdown has one, e.g. a single select, or a
     * checklist, see {@link Select2Options.checkList}.
     * @param showSearchInput - Whether to show the search box.
     */
    protected showSearch(showSearchInput: boolean): void;
    protected getMaximumSelectionSize(): any;
    protected ensureHighlightVisible(): void;
    protected findHighlightableChoices(): Element[];
    /** Whether the highlight was moved with the arrow keys since the dropdown was opened, see {@link tabSelects}. */
    protected highlightNavigated: boolean;
    /**
     * Whether Tab selects the highlighted result as it leaves the control: only when the user pointed at it, by typing a
     * search, which highlights a result that is found, or by moving the highlight with the arrow keys, so that opening
     * the dropdown and leaving it with Tab does not change the value to the result that happens to be highlighted. The
     * mouse does not count, as it often rests over the results by chance.
     */
    protected tabSelects(): boolean;
    /**
     * Leaves the control with Tab, or Shift+Tab, from its dropdown: closes it, which the select does before, and moves
     * the focus to the next element, or the previous one, from the control, as the search input is in the dropdown, at
     * the end of the page, from which the browser would move it.
     * @param e - The key event.
     * @param from - The element of the control that takes the focus, from which the focus moves.
     */
    protected tabOut(e: KeyboardEvent, from: HTMLElement): void;
    protected moveHighlight(delta: number): void;
    protected highlight(index?: number): number;
    protected removeHighlight(): void;
    protected touchMoved(): void;
    protected clearTouchMoved(): void;
    protected countSelectableResults(): number;
    protected highlightUnderEvent(event: Event): void;
    /** The page that is loading, and the number of the search it belongs to. */
    private loadingPage;
    /** The number of the search whose first page is not loaded yet. */
    private searchingQuery;
    protected loadMoreIfNeeded(): void;
    /**
     * Default tokenizer function which does nothing
     */
    protected tokenize(): string;
    protected handleSearchInput(): void;
    protected handleSearchFocus(): void;
    protected handleSearchBlur(): void;
    private handleExternalKeydown;
    /**
     * @param initial whether or not this is the call to this method right after the dropdown has been opened
     */
    protected updateResults(initial?: boolean): void;
    protected cancel(e?: Event): void;
    protected blur(): void;
    protected focusSearch(): void;
    protected selectHighlighted(options?: any): void;
    protected getPlaceholder(): string;
    protected getPlaceholderOption(): HTMLOptionElement;
    /**
     * Get the desired width for the container element.  This is
     * derived first from option `width` passed to select2, then
     * the inline 'style' on the original element, and finally
     * falls back to the jQuery calculated element width.
     */
    protected initContainerWidth(): void;
}
export declare class SingleSelect2 extends AbstractSelect2 {
    protected focusser: HTMLInputElement;
    createContainer(): HTMLElement;
    protected enableInterface(): boolean;
    protected opening(): void;
    close(): void;
    focus(): void;
    isFocused(): boolean;
    protected cancel(e?: Event): void;
    destroy(): void;
    initContainer(): void;
    protected clear(triggerChange?: boolean): void;
    /**
     * Sets selection based on source element's value
     */
    protected initSelection(): void;
    protected isPlaceholderOptionSelected(): boolean;
    protected prepareOpts(opts: Select2Options): Select2Options;
    protected getPlaceholder(): string;
    protected setPlaceholder(): void;
    protected postprocessResults(data: Select2Result, initial: boolean, noHighlightUpdate?: boolean): void;
    protected onSelect(data: Select2Item, options: any): void;
    protected updateSelection(data: Select2Item): void;
    val(val?: string, triggerChange?: boolean): string;
    protected clearSearch(): void;
    data(value?: Select2Item): (void | Select2Item);
}
export declare class MultiSelect2 extends AbstractSelect2 {
    /** The state of the selection over the results that are shown, for the item that selects them all. */
    private selectAllState;
    /** The selected items, when the selection is rendered as a summary instead of a choice for each item. */
    private summaryItems;
    /** The item that selects all the results, which the select adds to them, see {@link Select2Options.selectAll}. */
    private selectAllItem;
    /** The input that has the focus of a checklist while it is closed, see {@link Select2Options.checkList}. */
    protected focusser: HTMLInputElement;
    protected createContainer(): HTMLElement;
    protected prepareOpts(opts: Select2Options): Select2Options;
    protected selectChoice(choice: HTMLElement): void;
    destroy(): void;
    private searchContainer;
    private keydowns;
    protected initContainer(): void;
    /**
     * Initializes the container of a checklist, see {@link Select2Options.checkList}, which works as the one of a single
     * select: the focusser has the focus while it is closed, and opens it with the arrow keys, Enter or Space, or with
     * a key that is typed, which goes to the search box of the dropdown, which has the focus while it is open.
     */
    private initCheckListContainer;
    /**
     * Shows the button that clears the selection of a checklist when there is one, and the select allows it, see
     * {@link Select2Options.allowClear}, as the one of a single select.
     */
    private updateAllowClear;
    /**
     * Handles Backspace and Delete on a checklist, which has no choice for each item to remove one by one: Backspace
     * unticks the last item that was ticked, and Delete clears them all, as the clear button does, when the select allows
     * it, see {@link Select2Options.allowClear}.
     * @param key - The key.
     * @returns True when the key was handled.
     */
    protected handleRemoveKey(key: string): boolean;
    /** Clears the selection of a checklist, as its clear button does. */
    protected clearCheckList(): void;
    protected enableInterface(): boolean;
    protected initSelection(): void;
    protected clearSearch(): void;
    protected clearPlaceholder(): void;
    protected opening(): void;
    /** The minimum width the control had of its own before its dropdown was opened, see openingCheckList. */
    private minWidthBeforeOpen;
    /**
     * Opens the dropdown of a checklist, whose search box takes what was typed in the focusser, and the focus, as the one
     * of a single select does.
     */
    private openingCheckList;
    close(): void;
    focus(): void;
    isFocused(): boolean;
    protected updateSelection(data: Select2Item[]): void;
    /** The IDs of the choices {@link updateSelection} adds. */
    private addedIds;
    /**
     * Shows the items whose names are loaded, after the user selected or removed others while they were loading.
     * @param loaded - The items that are loaded.
     */
    mergeSelection(loaded: Select2Item[]): void;
    /** Whether there is a text in the search input that the user types, e.g. while the names of the values load. */
    private isTyping;
    /** Renders the selection in one element, as {@link Select2Options.selectionSummary} does, instead of choices. */
    private renderSelectionSummary;
    protected tokenize(): string;
    protected onSelect(data: Select2Item, options: any): void;
    protected cancel(e?: Event): void;
    protected addSelectedChoice(data: Select2Item): void;
    protected unselect(selected: HTMLElement): boolean;
    protected postprocessResults(data?: Select2Result, initial?: boolean, noHighlightUpdate?: boolean): void;
    /**
     * Updates the item that selects all the results, after the results or the selection change: its check state, the
     * text it shows, which becomes the one that clears them when they are all selected, and its label.
     */
    private updateSelectAllItem;
    /** Whether the source has more results than the ones that are loaded, by the last page of them that was loaded. */
    private resultsHaveMore;
    /**
     * What the item that selects all the results acts on: the ones that are shown, when there are more that are not
     * loaded yet, the ones that match what is typed, or all of them.
     */
    private getSelectAllScope;
    /**
     * The texts of the item that selects all the results, for what it acts on, see getSelectAllScope, with their
     * defaults, see {@link Select2Options.selectAll}.
     */
    private getSelectAllTexts;
    protected isSelectAllItem(item: Select2Item): boolean;
    protected withSelectAllItem(results: Select2Item[], more?: boolean): Select2Item[];
    /**
     * Space ticks, or unticks, the highlighted result of a checklist, as for a check box, and is typed in the search when
     * no result is highlighted, which is the case after something is typed, see postprocessResults, so that a space can
     * still be searched for after a word, e.g. "Dairy Products". It is the same whether the search input has the focus
     * or not, e.g. on a touch device with a hardware keyboard, where it does not get the focus on opening.
     */
    protected handleSpace(): boolean;
    /** Enter accepts the selection of a checklist, which Space and clicks make, and closes it. */
    protected handleEnter(): void;
    protected moveHighlight(delta: number): void;
    /**
     * Whether the selection is a checklist, which keeps the selected results in the list, and toggles them, see
     * {@link Select2Options.checkList}.
     */
    protected isChecklist(): boolean;
    /** The results that can be highlighted: a checklist keeps the ones that are selected, which a click toggles. */
    protected findHighlightableChoices(): Element[];
    protected handleDropdownMouseUp(e: Event): void;
    /** Unselects an item by its id, e.g. when the row of a checklist that is checked is clicked again. */
    protected unselectById(id: string): void;
    /** Returns the items of the results that the item that selects them all acts on, with their ids. */
    private getSelectAllItems;
    /**
     * Selects all the results that are shown, or clears them when they are all selected, as the item that selects them
     * all does, respecting the maximum number of items that can be selected.
     */
    private toggleSelectAll;
    protected getMaxSearchWidth(): number;
    /**
     * Sizes the search field of the choices, which the styles do: it takes the rest of the line after the choices, and
     * goes to a line of its own when too little is left. It used to be given a width in pixels, from the text typed and
     * the width of the container, which made a container whose width is not set, e.g. in a grid of fields, grow as the
     * user typed, so any width it has is removed.
     */
    protected resizeSearch(): void;
    protected getVal(): string[];
    protected setVal(val: string[]): void;
    protected buildChangeDetails(old: Select2Item[], current: Select2Item[]): {
        added: Select2Item[];
        removed: Select2Item[];
    };
    val(val?: string[], triggerChange?: boolean): string[];
    protected onSortStart(): void;
    protected onSortEnd(): void;
    data(): Select2Item[];
    data(values: Select2Item[], triggerChange?: boolean): void;
}
/** The combobox provider type. */
export type ComboboxType = "select2";
/** Result of a combobox formatter. */
export type ComboboxFormatResult = string | Element | DocumentFragment;
/**
 * A single item in a combobox.
 * @typeParam TSource - The source item type.
 */
export interface ComboboxItem<TSource = any> {
    /** Unique identifier of the combobox item. */
    id?: string;
    /** Display text. */
    text?: string;
    /** Icon class for the item. */
    icon?: IconClassName;
    /** The source item. */
    source?: TSource;
    /**
     * The local text key of the text of the item, which the editor localizes when it is told which field of an item
     * holds it, see `ComboboxCommonOptions.textKeyField`. An item whose text is not given has the text of its key.
     */
    textKey?: string;
    /**
     * The CSS class of the item, e.g. "text-danger", which the editors that show the class of an item add to it.
     */
    cssClass?: string;
    /** Whether the item is disabled. */
    disabled?: boolean;
    /** Whether the item only stands for a value that the source doesn't have, see `ComboboxOptions.keepUnlistedValues`. */
    unlisted?: boolean;
}
/**
 * Query passed to a combobox search callback.
 */
export interface ComboboxSearchQuery {
    /** The search term. */
    searchTerm?: string;
    /** List of ids to initialize the selection from. */
    idList?: string[];
    /** Number of items to skip. */
    skip?: number;
    /** Number of items to take. */
    take?: number;
    /** Whether to check for more results. */
    checkMore?: boolean;
    /** Whether this is an initial selection query. */
    initSelection?: boolean;
    /** Abort signal for cancelling the query. */
    signal?: AbortSignal;
}
/**
 * Result of a combobox search.
 * @typeParam TItem - The item type.
 */
export interface ComboboxSearchResult<TItem> {
    /** The matching items. */
    items: TItem[];
    /** Whether there are more results. */
    more: boolean;
}
/**
 * Options for the {@link Combobox}.
 * @typeParam TSource - The source item type.
 */
export interface ComboboxOptions<TSource = any> {
    /** Whether the selection can be cleared. */
    allowClear?: boolean;
    /** Callback that creates a search choice for arbitrary values. */
    createSearchChoice?: (s: string, results?: ComboboxItem<TSource>[]) => ComboboxItem<TSource>;
    /** The element to attach the combobox to. */
    element?: HTMLInputElement | HTMLSelectElement | Element[];
    /** Allow arbitrary values for items. */
    arbitraryValues?: boolean;
    /**
     * Whether a value that is set and is not found in the source is kept, and shown as it is with an exclamation icon, in
     * an `s-unlisted-value` element. Otherwise it is cleared.
     */
    keepUnlistedValues?: boolean;
    /** Formatter for the selected item. */
    formatSelection?: (item: ComboboxItem<TSource>) => ComboboxFormatResult;
    /** Formatter for result items. */
    formatResult?: (result: ComboboxItem<TSource>, container: HTMLElement, query: Select2QueryOptions) => ComboboxFormatResult;
    /** See `Select2Options.formatSelectAll`. */
    formatSelectAll?: (item: ComboboxItem<TSource>, container: HTMLElement, query: Select2QueryOptions) => ComboboxFormatResult;
    /** Minimum results required to show the search box. */
    minimumResultsForSearch?: number;
    /** Whether multiple items can be selected. */
    multiple?: boolean;
    /** Page size to use while loading or displaying results. */
    pageSize?: number;
    /** Placeholder text. */
    placeholder?: string;
    /** See `Select2Options.placeholderIcon`. */
    placeholderIcon?: IconClassName;
    /** Callback to get options specific to the combobox provider type. */
    providerOptions?: (type: ComboboxType, opt: ComboboxOptions) => any;
    /** Callback that performs the search. */
    search?: (query: ComboboxSearchQuery) => (PromiseLike<ComboboxSearchResult<ComboboxItem<TSource>>> | ComboboxSearchResult<ComboboxItem<TSource>>);
    /** Type delay for searching, default is 200. */
    typeDelay?: number;
    /** See `Select2Options.selectAll`. */
    selectAll?: boolean | SelectAllOptions;
    /** See `Select2Options.checkList`. */
    checkList?: boolean;
    /** See `Select2Options.selectionSummary`. */
    selectionSummary?: (items: ComboboxItem<TSource>[], container: HTMLElement) => void;
    /** CSS class(es) of the control that wraps the element. */
    containerCssClass?: string;
    /** CSS class(es) of the dropdown, which is appended to the body, not to the control. */
    dropdownCssClass?: string;
    /** See `Select2Options.dropdownAutoWidth`. */
    dropdownAutoWidth?: boolean;
    /** Callback that returns the CSS class(es) of a result. */
    formatResultCssClass?: (item: ComboboxItem<TSource>) => string;
}
/**
 * Finds an item by its ID, whose case can differ, as it doesn't matter for some databases.
 * @param items - The items.
 * @param id - The ID.
 */
export declare function findComboboxItem<TItem extends {
    id?: any;
}>(items: TItem[], id: string): TItem;
/** Finds the item of an ID among several, which can differ only by case, so the item of another one of them is not its item. */
export declare function findComboboxItemOf<TItem extends {
    id?: any;
}>(items: TItem[], id: string, idList: string[]): TItem;
/** The icon that tells that a value is not in the list. */
export declare function unlistedIcon(): HTMLElement;
/**
 * A combobox widget that provides searchable selection over a set of items.
 * @typeParam TItem - The item type.
 */
export declare class Combobox<TItem = any> {
    private el;
    /** Default combobox options. */
    static defaults: ComboboxOptions;
    /**
     * Creates a combobox.
     * @param opt - Combobox options.
     */
    constructor(opt: ComboboxOptions);
    private _selectionLoad?;
    private _selectionLoadError?;
    private keepsUnlisted;
    /**
     * Returns the current state of the initial selection load.
     * "idle" means there is no pending or failed load. It does not guarantee
     * that an item is currently selected.
     */
    get selectionLoadState(): "idle" | "loading" | "error";
    /**
     * Waits for the initial selection to load, if necessary.
     * @returns A promise that resolves when the selection is loaded or rejects
     * if loading fails or is aborted. It resolves immediately when there is no
     * pending load.
     */
    ensureSelectionLoaded(): Promise<void>;
    private resolveSelectionLoad;
    private rejectSelectionLoad;
    private createSelect2;
    /**
     * Aborts any pending search query.
     */
    abortPendingQuery(): void;
    private cancelSelectionLoad;
    /**
     * Aborts any pending initial selection query.
     */
    abortInitSelection(): void;
    private handleSelected;
    private discardInitSelection;
    /**
     * Disposes the combobox and cleans up its resources.
     */
    dispose(): void;
    /**
     * Returns the combobox container element.
     * @returns The container element.
     */
    get container(): HTMLElement;
    /**
     * Returns the combobox provider type.
     * @returns The provider type, or null.
     */
    get type(): ComboboxType;
    /**
     * Whether the combobox allows multiple selection.
     * @returns True when multiple.
     */
    get isMultiple(): boolean;
    /**
     * Returns the first selected item.
     * @returns The selected item.
     */
    getSelectedItem(): ComboboxItem;
    /**
     * Returns all selected items.
     * @returns The selected items.
     */
    getSelectedItems(): ComboboxItem[];
    /**
     * Returns the current value as a comma-separated string.
     * @returns The value.
     */
    getValue(): string;
    /**
     * Returns the current values as an array.
     * @returns The values.
     */
    getValues(): string[];
    /**
     * Sets the current value.
     * @param value - The value to set.
     * @param triggerChange - When true, triggers a change event.
     */
    setValue(value: string, triggerChange?: boolean): void;
    /**
     * Sets the current values.
     * @param value - The values to set.
     * @param triggerChange - When true, triggers a change event.
     */
    setValues(value: string[], triggerChange?: boolean): void;
    /**
     * Whether a selected value is shown as one that is not in the list, see {@link ComboboxOptions.keepUnlistedValues}.
     * @param id - The value, or none for any of the selected ones.
     */
    isUnlisted(id?: string): boolean;
    /**
     * Shows the current selection again, e.g. after the texts of the items are changed. It raises no change event.
     */
    refreshSelection(): void;
    /**
     * Closes the dropdown.
     */
    closeDropdown(): void;
    /**
     * Opens the dropdown.
     */
    openDropdown(): void;
    /**
     * Returns the combobox instance attached to an element, or null.
     * @param el - The element or collection.
     * @returns The combobox instance, or null.
     */
    static getInstance(el: Element | ArrayLike<Element>): Combobox;
}
/**
 * Strips diacritics from a string for accent-insensitive searching.
 * @param str - The string to process.
 * @returns The string with diacritics removed.
 */
export declare function stripDiacritics(str: string): string;
/**
 * Creates the editors of a form, where an editor may depend on one that is after it, so it is bound to its parent once all of
 * them are created.
 */
export declare function bindCascadesAfter(createEditors: () => void): void;
/**
 * Links a widget to a parent widget so that it reacts to the parent's changes,
 * typically used for cascading select editors.
 * @typeParam TParent - The parent widget type.
 */
export declare class CascadedWidgetLink<TParent extends Widget<any>> {
    private parentType;
    private widget;
    private parentChange;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a cascaded widget link.
     * @param parentType - Constructor of the parent widget type.
     * @param widget - The child widget to link.
     * @param parentChange - Callback invoked when the parent changes.
     */
    constructor(parentType: {
        new (...args: any[]): TParent;
    }, widget: Widget<any>, parentChange: (p1: TParent) => void);
    private _parentID;
    private _parentNode?;
    /**
     * Binds the link to the parent widget and subscribes to its change event.
     * @returns The parent widget, or null if not found.
     */
    bind(): TParent;
    /** Binds to a parent that was created after the widget, whose value the widget doesn't know yet. */
    bindLate(): void;
    /**
     * Unbinds the link from the parent widget.
     * @returns The parent node, or null.
     */
    unbind(): HTMLElement | null;
    /**
     * Returns the parent element id.
     * @returns The parent id.
     */
    get_parentID(): string;
    /**
     * Sets the parent element id and rebinds the link.
     * @param value - The parent id.
     */
    set_parentID(value: string): void;
}
/**
 * Common options shared by combobox-based editors.
 */
export interface ComboboxCommonOptions {
    /** Whether the selection can be cleared. */
    allowClear?: boolean;
    /** Whether arbitrary values are allowed, besides the items. */
    autoComplete?: boolean;
    /** Whether multiple items can be selected. */
    delimited?: boolean;
    /**
     * Minimum results required to show the search box. 0 shows it for any number of results, and a negative value,
     * e.g. -1, hides it permanently, see `AlwaysShowSearch` and `NeverShowSearch` of the attributes. When it is not set,
     * it is {@link ComboboxEditorDefaults.minimumResultsForSearch}.
     */
    minimumResultsForSearch?: number;
    /** Whether multiple items can be selected. */
    multiple?: boolean;
    /**
     * Whether a value that is not in the list of the editor, e.g. of an item that is not active any more, is kept, and
     * shown as it is with an exclamation icon, so that the user sees what is stored, and can clear it or select another.
     * Otherwise the editor clears it when it is set, e.g. while a dialog loads its record, which then saves it as empty.
     * There is no `selectedItem` for such a value. It is still cleared when the cascade or filter value changes. It has no
     * effect on an autocomplete editor, which accepts any value. When it is not set, it is
     * {@link ComboboxEditorDefaults.keepUnlistedValues}.
     */
    keepUnlistedValues?: boolean;
    /** Name of the item field containing the icon class. */
    iconField?: string;
    /**
     * Shows a multiple editor as a checklist, instead of a combobox with a choice for each selected item: the results
     * have check boxes, of which the ones that are selected stay in the list, the first item selects all the results
     * that are shown, or clears them, and the selection is shown as one summary, e.g. "A, B, C +2". It has no effect on a
     * single editor.
     */
    checkList?: boolean;
    /**
     * The icon of the placeholder, e.g. the icon of the field or of the filter, which the editor shows when nothing is
     * selected.
     */
    placeholderIcon?: IconClassName;
    /**
     * The field of an item, e.g. the column of a lookup, that holds its local text key, which the editor localizes, or
     * "text" when the text of an item is its key. When it is not set, the text of an item is shown as it is, which is
     * what a lookup or a list service does by default, as their texts are data, and may look like keys.
     */
    textKeyField?: string;
    /**
     * The field of an item, e.g. the column of a lookup, that holds its CSS class, e.g. "text-danger", which the editor
     * adds to the item in its results, as a class of the item itself does.
     */
    cssClassField?: string;
    /**
     * Whether a checklist, see {@link checkList}, has an item that selects all the results that are shown, or clears
     * them when they are all selected. Its text tells which: "Select all", "Select all matching" when something is
     * typed, or "Select shown" when there are more results than the ones that are loaded, e.g. of an asynchronous
     * source, whose results come in pages. Default is true.
     */
    selectAll?: boolean;
    /**
     * Whether the dropdown is as wide as its widest item, up to a limit that the styles give it, instead of as wide as
     * the control, which a narrow control, e.g. a quick filter, needs for the names of its items to fit. Default is
     * true for a checklist, see {@link checkList}, and false otherwise.
     */
    dropdownAutoWidth?: boolean;
    /**
     * How many of the selected items the summary of a checklist, see {@link checkList}, names before it counts the
     * rest, e.g. 3 for "A, B, C +2". Zero names none of them, and shows how many are selected, e.g. "4 selected", and
     * -1 names them all, and shows how many are selected at the end, e.g. "A, B, C, D (4)", of which the styles cut what
     * does not fit, see `SummaryCountOnly` and `SummaryNamesAll` of the attributes. The other negative values are
     * reserved for summaries to come, which name them all until then. When it is not set, or null, it is
     * {@link ComboboxEditorDefaults.maxSummaryItems}, which is -1.
     */
    maxSummaryItems?: number;
}
/**
 * Options for cascading and filtering combobox editors.
 */
export interface ComboboxFilterOptions {
    /** Id of the parent editor to cascade from. */
    cascadeFrom?: string;
    /** Field used for cascading. */
    cascadeField?: string;
    /** Value used for cascading. */
    cascadeValue?: any;
    /** Field used for filtering. */
    filterField?: string;
    /** Value used for filtering. */
    filterValue?: any;
}
/**
 * Options for in-place add functionality in combobox editors.
 */
export interface ComboboxInplaceAddOptions {
    /** Whether in-place add is enabled. */
    inplaceAdd?: boolean;
    /** Permission required for in-place add. */
    inplaceAddPermission?: string;
    /** Dialog type used for in-place add. */
    dialogType?: string | DialogType | PromiseLike<DialogType>;
    /** Whether the in-place add dialog opens as a panel. */
    openDialogAsPanel?: boolean;
}
/**
 * Options for the {@link ComboboxEditor}.
 */
export interface ComboboxEditorOptions extends ComboboxFilterOptions, ComboboxInplaceAddOptions, ComboboxCommonOptions {
}
/**
 * The defaults of the combobox editors, see {@link ComboboxEditor.defaults}, which an application can change once, e.g.
 * in its script initialization, before the editors are created. An option of an editor takes precedence over them.
 */
export interface ComboboxEditorDefaults {
    /**
     * The text of the empty item, which is the placeholder of an editor that has nothing selected, when the editor has
     * no placeholder of its own. Default is an empty string, which shows no text, but still lets the selection be
     * cleared, while `null` shows no placeholder, and does not let it be cleared. A callback is called each time it is
     * needed, so it can return a local text that is not loaded yet when the default is set, e.g. to show "--select--"
     * as before: `ComboboxEditor.defaults.emptyItemText = () => SelectEditorTexts.EmptyItemText`.
     */
    emptyItemText: string | (() => string);
    /** The default of {@link ComboboxCommonOptions.minimumResultsForSearch}. Not set by default, so the select shows a search box for any number of results. */
    minimumResultsForSearch?: number;
    /**
     * The default of {@link ComboboxCommonOptions.maxSummaryItems}. Default is -1, which names them all, with the count
     * of the selection after them.
     */
    maxSummaryItems: number;
    /** The default of {@link ComboboxCommonOptions.keepUnlistedValues}. Not set by default, which is false. */
    keepUnlistedValues?: boolean;
}
/**
 * Base editor that renders a searchable combobox over a set of items.
 * @typeParam P - Widget props type.
 * @typeParam TItem - The item type.
 */
export declare class ComboboxEditor<P, TItem> extends EditorWidget<P> implements ISetEditValue, IGetEditValue, IStringValue, IReadOnly {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /** Creates the default hidden input element for the combobox.
     * @returns The hidden input element. */
    static createDefaultElement(): HTMLInputElement;
    /** The hidden input element that backs the combobox editor. */
    readonly domNode: HTMLInputElement;
    private combobox;
    private _items;
    private _itemById;
    private _itemFilter;
    protected lastCreateTerm: string;
    /**
     * Creates a combobox editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Disposes the combobox, unbinds the cascade link and delegates to the base destroy.
     */
    destroy(): void;
    /**
     * Whether the editor has an asynchronous item source.
     * @returns True when async.
     */
    protected hasAsyncSource(): boolean;
    /**
     * Performs an asynchronous search.
     * @param query - The search query.
     * @returns A promise resolving to the search result.
     */
    protected asyncSearch(query: ComboboxSearchQuery): PromiseLike<ComboboxSearchResult<TItem>>;
    /**
     * Returns the current state of the initial selection load.
     * "idle" means there is no pending or failed load. It does not guarantee
     * that an item is currently selected.
     */
    get selectionLoadState(): "idle" | "loading" | "error";
    /**
     * Waits for the current initial selection load, if necessary.
     * @returns A promise that resolves when the selection is loaded or rejects
     * if loading fails or is aborted. It resolves immediately when there is no
     * pending load.
     */
    ensureSelectionLoaded(): Promise<void>;
    /**
     * Waits for the current initial selection load and returns the selected item.
     * @returns The selected item, or null when nothing is selected.
     */
    getSelectedItemAsync(): Promise<TItem>;
    /**
     * Waits for the current initial selection load and returns the selected items.
     * @returns The selected items.
     */
    getSelectedItemsAsync(): Promise<TItem[]>;
    /**
     * Returns the type delay for searching.
     * @returns The delay in milliseconds.
     */
    protected getTypeDelay(): any;
    /**
     * Returns the text for the empty item.
     * @returns The empty item text.
     */
    protected emptyItemText(): string;
    /**
     * Returns the page size for paged searches.
     * @returns The page size.
     */
    protected getPageSize(): number;
    /**
     * Returns the id field name.
     * @returns The id field.
     */
    protected getIdField(): any;
    /**
     * Returns the id of an item.
     * @param item - The item.
     * @returns The item id.
     */
    protected itemId(item: TItem): string;
    /**
     * Returns the text field name.
     * @returns The text field.
     */
    protected getTextField(): any;
    /**
     * Returns the display text of an item.
     * @param item - The item.
     * @returns The item text.
     */
    protected itemText(item: TItem): string;
    /**
     * Whether an item is disabled.
     * @param item - The item.
     * @returns True when disabled.
     */
    protected itemDisabled(item: TItem): boolean;
    /**
     * Gets the name of the icon field.
     * @returns The name of the icon field.
     */
    protected getIconField(): any;
    /**
     * Returns the icon of an item.
     * @param item - The item.
     * @returns The item icon.
     */
    protected itemIcon(item: TItem): IconClassName;
    /**
     * Maps an item to a combobox item.
     * @param item - The item.
     * @returns The combobox item.
     */
    protected mapItem(item: TItem): ComboboxItem;
    /**
     * Maps a list of items to combobox items.
     * @param items - The items.
     * @returns The combobox items.
     */
    protected mapItems(items: TItem[]): ComboboxItem[];
    /**
     * Whether the selection can be cleared.
     * @returns True when clear is allowed.
     */
    protected allowClear(): boolean;
    /**
     * Whether multiple items can be selected.
     * @returns True when multiple.
     */
    protected isMultiple(): boolean;
    /**
     * Aborts any pending search query.
     */
    protected abortPendingQuery(): void;
    /** The defaults of the combobox editors, see {@link ComboboxEditorDefaults}. */
    static readonly defaults: ComboboxEditorDefaults;
    /**
     * Returns the combobox options for this editor.
     * @returns Combobox options.
     */
    protected getComboboxOptions(): ComboboxOptions;
    /** The items of the IDs of a value, in its order. An editor with own values makes items for the ones it doesn't find. */
    private itemsOfValue;
    /** Shows the selection again after the texts of the items are changed. */
    protected refreshSelection(): void;
    /** The options of the editor that the comboboxes share, see {@link ComboboxCommonOptions}. */
    protected get comboboxOptions(): ComboboxCommonOptions;
    /** Whether the editor shows a multiple selection as a checklist, see {@link ComboboxCommonOptions.checkList}. */
    protected useCheckList(): boolean;
    /**
     * Gives a checklist its options: the check boxes and the item that selects all the results of the list, and the
     * summary that takes the place of the choice of each selected item.
     * @param opt - The options to change.
     */
    protected applyCheckList(opt: ComboboxOptions): void;
    /**
     * Puts the check box of a checklist before the results of an editor that sets its own `formatResult` after the
     * options of the base class, as it may be written for a single select, e.g. and be shown as a checklist by a filter.
     * A result that has a check box already is left as it is.
     */
    private keepCheckBoxes;
    /**
     * Renders a result of a checklist, with a check box before it, which the styles mark when it is selected.
     */
    protected formatCheckListResult(item: ComboboxItem, container: HTMLElement, query: Select2QueryOptions): import("@serenity-is/domwise").JSXElement;
    /**
     * Renders the item that selects all the results of a checklist, or clears them, with a check box, and a text that
     * the select keeps up to date.
     */
    protected formatSelectAll(item: ComboboxItem, container: HTMLElement, query: Select2QueryOptions): import("@serenity-is/domwise").JSXElement;
    /** Renders the icon of an item, when it has one, and its text, which the matching part of the search is marked in. */
    protected formatCheckListContent(item: ComboboxItem, query: Select2QueryOptions): string | DocumentFragment | Element | SVGElement;
    /**
     * Renders the selection of a checklist in one element, e.g. "A, B, C +2", with the full list in its tooltip, or
     * the placeholder of the editor, with {@link ComboboxCommonOptions.placeholderIcon}, when nothing is selected.
     */
    protected renderSelectionSummary(items: ComboboxItem[], container: HTMLElement): void;
    /**
     * Returns whether the value is delimited.
     * @returns True when delimited.
     */
    get_delimited(): boolean;
    /**
     * Returns the items in the editor.
     * @returns The items.
     */
    get items(): ComboboxItem<TItem>[];
    /** Sets the items in the editor.
     * @param value - The combobox items to set. */
    set items(value: ComboboxItem<TItem>[]);
    protected get itemById(): {
        [key: string]: ComboboxItem<TItem>;
    };
    protected set itemById(value: {
        [key: string]: ComboboxItem<TItem>;
    });
    /**
     * Clears all items from the editor.
     */
    clearItems(): void;
    /**
     * Adds an item to the editor.
     * @param item - The item to add.
     */
    addItem(item: ComboboxItem<TItem>): void;
    /** Whether values that are not in the list are kept, see {@link ComboboxCommonOptions.keepUnlistedValues}. */
    protected keepsUnlistedValues(): boolean;
    /**
     * Adds an option to the editor.
     * @param key - The option id.
     * @param text - The display text.
     * @param source - Optional source item.
     * @param disabled - Whether the option is disabled.
     */
    addOption(key: string, text: string, source?: any, disabled?: boolean): void;
    /**
     * Returns the field of an item that holds its local text key, see {@link ComboboxCommonOptions.textKeyField}, which
     * a lookup can also tell in its script, e.g. one of a table that keeps its texts as keys.
     */
    protected getTextKeyField(): string;
    /**
     * Returns the field of an item that holds its CSS class, see {@link ComboboxCommonOptions.cssClassField}, which a
     * lookup can also tell in its script.
     */
    protected getCssClassField(): string;
    /**
     * Returns the CSS class of an item, from the field that the editor or its source gives, see
     * {@link ComboboxCommonOptions.cssClassField}.
     */
    protected itemCssClass(item: any): string;
    /**
     * Returns the text of an item, localized when the editor says which field of it holds the local text key, see
     * {@link ComboboxCommonOptions.textKeyField}. An item may have no text of its own, only the key, in which case its
     * text is what the key gives, and the key itself when there is no text for it, as a key is readable enough. A null
     * or an empty text is no text, which the styles show as an empty cell, not as a missing one.
     */
    protected localizeItemText(text: string | null | undefined, source?: any): string;
    /**
     * Adds the in-place create button.
     * @param addTitle - Title for the add button.
     * @param editTitle - Title for the edit button.
     */
    protected addInplaceCreate(addTitle: string, editTitle: string): void;
    /**
     * Whether in-place add is enabled.
     * @returns True when enabled.
     */
    protected useInplaceAdd(): boolean;
    /**
     * Whether arbitrary values are allowed.
     * @returns True when auto-complete is enabled.
     */
    protected isAutoComplete(): boolean;
    /**
     * Returns a callback that creates a search choice for a term.
     * @param getName - Optional callback to get the name of an item.
     * @returns The search choice callback.
     */
    getCreateSearchChoice(getName: (z: any) => string): (s: string, results?: ComboboxItem<TItem>[]) => {
        id: string;
        text: string;
    };
    /**
     * Sets the edit value from a source object.
     * @param source - The source object.
     * @param property - The property item.
     */
    setEditValue(source: any, property: PropertyItem): void;
    /**
     * Gets the edit value into a target object.
     * @param property - The property item.
     * @param target - The target object.
     */
    getEditValue(property: PropertyItem, target: any): void;
    /**
     * Returns the combobox container element.
     * @returns The container element.
     */
    protected getComboboxContainer(): HTMLElement;
    /**
     * Returns the items in the editor.
     * @returns The items.
     */
    protected get_items(): ComboboxItem<TItem>[];
    /**
     * Returns the item-by-id map.
     * @returns The item map.
     */
    protected get_itemByKey(): {
        [key: string]: ComboboxItem<TItem>;
    };
    /**
     * Filters items by text, matching the term against the item text.
     * @param items - The items to filter.
     * @param getText - Callback that returns the text of an item.
     * @param term - The search term.
     * @returns The filtered items.
     */
    static filterByText<TItem>(items: TItem[], getText: (item: TItem) => string, term: string): TItem[];
    /**
     * Returns the current value.
     * @returns The value.
     */
    get_value(): string;
    /**
     * Returns the current value.
     * @returns The value.
     */
    get value(): string;
    /**
     * Sets the current value.
     * @param value - The value to set.
     */
    set_value(value: string): void;
    /** Sets the current value.
     * @param v - The single value to set. */
    set value(v: string);
    /**
     * Returns the currently selected item.
     * @returns The selected item, or null.
     */
    get selectedItem(): TItem;
    /**
     * Returns the currently selected items.
     * @returns The selected items.
     */
    get selectedItems(): TItem[];
    /**
     * Returns the current values.
     * @returns The values.
     */
    protected get_values(): string[];
    /**
     * Returns the current values.
     * @returns The values.
     */
    get values(): string[];
    /**
     * Sets the current values.
     * @param value - The values to set.
     */
    protected set_values(value: string[]): void;
    /** Sets the current values.
     * @param value - The array of selected values to set. */
    set values(value: string[]);
    /**
     * Returns the display text of the current selection.
     * @returns The text.
     */
    protected get_text(): string;
    /**
     * Returns the display text of the current selection.
     * @returns The comma-joined display text of the selected item(s). */
    get text(): string;
    /**
     * Returns whether the editor is read-only.
     * @returns True when read-only.
     */
    get_readOnly(): boolean;
    private updateInplaceReadOnly;
    /**
     * Sets whether the editor is read-only.
     * @param value - True to enable read-only mode.
     */
    set_readOnly(value: boolean): void;
    /**
     * Returns the cascade value from a parent widget.
     * @param parent - The parent widget.
     * @returns The cascade value.
     */
    protected getCascadeFromValue(parent: Widget<any>): any;
    protected cascadeLink: CascadedWidgetLink<Widget<any>>;
    /**
     * Sets the cascade-from parent id.
     * @param value - The parent id.
     */
    protected setCascadeFrom(value: string): void;
    /**
     * Returns the cascade-from parent id.
     * @returns The parent id.
     */
    protected get_cascadeFrom(): string;
    /**
     * Returns the cascade-from parent id.
     * @returns The parent id.
     */
    get cascadeFrom(): string;
    /**
     * Sets the cascade-from parent id.
     * @param value - The parent id.
     */
    protected set_cascadeFrom(value: string): void;
    /** Sets the cascade-from parent id.
     * @param value - The parent editor id to cascade from. */
    set cascadeFrom(value: string);
    /**
     * Returns the cascade field name.
     * @returns The cascade field.
     */
    protected get_cascadeField(): string;
    /**
     * Returns the cascade field name.
     * @returns The cascade field.
     */
    get cascadeField(): string;
    /**
     * Sets the cascade field name.
     * @param value - The cascade field.
     */
    protected set_cascadeField(value: string): void;
    /** Sets the cascade field name.
     * @param value - The field name used for cascading. */
    set cascadeField(value: string);
    /**
     * Returns the cascade value.
     * @returns The cascade value.
     */
    protected get_cascadeValue(): any;
    /**
     * Returns the cascade value.
     * @returns The cascade value.
     */
    get cascadeValue(): any;
    /**
     * Sets the cascade value and refreshes items.
     * @param value - The cascade value.
     */
    protected set_cascadeValue(value: any): void;
    /** Sets the cascade value.
     * @param value - The cascade value to filter by. */
    set cascadeValue(value: any);
    /**
     * Returns the filter field name.
     * @returns The filter field.
     */
    /**
     * A filter of the items that the editor offers, e.g. the ones that suit the value of another field. It doesn't
     * change the items, so the selected one is still shown when it doesn't pass. It applies to the editors whose items
     * are in place, e.g. a select editor, not to the ones that search them on the server.
     */
    get itemFilter(): (item: ComboboxItem<TItem>) => boolean;
    set itemFilter(value: (item: ComboboxItem<TItem>) => boolean);
    protected get_filterField(): string;
    /**
     * Returns the filter field name.
     * @returns The filter field.
     */
    get filterField(): string;
    /**
     * Sets the filter field name.
     * @param value - The filter field.
     */
    protected set_filterField(value: string): void;
    /** Sets the filter field name.
     * @param value - The field name used for filtering. */
    set filterField(value: string);
    /**
     * Returns the filter value.
     * @returns The filter value.
     */
    protected get_filterValue(): any;
    /**
     * Returns the filter value.
     * @returns The filter value.
     */
    get filterValue(): any;
    /**
     * Sets the filter value and refreshes items.
     * @param value - The filter value.
     */
    protected set_filterValue(value: any): void;
    /** Sets the filter value.
     * @param value - The filter value to apply. */
    set filterValue(value: any);
    /**
     * Filters items by the cascade value.
     * @param items - The items to filter.
     * @returns The filtered items.
     */
    protected cascadeItems(items: TItem[]): TItem[];
    /**
     * Filters items by the filter value.
     * @param items - The items to filter.
     * @returns The filtered items.
     */
    protected filterItems(items: TItem[]): TItem[];
    /**
     * Refreshes the items in the editor.
     */
    protected updateItems(): void;
    /**
     * Returns the dialog type used for in-place add.
     * @returns The dialog type.
     */
    protected getDialogType(): DialogType | PromiseLike<DialogType>;
    /** [DEPRECATED] Override getDialogType() instead */
    protected getDialogTypeKey(): string;
    /**
     * Creates an edit dialog for in-place add.
     * @param callback - Callback invoked with the created dialog.
     */
    protected createEditDialog(callback: (dlg: IEditDialog) => void): void;
    /** Callback invoked to initialize a new entity for in-place add. */
    onInitNewEntity: (entity: TItem) => void;
    /**
     * Initializes a new entity with cascade/filter values.
     * @param entity - The new entity.
     */
    protected initNewEntity(entity: TItem): void;
    /**
     * Sets the edit dialog to read-only.
     * @param dialog - The dialog.
     */
    protected setEditDialogReadOnly(dialog: any): void;
    /**
     * Hook invoked when the edit dialog data changes.
     */
    protected editDialogDataChange(): void;
    /**
     * Sets the search term on a new entity.
     * @param entity - The new entity.
     * @param term - The search term.
     * @param dialog - The edit dialog.
     */
    protected setTermOnNewEntity(entity: TItem, term: string, dialog: any): void;
    /**
     * Handles the in-place create button click.
     * @param e - The click event.
     */
    protected inplaceCreateClick(e: Event): void;
    /** Opens the combobox dropdown. */
    openDropdown(): void;
    /** Whether the in-place add dialog opens as a panel. */
    openDialogAsPanel: boolean;
}
/**
 * An editor that renders a select of items from a static list.
 * @typeParam P - Widget props type.
 */
export declare class SelectEditor<P extends SelectEditorOptions = SelectEditorOptions> extends ComboboxEditor<P, ComboboxItem> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /**
     * Creates a select editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Returns the items to display in the editor.
     * @returns The list of items.
     */
    getItems(): any[];
    /**
     * Replaces the items of the editor, e.g. when they depend on the value of another field. The value is kept while
     * it is one of the new items, or when the editor keeps the ones that are not in the list, see `keepUnlistedValues`, and
     * cleared otherwise.
     * @param items - The items, as for {@link SelectEditorOptions.items}.
     */
    setItems(items: any[]): void;
    /**
     * Returns the text for the empty option.
     * @returns The empty option text.
     */
    protected emptyItemText(): string;
    /**
     * Loads the configured items into the editor.
     */
    updateItems(): void;
}
/**
 * Options for the {@link SelectEditor}.
 */
export interface SelectEditorOptions extends ComboboxCommonOptions {
    /**
     * Items to display; each is a value, a [value, text] pair, or an object with the fields of a combobox item, e.g.
     * `{ id, text, textKey, icon }`, whose text key is localized when the editor gives its field, see
     * {@link ComboboxCommonOptions.textKeyField}.
     */
    items?: any[];
    /** Text for the empty option. */
    emptyOptionText?: string;
}
/**
 * Base widget that owns a {@link FilterStore} and reacts to its changes.
 * @typeParam P - Widget props type.
 */
export declare class FilterWidgetBase<P = {}> extends Widget<P> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    private store;
    private onFilterStoreChanged;
    /**
     * Creates a filter widget base.
     * @param props - Widget props.
     */
    constructor(props: WidgetProps<P>);
    /**
     * Cleans up the filter store subscription.
     */
    destroy(): void;
    /**
     * Hook invoked when the filter store changes.
     */
    protected filterStoreChanged(): void;
    /**
     * Returns the filter store.
     * @returns The filter store.
     */
    get_store(): FilterStore;
    /**
     * Sets the filter store and subscribes to its changes.
     * @param value - The filter store.
     */
    set_store(value: FilterStore): void;
}
/**
 * A bar that displays the effective filter and lets users edit or reset it.
 * @typeParam P - Widget props type.
 */
export declare class FilterDisplayBar<P = {}> extends FilterWidgetBase<P> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Renders the filter display bar contents.
     * @returns The rendered content.
     */
    protected renderContents(): any;
    /**
     * Updates the display when the filter store changes.
     */
    protected filterStoreChanged(): void;
    /**
     * Creates a toolbar button that opens the filter dialog.
     * @param opt - Tool button overrides.
     * @returns Tool button definition.
     */
    static createToolButton(opt: Partial<ToolButtonProps>): ToolButton;
}
/**
 * Options for the {@link GridRowSelectionMixin}.
 */
export interface GridRowSelectionMixinOptions {
    /**
     * A function that determines whether an item can be selected.
     */
    selectable?: (item: any) => boolean;
    /**
     * Whether the checkbox of a group row selects all the rows of the group, and deselects them when
     * they are all selected. Defaults to `true`. Set it to `false` for the views that don't have the
     * rows of a group on the client, like a virtual scroll view, where the checkbox is hidden anyway
     * because the ids of the rows are not known, or when the groups should not be selectable at all.
     */
    selectGroups?: boolean;
}
/**
 * The state of the checked rows of a grid, as {@link GridRowSelectionMixin.getSelectionState} reports it.
 */
export interface GridRowSelectionState {
    /** The keys of the checked rows, which may be on the pages the grid does not show. */
    keys: string[];
    /** The number of the checked rows, which is the length of {@link GridRowSelectionState.keys}. */
    count: number;
    /** The number of the checked rows that the page the grid shows has, e.g. to tell it apart from the rest. */
    onPage: number;
    /** The number of the rows of the page that can be checked, e.g. to tell whether all of them are. */
    selectableOnPage: number;
}
/**
 * A mixin that adds multi (checkbox) row selection behavior to a data grid,
 * including a select-all header checkbox.
 */
export declare class GridRowSelectionMixin {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /** The id of the column that shows the checkboxes of the rows, which the mixin creates. */
    static get selectColumnId(): string;
    /**
     * Formats a cell of the column of the checkboxes that select the rows, and is also what tells that
     * column apart from the others, see {@link isSelectColumn}. It is a static method, instead of a closure
     * of {@link createSelectColumn}, so that the same function is the format of every such column, and the
     * column can be found whatever its id is.
     * @param ctx - The formatter context.
     * @returns The check box of the row, or an empty string for a row that has none.
     */
    static formatSelectItem(ctx: FormatterContext): FormatterResult;
    /**
     * The css class of the rows that are checked, which is not the one the selection models of the grid
     * add to the cells of a selection range, so the two can be styled apart.
     */
    static readonly checkedRowClass = "checked-row";
    private idField;
    private include;
    private grid;
    private options;
    /** What the view used to tell the css classes of a row before the mixin, restored when it is destroyed. */
    private itemMetadata;
    /**
     * Notified with the state of the checked rows, after every change of them, e.g. to enable or disable
     * the actions of a bar that acts on them. A mixin that replaces another one for the same grid keeps the
     * subscribers of it, as the rows are the same ones, so a widget that was given the one before it goes
     * on being told about them.
     */
    onSelectionChanged: PubSub<GridRowSelectionState>;
    /**
     * Creates a new GridRowSelectionMixin for the given grid.
     * @param grid - The data grid to attach the mixin to.
     * @param options - Optional mixin options.
     */
    constructor(grid: IDataGrid, options?: GridRowSelectionMixinOptions);
    /**
     * Returns the mixin attached to a grid, if it has one, e.g. for the column that shows the checkboxes,
     * or for a widget that acts on the checked rows.
     * @param grid - The data grid, or the sleek grid of it.
     * @returns The mixin, or `null` when the grid has none.
     */
    static tryGetInstance(grid: IDataGrid | ISleekGrid): GridRowSelectionMixin | null;
    /**
     * Detaches the mixin from the grid and cleans up event subscriptions.
     */
    destroy(): void;
    private handleGridClick;
    /**
     * Key handler that toggles the checkbox of the active row on Space, like clicking it. With cell navigation,
     * the cursor has to be on the checkbox; when the grid navigates rows (`enableCellNavigation: "row"`), the
     * cursor is the row, so Space, or X as in a mail client, toggles it from any column.
     * @param e - Cell keyboard event from the grid's `onKeyDown`.
     */
    private handleGridKeyDown;
    /**
     * Returns the index of the select column of the grid.
     * @param grid - The grid, defaults to the one of the mixin.
     * @returns The index of the column, or `null` when the grid has no select column.
     */
    private getSelectColumnIndex;
    /**
     * Selects or deselects a row, or all the rows of a group, and refreshes the grid.
     * @param item - The item of the row, or the group of the row of a group.
     * @returns `true` if the selection changed, `false` when the row can't be selected.
     */
    private toggleSelection;
    /**
     * Refreshes the rows after a change of the selection, and the state of the select all button.
     */
    private refreshSelection;
    /**
     * Collects the rows of a group and of its subgroups, by the id of the rows, keeping the last of
     * the rows with the same id.
     * @param group - The group to collect the rows of.
     * @param rows - The rows collected so far.
     * @returns The rows, by their id.
     */
    private collectGroupRows;
    /**
     * Returns the ids of the rows of a group that can be selected, so that the checkbox of the row of the
     * group can select and deselect them.
     * @param group - The group of the row.
     * @returns The ids, or `null` when the group can't be selected, or the view has none of its rows, e.g.
     * when it gets them from the server only as they are needed.
     */
    private getGroupIds;
    /**
     * Returns the state of the checkbox of the row of a group.
     * @param group - The group of the row.
     * @returns The css classes of the checkbox, or `null` when the group can't be selected.
     */
    private getGroupCheckBoxCssClass;
    /**
     * Whether the item of a row is in the selection, which is by its key, as the rows of the view may be
     * refreshed, and their items may be new objects.
     * @param item - The item of the row, which may be a group or a totals row, which have no id.
     */
    private isSelected;
    private handleHeaderClick;
    /**
     * Does what a click on the select all button in the header of the checkboxes does: unchecks all the rows when
     * some are checked, and otherwise checks the rows of the page that can be checked. It is for another view of
     * the rows that has a select all of its own, e.g. the cards of a card view.
     */
    toggleSelectAll(): void;
    /**
     * Whether the row of an item is checked.
     * @param item - The item of the row.
     */
    isItemSelected(item: any): boolean;
    /**
     * Whether the row of an item can be checked: a data row that the `selectable` option of the mixin allows.
     * @param item - The item of the row.
     */
    canSelectItem(item: any): boolean;
    /**
     * Checks or unchecks the row of an item, repaints the rows and tells the subscribers of the checked rows, as a
     * click on its checkbox does. It is for another view of the rows that has checkboxes of its own, e.g. the cards
     * of a card view.
     * @param item - The item of the row.
     * @param selected - Whether it is checked.
     * @returns Whether the checked rows changed.
     */
    setItemSelected(item: any, selected: boolean): boolean;
    /**
     * Returns the state of the checked rows, including the ones the page the grid shows does not have.
     */
    getSelectionState(): GridRowSelectionState;
    /**
     * Updates the checked state of the select-all header button based on the
     * current selection, and tells the subscribers of its change.
     */
    updateSelectAll(): void;
    /**
     * Clears the checked rows, and repaints the rows, so that the check boxes and the rows that are told
     * apart by {@link checkedRowClass} are shown unchecked right away.
     */
    clear(): void;
    /**
     * Clears the checked rows, and refreshes the grid view, e.g. after the rows are changed, so that the
     * groups and the filters of the view are applied again, as well as the check boxes of the rows.
     */
    resetCheckedAndRefresh(): void;
    /**
     * Selects the items with the given keys, keeping any existing selection.
     * @param keys - The keys of the items to select.
     */
    selectKeys(keys: string[]): void;
    /**
     * Returns the keys of the currently selected items.
     * @returns The selected keys.
     */
    getSelectedKeys(): string[];
    /**
     * Returns the selected keys parsed as 32-bit integers.
     * @returns The selected keys as int32 values.
     */
    getSelectedAsInt32(): number[];
    /**
     * Returns the selected keys parsed as 64-bit integers.
     * @returns The selected keys as int64 values.
     */
    getSelectedAsInt64(): number[];
    /**
     * Replaces the current selection with the items having the given keys.
     * @param keys - The keys of the items to select.
     */
    setSelectedKeys(keys: string[]): void;
    /** The rows of the last answer of the server and what was asked for, see {@link handleDataChanged}. */
    private loaded;
    /**
     * The ids of the rows of the page that can be selected and pass the filters in the browser, with the ones in
     * collapsed groups and under collapsed rows of a tree, as they are part of what the user sees.
     */
    private getListedIds;
    /**
     * Unchecks the rows that are gone after a refresh of the same page, e.g. as they were deleted. The ones of other
     * pages stay checked, as do the ones that another filter hides.
     */
    private handleDataChanged;
    private isSelectable;
    /**
     * Whether a column is the column of the checkboxes that select the rows of this mixin, which is a
     * utility column of the grid and not a data column, e.g. for the column picker or an export that leaves
     * it out. The column is told apart by its format function, which {@link formatSelectItem} sets, rather
     * than by its id, as a columns class can declare it with a `RowSelectionColumn` attribute of the server.
     * A column of the radio buttons of {@link GridRadioSelectionMixin} has an id of its own, so it is not
     * taken for this one.
     * @param column - The column to check.
     */
    static isSelectColumn(column: Column): boolean;
    /**
     * Creates a checkbox select column for the grid, including a select-all header.
     * @param getMixinOrOptions - A function that returns the mixin instance, or the options of the column.
     * When it is omitted, the mixin of the grid that is being rendered is used, which
     * {@link GridRowSelectionMixin.tryGetInstance} finds, so a grid that creates its mixin can just add
     * this column.
     * @param columnOptions - Optional column options to merge into the select column, when the first
     * argument is the function that returns the mixin.
     * @returns The select column definition.
     */
    static createSelectColumn(columnOptions?: Partial<Column>): Column;
    static createSelectColumn(getMixin?: () => GridRowSelectionMixin, columnOptions?: Partial<Column>): Column;
}
/** Where a record is in a list that can be stepped through, see {@link RecordNavigationSource}. */
export interface RecordPosition {
    /** The index of the record among all the records of the list, the first one being 0, also when the list has pages. */
    index: number;
    /** The number of records in the list, in all its pages; null when it is not known. */
    total: number | null;
    /** Whether there is a record before it. */
    hasPrevious: boolean;
    /** Whether there is a record after it. */
    hasNext: boolean;
}
/**
 * A list of records that a dialog can step through with its previous and next record buttons, e.g. the grid or the
 * view the dialog was opened from, see `EntityDialog.navigationSource`. `DataGrid` is one.
 */
export interface RecordNavigationSource {
    /**
     * Returns where the record with the ID is in the list, or null when it is not in the list, or the list can't be
     * stepped through now.
     * @param entityId - The ID of the record.
     */
    getRecordPosition(entityId: any): RecordPosition | null;
    /**
     * Returns the ID of the record before or after the one with the ID; null when there is none. It can be a promise,
     * e.g. when the record is in another page of the list that has to be loaded first.
     * @param entityId - The ID of the record.
     * @param direction - -1 for the record before it, 1 for the one after it.
     * @param lastIndex - The index the record had when it was last in the list, see `RecordPosition.index`, to step
     * from when it is not in the list any more, e.g. as it was deleted, or does not match the filters after a save.
     */
    getAdjacentRecordId(entityId: any, direction: -1 | 1, lastIndex?: number): any | PromiseLike<any>;
    /**
     * Calls the handler whenever the records of the list change, e.g. when it is loaded again, so that the dialog
     * shows where its record is now. Optional.
     * @param handler - The handler.
     * @returns A function that stops calling it.
     */
    subscribeRecordsChanged?(handler: () => void): () => void;
}
/** Whether an object is a {@link RecordNavigationSource}. */
export declare function isRecordNavigationSource(obj: any): obj is RecordNavigationSource;
/**
 * Options of a {@link DataGrid} that place its title and toolbar buttons outside the grid, e.g. in the header of
 * its page. Without them the grid renders its title and all of its buttons inside its own element.
 */
export interface DataGridOptions {
    /**
     * Where the title of the grid goes: an element or a selector it is appended to, or a callback that receives
     * the title element (`div.grid-title`) to place it. A title the callback leaves detached is not shown, while
     * getTitle and setTitle still work. The grid removes a title placed outside it when it is destroyed.
     */
    titleElement?: HTMLElement | string | ((title: HTMLElement) => void);
    /**
     * Called with each toolbar button of the grid, before it is added to the toolbar, so it can be placed somewhere
     * else, e.g. the add button in the header of the page. A button the callback leaves detached goes into the
     * toolbar. See ToolbarOptions.buttonElement.
     */
    buttonElement?: (button: HTMLElement, tb: ToolButton) => void;
    /**
     * Whether the grid hides the refresh button of its toolbar when it has a pager, as the pager has a reload button
     * that does the same. The default is `DataGrid.defaultOptions.hideRefreshWithPager`.
     */
    hideRefreshWithPager?: boolean;
}
/**
 * Arguments for auto register callback
 */
export interface AutoRegisterArgs<P = any, T = any> {
    pluginType: {
        new (props: P): T;
    };
    /** Set to true to cancel the auto register process for this grid / dataGrid */
    cancel: boolean;
    /** The data grid instance if available */
    dataGrid?: DataGrid<any> | null;
    /** The ISleekGrid instance */
    sleekGrid?: ISleekGrid;
    /**
     * Options that can be modified by the callback, which are passed to the plugin/mixin constructor.
     * Note that the options set here only applies to the auto registered instance and
     * not to any manually created instance.
     */
    options: Partial<P>;
}
export type AutoRegisterHandler<P = any, T = any> = (args: AutoRegisterArgs<P, T>) => void;
/**
 * Minimal storage abstraction used for grid persistence.
 * Implementations may be synchronous (localStorage) or asynchronous.
 */
export interface SettingStorage {
    /**
     * Retrieves a stored value by key.
     * @param key - Storage key.
     * @returns Stored value or a promise that resolves to it.
     */
    getItem(key: string): string | Promise<string>;
    /**
     * Persists a value under the given key.
     * @param key - Storage key.
     * @param value - Value to store.
     * @returns Void or a promise that resolves when the write completes.
     */
    setItem(key: string, value: string): void | Promise<void>;
    /**
     * Removes the value of the given key, e.g. when the settings of a grid are reset, see DataGrid.resetSettings. A
     * storage without it gets a null value, which it may delete, and which a grid does not restore.
     * @param key - Storage key.
     * @returns Void or a promise that resolves when the removal completes.
     */
    removeItem?(key: string): void | Promise<void>;
}
/**
 * Persisted state for a single grid column.
 */
export interface PersistedGridColumn {
    /** Column identifier (matches {@link Column.id}). */
    id: string;
    /** Persisted width in pixels. */
    width?: number;
    /** Whether the user resized the column while the columns were fit to the width of the grid, which keeps its width. */
    fixed?: boolean;
    /** Sort order and direction; positive for ascending, negative for descending. */
    sort?: number;
    /** Whether the column is visible. */
    visible?: boolean;
    /** Frozen / pinned state of the column. */
    pin?: "start" | "end" | false;
}
/**
 * Snapshot of grid state that can be persisted and later restored.
 */
export interface PersistedGridSettings {
    /** Flags that indicate which parts of the settings were persisted. */
    flags?: Omit<GridPersistenceFlags, "restoreOptions">;
    /** Columns revision at the time the snapshot was saved (0 or undefined means no revision). */
    columnsRevision?: number;
    /** Column state (order, width, visibility, pinning, sort). */
    columns?: PersistedGridColumn[];
    /** Advanced filter panel items. */
    filterItems?: FilterLine[];
    /** Quick filter widget states keyed by field name. */
    quickFilters?: {
        [key: string]: any;
    };
    /** Concatenated display text for active quick filters. */
    quickFilterText?: string;
    /** Field selected in the quick search input. */
    quickSearchField?: QuickSearchField;
    /** Text entered in the quick search input. */
    quickSearchText?: string;
    /** Whether the include-deleted toggle was pressed. */
    includeDeleted?: boolean;
    /**
     * Whether the columns are fit to the width of the grid (`forceFitColumns`), e.g. from the Fit Columns to View toggle
     * of the header menu. Only stored for a grid with `forceFitLimits`, as turning the classic fitting off does not give
     * the columns their widths back.
     */
    fitColumns?: boolean;
}
/**
 * Flags controlling which parts of grid state are persisted.
 * Unspecified flags fall back to {@link defaultGridPersistenceFlags}.
 */
export interface GridPersistenceFlags {
    /** Column pinning state. Defaults to persist unless explicitly set to false. */
    columnPinning?: boolean;
    /** Column widths. Defaults to persist unless explicitly set to false. */
    columnWidths?: boolean;
    /** Column visibility. Defaults to persist unless explicitly set to false. */
    columnVisibility?: boolean;
    /** Sort columns. Defaults to persist unless explicitly set to false. */
    sortColumns?: boolean;
    /** Filter items. Defaults to persist unless explicitly set to false. */
    filterItems?: boolean;
    /** Quick filter values. Defaults to persist unless explicitly set to false. */
    quickFilters?: boolean;
    /** Quick filter display text. Only persists when explicitly set to true. */
    quickFilterText?: boolean;
    /** Quick search input text. Only persists when explicitly set to true. */
    quickSearch?: boolean;
    /** Include deleted toggle state. Defaults to persist unless explicitly set to false. */
    includeDeleted?: boolean;
    /** Whether the columns are fit to the width of a grid with `forceFitLimits`. Defaults to persist unless explicitly set to false. */
    fitColumns?: boolean;
    /** Restore-only options; not stored in snapshots. Null values inherit defaults. */
    restoreOptions?: {
        /** Show default-visible columns absent from a complete snapshot. Defaults to true for personal settings restored from storage, false otherwise. */
        newVisibleColumns?: boolean | null;
        /** Reset the column layout to the initial one, or keep (merge) the saved one when the columns revision differs. Defaults to "reset" for personal settings restored from storage, "merge" otherwise. */
        onRevisionMismatch?: "reset" | "merge" | null;
    } | null;
}
/** Flags that disable persistence for every grid aspect. */
export declare const omitAllGridPersistenceFlags: GridPersistenceFlags;
/**
 * Event arguments for grid persistence hooks (before/after persist and restore).
 */
export interface DataGridPersistenceEvent extends DataGridEvent {
    /** Whether this is the after phase of the operation. */
    after: boolean;
    /** Flags passed by the caller. */
    flagsArgument: GridPersistenceFlags;
    /** Default flags for the grid type. */
    flagsDefault: GridPersistenceFlags;
    /** Effective flags after merging argument and defaults. */
    flagsToUse: GridPersistenceFlags;
    /** Settings being persisted or restored. */
    settings: PersistedGridSettings;
    /** True while the grid is restoring settings. */
    readonly restoring: boolean;
    /** True while the grid is persisting settings. */
    readonly persisting: boolean;
    /** True when persistence was triggered by a column resize. */
    readonly columnResized?: boolean;
    /** True when restoring the user's personal settings from storage, e.g. on startup, where unset restore options get their defaults after the event. */
    readonly automaticRestore?: boolean;
    /** True after restoring when a revision mismatch discarded the saved column layout. */
    columnLayoutReset?: boolean;
    /** True after restoring when at least one saved column width was applied. */
    columnWidthsRestored?: boolean;
}
/**
 * What a grid hides of the look its theme gives to grids, like the stripes of its rows, so it looks more like a plain table.
 * The members are flags, so they can be combined. A grid that has none of them, or has no style, looks as the theme says.
 */
export declare enum GridStyle {
    /** The rows are not striped, which is only a change for a theme that stripes them. */
    NoStripes = 1,
    /** There are no lines between the rows. */
    NoCellBorders = 2,
    /** The header is plain, without a background, a shadow, a top border, separators between the columns or menu buttons that are always visible. */
    NoHeaderChrome = 4,
    /** A plain header, and lines between the rows without stripes. */
    Lines = 5,
    /** None of the stripes, the lines between the rows and the chrome of the header, so the grid looks like a plain table. */
    Plain = 7
}
/**
 * Metadata that describes a row type for grid and dialog integration.
 * Implementations are resolved from the row type registry and used for
 * permissions, identity and display name resolution.
 */
export interface IRowDefinition {
    /** Name of the property that holds the optimistic concurrency version, if any. */
    readonly concurrencyVersionProperty?: string;
    /** Permission required to delete rows. */
    readonly deletePermission?: string;
    /** Name of the identity / primary key property. */
    readonly idProperty?: string;
    /** Permission required to insert rows. */
    readonly insertPermission?: string;
    /** Name of the boolean property that marks a row as active. */
    readonly isActiveProperty?: string;
    /** Name of the boolean property that marks a row as soft-deleted. */
    readonly isDeletedProperty?: string;
    /** Local text prefix for entity texts (display names, dialogs). */
    readonly localTextPrefix?: string;
    /** Name of the property used as the display / name field. */
    readonly nameProperty?: string;
    /** Permission required to read rows. */
    readonly readPermission?: string;
    /** Permission required to undelete rows. */
    readonly undeletePermission?: string;
    /** Permission required to update rows. */
    readonly updatePermission?: string;
}
/**
 * Arguments passed to a quick filter handler when a list request is prepared.
 * @typeParam TWidget - The widget type that backs the quick filter.
 */
export interface QuickFilterArgs<TWidget> {
    /** Field name the filter is bound to. */
    field?: string;
    /** Widget instance for the quick filter, if created. */
    widget?: TWidget;
    /** Current list request being built; handler may mutate criteria. */
    request?: ListRequest;
    /** Equality filter value derived from the widget, if any. */
    equalityFilter?: any;
    /** Canonical value of the filter. */
    value?: any;
    /** Whether the filter is currently considered active. */
    active?: boolean;
    /** When set, the framework skips default equality-filter handling. */
    handled?: boolean;
}
/**
 * Definition for a single quick filter rendered in the grid toolbar.
 * @typeParam TWidget - Widget type that provides the filter UI.
 * @typeParam P - Props/options type for the widget.
 */
export interface QuickFilter<TWidget extends Widget<P>, P> {
    /** Field name associated with the quick filter. */
    field?: string;
    /**
     * Widget constructor used to create the filter editor, or a promise for it when the type has to be loaded.
     * In that case a placeholder widget that only holds a value is used until the type is loaded, so
     * {@link handler}, {@link loadState}, {@link saveState} and {@link displayText} may be called with it,
     * while {@link element} and {@link init} are only called for the actual widget.
     */
    type?: {
        new (options?: P): TWidget;
        prototype: TWidget;
    } | PromiseLike<{
        new (options?: P): TWidget;
        prototype: TWidget;
    }>;
    /** Callback invoked when the list request is prepared; may mutate the request. */
    handler?: (h: QuickFilterArgs<TWidget>) => void;
    /** Title / label shown for the filter. */
    title?: string;
    /** Options passed to the widget constructor; merged with {@link WidgetProps}. */
    options?: P & WidgetProps<{}>;
    /** Optional callback to customize the filter container element. */
    element?: (e: Fluent) => void;
    /** Callback invoked after the widget instance is created for additional setup. */
    init?: (w: TWidget) => void;
    /** When true, a visual separator is rendered before this filter. */
    separator?: boolean;
    /** Extra CSS class applied to the filter item container. */
    cssClass?: string;
    /**
     * When true, the filter stays visible while the bar is collapsed behind its "Filters" button, which it is when it
     * is narrow, e.g. on a phone, see {@link QuickFilterBarOptions.collapsible}.
     */
    pinned?: boolean;
    /** Restores persisted filter state into the widget. */
    loadState?: (w: TWidget, state: any) => void;
    /** Persists widget state for grid settings. */
    saveState?: (w: TWidget) => any;
    /** Returns human-readable text for the active filter display. */
    displayText?: (w: TWidget, label: string) => string;
}
/**
 * An editor that renders a date-time input with a date picker and time select.
 * @typeParam P - Widget props type.
 */
export declare class DateTimeEditor<P extends DateTimeEditorOptions = DateTimeEditorOptions> extends EditorWidget<P> implements IStringValue, IReadOnly {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /** Creates the default text input element for the date-time editor.
     * @returns The input element. */
    static createDefaultElement(): HTMLInputElement;
    /** The text input element that backs the editor. */
    readonly domNode: HTMLInputElement;
    private flatpickrInput;
    private time;
    private lastSetValue;
    private lastSetValueGet;
    /**
     * Creates a date-time editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Sets the value to the current date and time.
     * @param triggerChange - When true, triggers a change event.
     */
    setToNow(triggerChange?: boolean): void;
    /**
     * Cleans up the date-time picker instance.
     */
    destroy(): void;
    /**
     * Returns the flatpickr options for this editor.
     * @returns Flatpickr options.
     */
    getFlatpickrOptions(): any;
    /**
     * Creates the flatpickr trigger button.
     * @returns The trigger element.
     */
    createFlatPickrTrigger(): HTMLElement;
    /**
     * Returns the current date-time value.
     * @returns The value, or null when empty.
     */
    get_value(): string;
    /**
     * Returns the current date-time value.
     * @returns The value.
     */
    get value(): string;
    /**
     * Sets the date-time value.
     * @param value - The value to set.
     */
    set_value(value: string): void;
    /** Returns the message for a value before the minimum or after the maximum. One without a time counts for the whole day. */
    private validateMinMax;
    private getInplaceNowText;
    private getDisplayFormat;
    /** Sets the date-time value.
     * @param v - The date-time string to set. */
    set value(v: string);
    private get_valueAsDate;
    /**
     * Returns the current date-time value as a Date.
     * @returns The date-time value.
     */
    get valueAsDate(): Date;
    private set_valueAsDate;
    /** Sets the date-time value as a Date.
     * @param value - The date-time value to set. */
    set valueAsDate(value: Date);
    /**
     * Returns the minimum allowed date-time value.
     * @returns The minimum value.
     */
    get_minValue(): string;
    /**
     * Sets the minimum allowed date-time value.
     * @param value - The minimum value.
     */
    set_minValue(value: string): void;
    /**
     * Returns the maximum allowed date-time value.
     * @returns The maximum value.
     */
    get_maxValue(): string;
    /**
     * Sets the maximum allowed date-time value.
     * @param value - The maximum value.
     */
    set_maxValue(value: string): void;
    /**
     * Returns the minimum allowed date-time as a Date.
     * @returns The minimum date-time.
     */
    get_minDate(): Date;
    /**
     * Sets the minimum allowed date-time as a Date.
     * @param value - The minimum date-time.
     */
    set_minDate(value: Date): void;
    /**
     * Returns the maximum allowed date-time as a Date.
     * @returns The maximum date-time.
     */
    get_maxDate(): Date;
    /**
     * Sets the maximum allowed date-time as a Date.
     * @param value - The maximum date-time.
     */
    set_maxDate(value: Date): void;
    /**
     * Whether SQL min/max date-time bounds are applied.
     * @returns True when SQL bounds are set.
     */
    get_sqlMinMax(): boolean;
    /**
     * Sets whether SQL min/max date-time bounds are applied.
     * @param value - True to apply SQL bounds.
     */
    set_sqlMinMax(value: boolean): void;
    /**
     * Returns whether the editor is read-only.
     * @returns True when read-only.
     */
    get_readOnly(): boolean;
    /**
     * Sets whether the editor is read-only.
     * @param value - True to enable read-only mode.
     */
    set_readOnly(value: boolean): void;
    /**
     * Rounds a date to the nearest minute step.
     * @param date - The date to round.
     * @param minutesStep - Step size in minutes.
     * @returns The rounded date with seconds and milliseconds zeroed. */
    static roundToMinutes(date: Date, minutesStep: number): Date;
    /**
     * Generates a list of time strings at a fixed step.
     * @param fromHour - Start hour.
     * @param fromMin - Start minute.
     * @param toHour - End hour.
     * @param toMin - End minute.
     * @param stepMins - Step size in minutes.
     * @returns Array of "HH:mm" time strings. */
    static getTimeOptions: (fromHour: number, fromMin: number, toHour: number, toMin: number, stepMins: number) => string[];
}
/**
 * Options for the {@link DateTimeEditor}.
 */
export interface DateTimeEditorOptions {
    /** Starting hour for the time select (0-23). */
    startHour?: any;
    /** Ending hour for the time select (0-23). */
    endHour?: any;
    /** The hour the calendar starts with when there is no value, e.g. 0. Default is 12. */
    defaultHour?: number;
    /** Interval in minutes between time options. */
    intervalMinutes?: any;
    /** Minimum allowed date-time as an ISO string. */
    minValue?: string;
    /** Maximum allowed date-time as an ISO string. */
    maxValue?: string;
    /** Year range for the date picker (e.g. "-100:+50"). */
    yearRange?: string;
    /** Whether to store and display values in UTC. */
    useUtc?: boolean;
    /** Whether to include seconds in the time picker. */
    seconds?: boolean;
    /** Whether to render as a plain input without picker UI. */
    inputOnly?: boolean;
    /** Whether to apply SQL min/max date bounds. */
    sqlMinMax?: boolean;
}
/**
 * Options for the {@link QuickFilterBar} widget.
 */
export interface QuickFilterBarOptions {
    /** Quick filter definitions to render in the bar. */
    filters: QuickFilter<Widget<any>, any>[];
    /** Optional callback that returns the display title for a filter. */
    getTitle?: (filter: QuickFilter<Widget<any>, any>) => string;
    /** Prefix used for generated element ids; defaults to the widget unique name. */
    idPrefix?: string;
    /**
     * Whether the bar has a button at its end that clears all its filters, which is shown while any of them is applied.
     * Default is {@link QuickFilterBarDefaults.clearButton}.
     */
    clearButton?: boolean;
    /**
     * Whether the filters are collapsed behind a "Filters" button while the bar is narrower than
     * {@link QuickFilterBarDefaults.collapseWidth}, e.g. on a phone. The button shows how many filters are applied,
     * and opens the filters, one in each row. The filters that are pinned, see {@link QuickFilter.pinned}, stay visible.
     * Default is {@link QuickFilterBarDefaults.collapsible}.
     */
    collapsible?: boolean;
    /**
     * Asks the editors of the filters whose classes support both (see Widget.isDeferredInit) to defer their
     * initialization (true), e.g. to load their lookups asynchronously, which a grid that defers its own sets, or to
     * initialize in their constructors (false); {@link QuickFilterBar.getEditorsLoading} waits for the ones that defer
     * it. The bar itself always initializes in its constructor.
     */
    deferInit?: boolean;
}
/** What {@link QuickFilterBarDefaults.filterAdded} is called with, for a filter that is added to a bar. */
export interface QuickFilterAddedArgs {
    /** The bar. */
    bar: QuickFilterBar;
    /** The definition of the filter. */
    filter: QuickFilter<Widget<any>, any>;
    /** The element of the filter, which holds its label and its widget. */
    element: HTMLElement;
    /** The label of the filter. */
    label: HTMLElement;
    /** The widget of the filter, which is created by then, also when its type was loaded later. */
    widget: Widget<any>;
}
/** The defaults of the quick filter bars, which an application can set once, see {@link QuickFilterBar.defaults}. */
export interface QuickFilterBarDefaults {
    /** The default of {@link QuickFilterBarOptions.clearButton}. Default is true. */
    clearButton: boolean;
    /** The default of {@link QuickFilterBarOptions.collapsible}. Default is true. */
    collapsible: boolean;
    /**
     * The width, in pixels, that a bar is collapsed below, see {@link QuickFilterBarOptions.collapsible}. Default is 768,
     * the width below which the filters with the hidden-xs class were hidden, which are collapsed instead while it is.
     */
    collapseWidth: number;
    /**
     * Creates the quick filter of a date field that a grid makes from its columns, instead of
     * {@link QuickFilterBar.dateRange}, which has two date editors, e.g. one that edits the range in one input along with
     * the ranges that follow the current date, like the date range editor of Pro.Extensions. Not set by default.
     * The third argument is the quick filter params of the property item of the field. When `range` is false in them, e.g.
     * for a column that has `[QuickFilter(Range = false)]`, the filter should edit a single date, which matches an exact
     * value, instead of a range, see {@link QuickFilterBar.dateEqual}.
     */
    dateRangeFilter?: (field: string, title?: string, quickFilterParams?: any) => QuickFilter<Widget<any>, any>;
    /**
     * Called when a bar is created, before its filters are added, e.g. to give it a class that changes how its filters
     * look. Not set by default.
     */
    created?: (bar: QuickFilterBar) => void;
    /**
     * Called when a filter is added to a bar, once its widget is created, which is when its type is loaded for a type
     * that is loaded later, e.g. to change how the filter looks. Not set by default.
     */
    filterAdded?: (args: QuickFilterAddedArgs) => void;
}
/**
 * Per-item data attached to a quick filter element for state persistence and display.
 * @typeParam TWidget - Widget type that backs the quick filter.
 */
export interface QuickFilterItemData<TWidget> {
    /** Returns the human-readable text for the active filter display. */
    displayText?: (w: TWidget, l: string) => string;
    /** Persists the widget state for grid settings. */
    saveState?: (w: TWidget) => any;
    /** Restores persisted widget state. */
    loadState?: (w: TWidget, state: any) => void;
}
/**
 * A bar that renders quick filters for a grid, including date ranges, boolean
 * toggles, and custom filter widgets, and submits their values with list requests.
 * @typeParam P - Options type for the widget.
 */
export declare class QuickFilterBar<P extends QuickFilterBarOptions = QuickFilterBarOptions> extends Widget<P> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /** The defaults of the quick filter bars, see {@link QuickFilterBarDefaults}. */
    static readonly defaults: QuickFilterBarDefaults;
    /**
     * Creates a quick filter bar and adds all configured filters.
     * @param props - Widget props including the filter definitions.
     */
    constructor(props: WidgetProps<P>);
    private static readonly itemDataMap;
    /**
     * Returns the per-item data attached to a quick filter element, if any.
     * @param filterItem - The quick filter container element.
     * @returns The item data, or undefined if none was attached.
     */
    static getItemData<TWidget>(filterItem: Node): QuickFilterItemData<TWidget> | undefined;
    /**
     * Adds a visual separator to the bar.
     */
    addSeparator(): void;
    /** Where a filter, or a separator, is added: after the last one, which the clear button is after unless collapsed. */
    private getInsertionPoint;
    /** The filters of the bar, with their elements and widgets, which the clear button clears, see {@link clear}. */
    private readonly items;
    /** The button that clears all the filters, see {@link QuickFilterBarOptions.clearButton}. */
    private clearButton;
    /** Whether the filters are being cleared, when their changes are told as one, see {@link clear}. */
    private clearing;
    /**
     * Clears all the filters of the bar, as its clear button does, and tells the change once, e.g. to the grid, which
     * reloads its rows, instead of once for each filter. A filter that saves its state, e.g. a date range, is cleared by
     * loading an empty state, and any other one by an empty value.
     */
    clear(): void;
    /**
     * Shows the clear button while any filter is applied, and keeps it after the last filter.
     */
    protected updateClearButton(): void;
    /** The button that opens and closes the filters while the bar is collapsed, see {@link QuickFilterBarOptions.collapsible}. */
    private toggleButton;
    /** Whether the bar is narrower than {@link QuickFilterBarDefaults.collapseWidth}, when its filters are collapsed. */
    private narrow;
    /** Whether the filters are opened while the bar is collapsed. */
    private expanded;
    private resizeObserver;
    private isCollapsible;
    /**
     * Collapses the filters while the bar is narrow, which it watches, where it can. A bar in a toolbar, e.g. the one of
     * a grid, is as wide as the room it would have in a row of its own there, whether it is in one or not, e.g. beside
     * the quick search of the grid, where a theme can put it, so it watches the toolbar.
     */
    private observeWidth;
    /** The width an element has in a row of its own in a toolbar: its content width, without the margins of the element. */
    private static getRowWidth;
    /**
     * Sets whether the bar is narrow, when its filters, except the pinned ones, are collapsed behind its "Filters"
     * button, which it does by itself as its width changes, see {@link QuickFilterBarOptions.collapsible}.
     * @param narrow - Whether the bar is narrow.
     */
    setNarrow(narrow: boolean): void;
    /**
     * Opens or closes the filters while the bar is collapsed, as its "Filters" button does.
     * @param expanded - Whether the filters are opened.
     */
    setExpanded(expanded: boolean): void;
    /**
     * Shows the "Filters" button while the bar is narrow and it has a filter to collapse, with how many of those
     * filters are applied, and keeps it at the start of the bar.
     */
    protected updateToggleButton(): void;
    /**
     * Adds a quick filter widget to the bar and wires its submit handler.
     * @param opt - Quick filter definition.
     * @returns The created widget instance, or a placeholder if the type of the widget has to be loaded.
     */
    add<TWidget extends Widget<any>, TOptions>(opt: QuickFilter<TWidget, TOptions>): TWidget;
    /** The editors that are still loading, see {@link getEditorsLoading}. */
    private loading;
    private trackLoading;
    /**
     * Gets a promise for the editors of the filters that are still loading, as their types are loaded on demand, or as
     * they defer their initialization, e.g. loading their lookups, see {@link QuickFilterBarOptions.deferInit}, so that
     * their values, e.g. the initial ones or the ones of a restored state, are set once they have their items.
     * @returns The promise, or null when all the editors are loaded.
     */
    getEditorsLoading(): Promise<void> | null;
    /**
     * Adds a date range quick filter for the specified field.
     * @param field - Field name the filter is bound to.
     * @param title - Optional display title.
     * @returns The created date editor.
     */
    addDateRange(field: string, title?: string): DateEditor;
    /**
     * Creates a quick filter of a date field that matches a single date, e.g. the orders of a day. Its value goes to the
     * equality filter of the request by default, so the field has to be equal to it. It is the filter of a date column
     * that tells its quick filter not to edit a range, see {@link QuickFilterBar.dateRange} and
     * `QuickFilterAttribute.Range`.
     * @param field - Field name the filter is bound to.
     * @param title - Optional display title.
     * @returns A quick filter definition for a single date.
     */
    static dateEqual(field: string, title?: string): QuickFilter<DateEditor, DateEditorOptions>;
    /**
     * Creates a date range quick filter definition for the specified field.
     * @param field - Field name the filter is bound to.
     * @param title - Optional display title.
     * @param quickFilterParams - The quick filter params of the column of the field, if any. When `range` is false in
     * them, e.g. for a column that has `[QuickFilter(Range = false)]`, the filter of a single date is returned instead.
     * @returns A quick filter definition for a date range, or for a single date.
     */
    static dateRange(field: string, title?: string, quickFilterParams?: any): QuickFilter<DateEditor, DateTimeEditorOptions>;
    /**
     * Adds a date-time range quick filter for the specified field.
     * @param field - Field name the filter is bound to.
     * @param title - Optional display title.
     * @returns The created date-time editor.
     */
    addDateTimeRange(field: string, title?: string): DateTimeEditor;
    /**
     * Creates a date-time range quick filter definition for the specified field.
     * @param field - Field name the filter is bound to.
     * @param title - Optional display title.
     * @param useUtc - Whether the editor should use UTC values.
     * @returns A quick filter definition for a date-time range.
     */
    static dateTimeRange(field: string, title?: string, useUtc?: boolean): QuickFilter<DateTimeEditor, DateTimeEditorOptions>;
    /**
     * Adds a boolean quick filter for the specified field.
     * @param field - Field name the filter is bound to.
     * @param title - Optional display title.
     * @param yes - Optional text for the true option.
     * @param no - Optional text for the false option.
     * @returns The created select editor.
     */
    addBoolean(field: string, title?: string, yes?: string, no?: string): SelectEditor;
    /**
     * Creates a boolean quick filter definition for the specified field.
     * @param field - Field name the filter is bound to.
     * @param title - Optional display title.
     * @param yes - Optional text for the true option.
     * @param no - Optional text for the false option.
     * @returns A quick filter definition for a boolean value.
     */
    static boolean(field: string, title?: string, yes?: string, no?: string): QuickFilter<SelectEditor, SelectEditorOptions>;
    /** Callback invoked when a quick filter value changes. */
    onChange: (e: Event) => void;
    private submitHandlers;
    /**
     * Cleans up submit handlers and delegates to the base destroy.
     */
    destroy(): void;
    /**
     * Invokes all registered submit handlers with the given list request.
     * @param request - The list request being prepared.
     */
    onSubmit(request: ListRequest): void;
    /**
     * Finds the widget instance for a quick filter by field name.
     * @param type - Widget constructor type.
     * @param field - Field name of the quick filter.
     * @returns The widget instance.
     */
    find<TWidget>(type: {
        new (...args: any[]): TWidget;
    }, field: string): TWidget;
    /**
     * Tries to find the widget instance for a quick filter by field name.
     * @param type - Widget constructor type.
     * @param field - Field name of the quick filter.
     * @returns The widget instance, or null if not found.
     */
    tryFind<TWidget>(type: {
        new (...args: any[]): TWidget;
    }, field: string): TWidget;
}
/**
 * Base data grid widget that renders tabular data using SleekGrid, with
 * support for columns, sorting, filtering, quick filters, paging, persistence,
 * and toolbar integration.
 * @typeParam TItem - Row type displayed in the grid.
 * @typeParam P - Widget props type.
 */
export declare class DataGrid<TItem, P = DataGridOptions> extends Widget<P> implements IDataGrid, IReadOnly, RecordNavigationSource {
    #private;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    private _grid;
    private _initialSettings;
    private _layoutTimer;
    private _populateTimer;
    private _gridStyleApplied;
    /** Whether the layout turned on the auto height of the grid, for a narrow screen, see {@link layout}. */
    private _layoutAutoHeight;
    private persistingColumnResize;
    private automaticFlags;
    /** Whether the list was asked for, or is after the grid is shown, see initialPopulate. */
    private populatedInitially;
    /** Whether the filters are asked without the collapsed rows of a tree, see matchesFilters. */
    private ignoringCollapsed;
    /** Whether the saved settings couldn't be read, when they are not replaced by the ones of this grid. */
    private settingsUnreadable;
    /** The title element. */
    protected titleDiv: Fluent;
    /** The subtitle under the title, see {@link setSubtitle}. */
    private _subtitle;
    /** The toolbar widget. */
    protected toolbar: Toolbar;
    /** The advanced filter bar widget. */
    protected filterBar: FilterDisplayBar;
    /** The quick filters container element. */
    protected quickFiltersDiv: Fluent;
    /** The quick filter bar widget. */
    protected quickFiltersBar: QuickFilterBar;
    /** The container element that hosts the grid. */
    protected slickContainer: Fluent;
    /** The property items data for this grid. */
    protected propertyItemsData: PropertyItemsData;
    /** Counter tracking nested settings restoration. */
    protected restoringSettings: number;
    /** The remote view used for paging and server communication. */
    view: IRemoteView<TItem>;
    /** Whether dialogs opened from this grid should be shown as panels. */
    openDialogsAsPanel: boolean;
    /**
     * Settings for all data grids, which an application sets in its script initialization. They are not merged into
     * the options of a grid: each grid reads them when it needs them. Where a setting names an option or a method,
     * e.g. the `hideRefreshWithPager` option, a grid changes it for itself with that.
     */
    static readonly defaultOptions: {
        columnWidthDelta: number;
        columnWidthScale: number;
        editLinks: ("all" | "primary");
        editorLock: ((grid: DataGrid<any>) => EditorLock | null);
        enableAdvancedFiltering: (boolean | ((grid: DataGrid<any>) => boolean));
        indentDataRows: boolean;
        displayTotalsRow: (boolean | "groupheader");
        hideRefreshWithPager: boolean;
        openDialogsAsPanel: boolean;
        serverAggregates: boolean;
        rowHeight: number;
        persistenceFlags: GridPersistenceFlags;
        persistenceStorage: SettingStorage;
    };
    /** Default row height used when creating grids. */
    static get defaultRowHeight(): number;
    /**
     * Default storage used for grid persistence.
     * @returns The current persistence storage.
     */
    static get defaultPersistenceStorage(): SettingStorage;
    /**
     * Sets the default storage used for grid persistence.
     * @param value - Persistence storage to use (e.g. `localStorage`-backed).
     */
    static set defaultPersistenceStorage(value: SettingStorage);
    /**
     * Default column width scale applied to all grids.
     * @returns The current column width scale.
     */
    static get defaultColumnWidthScale(): number;
    /**
     * Sets the default column width scale applied to all grids.
     * @param value - Scale factor (e.g. `1.1` for 10% wider).
     */
    static set defaultColumnWidthScale(value: number);
    /**
     * Default column width delta applied to all grids.
     * @returns The current column width delta.
     */
    static get defaultColumnWidthDelta(): number;
    /**
     * Sets the default column width delta applied to all grids.
     * @param value - Delta in pixels added to each column width.
     */
    static set defaultColumnWidthDelta(value: number);
    /** Static event raised after any grid is initialized. */
    static readonly onAfterInit: PubSub<DataGridEvent>;
    /** Raised after this grid is initialized. */
    readonly onAfterInit: PubSub<DataGridEvent>;
    /** Raised to determine whether the grid can submit its view. */
    readonly onCanSubmit: PubSub<DataGridSubmitEvent>;
    /** Raised when the grid data changes. */
    readonly onDataChanged: PubSub<DataGridEvent>;
    /** Raised while filtering items in the view. */
    readonly onFiltering: PubSub<DataGridFilteringEvent<TItem>>;
    /** Raised before/after persisting or restoring grid settings. */
    readonly onPersistence: PubSub<DataGridPersistenceEvent>;
    /** Raised when the view processes a list response. */
    readonly onProcessData: PubSub<DataGridProcessEvent<TItem>>;
    /** Raised to determine whether the view submit should proceed. */
    readonly onSubmitting: PubSub<DataGridSubmitEvent>;
    /** Raised after view parameters are prepared for submission. */
    readonly onSetViewParams: PubSub<DataGridEvent>;
    /**
     * Creates a data grid widget.
     * @param props - Widget props forwarded to the base widget.
     */
    constructor(props: WidgetProps<P>);
    /**
     * Initializes a grid that defers its initialization (see {@link Widget.isDeferredInit}): what the constructor does for the
     * others, and then its columns, with the property items it loads asynchronously. The part before the property
     * items runs at once, e.g. the toolbar and the view.
     */
    protected deferredInit(): void | PromiseLike<void>;
    /**
     * What the grid does before its property items are loaded: its style, layout, title, toolbar, container and view.
     */
    private initDataGrid;
    /**
     * Hook invoked when the grid is registered as an auto-registering plugin.
     * @param args - Auto-registration arguments.
     */
    protected autoRegisteringPlugin(args: AutoRegisterArgs): void;
    private layoutTimerCallback;
    /**
     * Called once property items are available; creates the grid, filter bar,
     * pager, quick filters, and restores persisted settings.
     * @param itemsData - Property items and additional items for the grid.
     */
    protected propertyItemsReady(itemsData: PropertyItemsData): void | PromiseLike<void>;
    /**
     * Returns the record views that the columns class of the grid has as a whole, e.g. a card view that is an
     * alternate view of its rows, from the `RecordViewTypeAttribute`s on the class, which the mixins of the grid read to
     * create the views, e.g. `CardViewMixin` of Serenity.Pro.Extensions. The ones of a property are on its column.
     * @returns The record views, an empty list when there are none.
     */
    getRecordViews(): RecordViewInfo[];
    /**
     * The mixin of the check boxes that select the rows of the grid, if it has one, e.g. when a page created
     * it, or when a columns class declares the column with a `RowSelectionColumn` attribute and
     * {@link ensureRowSelection} created it. It is not stored by the grid, as the mixin keeps itself in a
     * registry, which {@link GridRowSelectionMixin.tryGetInstance} reads. It is named `rowSelector`, and not
     * `rowSelection`, so that it does not clash with the field of the same name that the pages keep.
     */
    protected get rowSelector(): GridRowSelectionMixin;
    /**
     * Creates the row selection mixin of the grid when its columns have the column of the check boxes that
     * select the rows, which a columns class gets with a `RowSelectionColumn` attribute of the server, so
     * that a page does not have to create the mixin, nor add the column itself. The mixin keeps itself in a
     * registry of its own, so a page that created one already keeps it, and the grid does not hold it.
     */
    protected initRowSelector(): void;
    /**
     * Called once the columns, toolbar and quick filters of the grid are ready, before its settings are restored. In a
     * grid that initializes in its constructor, this is during the constructor of DataGrid, before the subclasses'
     * constructors and field initializers run. A grid that defers its initialization (see Widget.isDeferredInit) does
     * this work after `await super.deferredInit()` instead.
     */
    protected afterInit(): void;
    /**
     * Whether the grid should load property items asynchronously.
     * @returns True when async loading is used; false by default.
     * @deprecated Defer the initialization instead, see {@link Widget.isDeferredInit}, which loads them asynchronously and waits for
     * them.
     */
    protected useAsync(): boolean;
    /**
     * What the grid hides of the look its theme gives to grids, so it looks more like a plain table, which is nothing
     * by default, so the grid looks as the theme says. It is called while the grid is being created, so it can only
     * use the options and static values.
     * @returns The members of {@link GridStyle} to apply, combined, or null.
     */
    protected getInitialGridStyle(): GridStyle | null;
    /**
     * Sets what the grid hides of the look its theme gives to grids, which a grid does at its creation from
     * {@link getInitialGridStyle}. It adds or removes the `slick-no-odd-even`, `slick-no-cell-border` and `slick-no-header-chrome`
     * classes of the grid's element, which set the `--s-stripes`, `--s-cell-borders` and `--s-header-chrome` variables
     * to 0, so the theme decides for the others.
     * @param style The members of {@link GridStyle} to apply, combined, or null for the look of the theme. A number
     * given as text, as an enum editor stores it, is accepted.
     */
    setGridStyle(style: GridStyle | null | undefined): void;
    /**
     * Whether the grid should use the layout timer for responsive resizing.
     * @returns True when the layout timer is used.
     */
    protected useLayoutTimer(): boolean;
    /**
     * Whether the grid is as high as its rows on a narrow screen, so the page scrolls instead of the grid, which a grid
     * with the `responsive-height` class is, e.g. of a full height grid page. See {@link layout}.
     * @returns True for the auto height on a narrow screen.
     */
    protected useNarrowAutoHeight(): boolean;
    /**
     * Recalculates the grid layout, handling responsive height behavior. On a screen narrower than 768 pixels, a grid
     * that {@link useNarrowAutoHeight} says so is as high as its rows, unless its view can't be, i.e. one that has a row
     * for each row of the server and loads the ones in the viewport, which says so with a `supportsAutoHeight` property
     * that is false, as all its rows would be in view and loaded. Such a grid gets the `s-narrow-fixed-height` class
     * instead, which gives it a height of its own, so it scrolls.
     */
    protected layout(): void;
    /**
     * Returns the initial title shown above the grid.
     * @returns The title text, or null for no title.
     */
    protected getInitialTitle(): RenderableContent;
    /**
     * Hook for subclasses to add extra toolbar buttons or controls.
     */
    protected createToolbarExtensions(): void;
    /**
     * Ensures the quick filter bar exists and returns it.
     * @returns The quick filter bar instance.
     */
    protected ensureQuickFilterBar(): QuickFilterBar;
    /**
     * Creates the quick filter bar with the given filters.
     * @param filters - Quick filter definitions to render.
     */
    protected createQuickFilters(filters?: QuickFilter<Widget<any>, any>[]): void;
    /**
     * Returns the quick filter definitions derived from the grid columns.
     * @returns Quick filter definitions for columns marked as quick filters.
     */
    protected getQuickFilters(): QuickFilter<Widget<any>, any>[];
    /**
     * Converts a property item to a quick filter definition.
     * @param item - Property item to convert.
     * @returns The quick filter definition, or null if not applicable.
     */
    static propertyItemToQuickFilter(item: PropertyItem): QuickFilter<any, any> | null;
    /**
     * Finds a quick filter widget by field name.
     * @param type - Widget constructor type.
     * @param field - Field name of the quick filter.
     * @returns The widget instance.
     */
    protected findQuickFilter<TWidget>(type: {
        new (...args: any[]): TWidget;
    }, field: string): TWidget;
    /**
     * Tries to find a quick filter widget by field name.
     * @param type - Widget constructor type.
     * @param field - Field name of the quick filter.
     * @returns The widget instance, or null if not found.
     */
    protected tryFindQuickFilter<TWidget>(type: {
        new (...args: any[]): TWidget;
    }, field: string): TWidget;
    /**
     * Creates the include-deleted toggle button when the row type supports it.
     */
    protected createIncludeDeletedButton(): void;
    /**
     * Returns the include-deleted toggle: the button of the toolbar, wherever it is placed, or the toggle
     * `GridUtils.addIncludeDeletedToggle` adds, for a grid that still creates that one.
     */
    protected getIncludeDeletedToggle(): HTMLElement;
    /**
     * Returns the quick search fields available for this grid.
     * @returns The quick search fields, or null for none.
     */
    protected getQuickSearchFields(): QuickSearchField[];
    /**
     * Creates the quick search input in the toolbar.
     */
    protected createQuickSearchInput(): void;
    /**
     * Cleans up event subscriptions, widgets, and the underlying grid.
     */
    destroy(): void;
    /**
     * Returns the CSS class for a grid row based on its active/deleted state.
     * @param item - The row item.
     * @param index - The row index.
     * @returns The CSS class name, or an empty string.
     */
    protected getItemCssClass(item: TItem, index: number): string;
    /**
     * Returns row metadata (e.g. CSS classes) for the given item.
     * @param item - The row item.
     * @param index - The row index.
     * @returns Row metadata object.
     */
    protected getItemMetadata(item: TItem, index: number): any;
    /**
     * Applies defaults and width adjustments to the given columns.
     * @param columns - Columns to post-process.
     * @returns The processed columns.
     */
    protected postProcessColumns(columns: Column[]): Column[];
    /**
     * Returns the width delta applied to all columns.
     * @returns The column width delta.
     */
    protected getColumnWidthDelta(): number;
    /**
     * Returns the width scale applied to all columns.
     * @returns The column width scale.
     */
    protected getColumnWidthScale(): number;
    /**
     * Performs the initial data population, optionally waiting until visible.
     */
    protected initialPopulate(): void;
    /**
     * Whether the given column can be used in the advanced filter bar.
     * @param column - Column to check.
     * @returns True when the column is filterable.
     */
    protected canFilterColumn(column: Column): boolean;
    /**
     * Initializes the filter bar store with the filterable columns.
     */
    protected initializeFilterBar(): void;
    /**
     * Handles filter store changes by persisting settings and refreshing.
     */
    protected filterStoreChanged(): void;
    /**
     * Creates initial column set for this grid. This column set is then passed
     * to postProcessColumns to adjust widths etc, and then used as the initial
     * columns for the slickgrid.
     */
    protected createColumns(): Column<TItem>[];
    /**
     * Creates the SleekGrid columns. This method calls createColumns (via getColumns for compatibility) and then post processes them.
     * @returns The SleekGrid columns.
     */
    protected createSleekColumns(): Column<TItem>[];
    /**
     * Creates the underlying SleekGrid instance with the processed columns.
     * @returns The created grid instance.
     */
    protected createSlickGrid(): ISleekGrid<TItem> | null;
    /**
     * Hook for subclasses to initialize the grid after creation.
     */
    protected initSleekGrid(): void;
    /**
     * Applies the default sort order to the grid and view.
     */
    protected setInitialSortOrder(): void;
    /**
     * Returns the item at the given row index.
     * @param row - Row index.
     * @returns The item at that row.
     */
    itemAt(row: number): TItem;
    /**
     * Returns the id of the given item using the grid id property.
     * @param item - The item.
     * @returns The item id.
     */
    itemId(item: TItem): any;
    /**
     * Returns the number of rows in the grid.
     * @returns The row count.
     */
    rowCount(): number;
    /**
     * Returns the items currently displayed in the grid.
     * @returns The grid items.
     */
    getItems(): TItem[];
    /**
     * Sets the items displayed in the grid.
     * @param value - The items to display.
     */
    setItems(value: TItem[]): void;
    /**
     * Handles grid sort events by applying the sort and persisting settings.
     * @param e - Grid sort event.
     */
    protected handleGridSort(e: GridSortEvent): void;
    /**
     * Handles grid cell click events by delegating to onClick.
     * @param e - Cell mouse event.
     */
    protected handleGridClick(e: CellMouseEvent): void;
    /**
     * Handles grid key down events by delegating to onKeyDown.
     * @param e - Cell keyboard event.
     */
    protected handleGridKeyDown(e: CellKeyboardEvent): void;
    /**
     * Persists settings when columns are reordered.
     */
    protected handleGridColumnsReordered(): void;
    /**
     * Persists settings when columns are resized.
     */
    protected handleGridColumnsResized(): void;
    /**
     * Subscribes to the underlying grid events.
     */
    protected bindToSlickEvents(): void;
    /**
     * Returns the caption for the add/new button.
     * @returns The add button caption.
     */
    protected getAddButtonCaption(): string;
    /**
     * Returns the toolbar buttons for this grid.
     * @returns Tool button definitions.
     */
    protected getButtons(): ToolButton[];
    /**
     * Returns what the dialogs the grid opens for its records step through with their previous and next record
     * buttons, see `EntityDialog.navigationSource`: the grid itself by default. A grid that returns null has dialogs
     * without these buttons.
     */
    protected getRecordNavigationSource(): RecordNavigationSource | null;
    /** The IDs of the records in the rows of the grid, without the rows of the groups and their totals. */
    private getRecordIds;
    /** How many records come before the ones of the page the grid shows, and how many there are in all, if known. */
    private getRecordPaging;
    /** @inheritdoc */
    getRecordPosition(entityId: any): RecordPosition | null;
    /** @inheritdoc */
    getAdjacentRecordId(entityId: any, direction: -1 | 1, lastIndex?: number): any | PromiseLike<any>;
    /** @inheritdoc */
    subscribeRecordsChanged(handler: () => void): () => void;
    /**
     * Opens an edit dialog for the given entity or id.
     * @param entityOrId - Entity instance or identifier to edit.
     */
    protected editItem(entityOrId: any): void;
    /**
     * Opens an edit dialog for a specific item type.
     * @param itemType - Item type key.
     * @param entityOrId - Entity instance or identifier to edit.
     */
    protected editItemOfType(itemType: string, entityOrId: any): void;
    /**
     * Handles cell clicks, opening edit links when clicked.
     * @param e - Click event.
     * @param row - Row index.
     * @param cell - Cell index.
     */
    protected onClick(e: Event, row: number, cell: number): void;
    /**
     * Handles a key pressed in the grid, before the grid itself does. Does nothing by default; a grid that
     * handles a key calls `preventDefault()` and `stopImmediatePropagation()` on the event, so the grid leaves it.
     * @param e - Cell keyboard event, which tells the key and the active cell.
     * @param row - Row index of the active cell, if any.
     * @param cell - Cell index of the active cell, if any.
     */
    protected onKeyDown(e: CellKeyboardEvent, row: number, cell: number): void;
    /**
     * Handles view data changes by notifying subscribers and relaying out.
     */
    protected viewDataChanged(): void;
    /**
     * Subscribes to view events for filtering, submitting, and processing data.
     */
    protected bindToViewEvents(): void;
    /**
     * Filters a view item, notifying the onFiltering subscribers.
     * @param item - The item to filter.
     * @returns True when the item matches.
     */
    protected handleViewFilter(item: TItem): boolean;
    /**
     * Whether an item passes the filters of the grid in the browser. A row that is only hidden under a collapsed row,
     * e.g. of a tree, passes, unlike in the rows of the view.
     * @param item - The item to check.
     * @returns True if the item passes.
     */
    matchesFilters(item: TItem): boolean;
    /**
     * Processes a list response, notifying the onProcessData subscribers.
     * @param response - The list response.
     * @returns The processed response.
     */
    protected handleViewProcessData(response: ListResponse<TItem>): ListResponse<TItem>;
    /**
     * Handles view submission, notifying the onSubmitting subscribers.
     * @returns True when the submit should proceed.
     */
    protected handleViewSubmit(): boolean;
    /**
     * Hook for subclasses to process a list response before it is applied.
     * @param response - The list response.
     * @returns The processed response.
     */
    protected onViewProcessData(response: ListResponse<TItem>): ListResponse<TItem>;
    /**
     * Hook for subclasses to filter view items.
     * @param item - The item to filter.
     * @returns True when the item should be included.
     */
    protected onViewFilter(item: TItem): boolean;
    /**
     * Collects the fields and referenced fields of all columns into the given map.
     * @param include - Map to populate with column field names.
     */
    protected getIncludeColumns(include: {
        [key: string]: boolean;
    }): void;
    /**
     * Sets the Criteria view parameter from the active filter store criteria.
     */
    protected setCriteriaParameter(): void;
    /**
     * Sets an equality filter on the view parameters.
     * @param field - Field name.
     * @param value - Equality value.
     */
    protected setEquality(field: string, value: any): void;
    /**
     * Sets the IncludeColumns view parameter from the grid columns.
     */
    protected setIncludeColumnsParameter(): void;
    /**
     * Prepares all view parameters and notifies the onSetViewParams subscribers.
     */
    protected setViewParams(): void;
    /**
     * Hook invoked before the view submits; prepares parameters and checks loadability.
     * @returns True when the view can load.
     */
    protected onViewSubmit(): boolean;
    /**
     * Hook invoked when the grid markup is ready after data changes.
     */
    protected markupReady(): void;
    /**
     * Creates the container element that hosts the grid.
     * @returns The grid container element.
     */
    protected createSlickContainer(): Fluent;
    /**
     * Creates the remote view used for paging and server communication.
     * @returns The remote view instance.
     */
    protected createView(): IRemoteView<TItem>;
    /**
     * Returns the default sort order for the grid.
     * @returns Array of sort descriptors.
     */
    protected getDefaultSortBy(): any[];
    /**
     * Whether the grid should render a pager.
     * @returns True when paging is enabled.
     */
    protected usePager(): boolean;
    /**
     * Whether advanced filtering is enabled for this grid.
     * @returns True when advanced filtering is enabled.
     */
    protected enableAdvancedFiltering(): boolean;
    /**
     * Whether the grid should wait until visible before populating data.
     * @returns True when population waits for visibility.
     */
    protected populateWhenVisible(): boolean;
    /**
     * Creates the advanced filter bar and initializes its store.
     */
    protected createFilterBar(): void;
    /**
     * Returns the pager options for this grid.
     * @returns Pager options.
     */
    protected getPagerOptions(): PagerOptions;
    /**
     * Creates the pager widget for this grid.
     */
    protected createPager(): void;
    /**
     * Returns the remote view options for this grid.
     * @returns Remote view options.
     */
    protected getViewOptions(): RemoteViewOptions<any>;
    /**
     * Creates the toolbar with the given buttons.
     * @param buttons - Tool button definitions.
     */
    protected createToolbar(buttons: ToolButton[]): void;
    /**
     * Whether the grid hides the refresh button of its toolbar, as its pager has a reload button that does the same:
     * its `hideRefreshWithPager` option, or `DataGrid.defaultOptions.hideRefreshWithPager`, for a grid that uses a
     * pager. The button is hidden through the toolbar, see `Toolbar.setActionHidden`, with the reason `"pager"`,
     * and shown again once the pager is created, if it has no reload button, e.g. with `showReload: false`.
     */
    protected hideRefreshWithPager(): boolean;
    /**
     * Returns the current grid title text.
     * @returns The title text, or null if no title is set.
     */
    getTitle(): string;
    /**
     * Places the title element of the grid when it is created: inside the grid, before its other contents, or where
     * the titleElement option says.
     * @param title - The title element, `div.grid-title`.
     */
    protected placeTitle(title: HTMLElement): void;
    /**
     * Sets the grid title text, creating or removing the title element as needed.
     * @param value - The title text, or null to remove the title.
     */
    setTitle(value: RenderableContent): void;
    /**
     * Sets a short subtitle under the title of the grid, e.g. the counts of its records. It is a `div.subtitle-text`
     * inside the title element, so it goes where the title goes, e.g. the header of the page, see
     * pageHeaderPlacement. A grid without a title shows it once it has one.
     * @param value - The subtitle, or null or an empty string to remove it.
     */
    setSubtitle(value: RenderableContent): void;
    private renderSubtitle;
    /**
     * Returns the item type key for this grid.
     * @returns The item type key.
     */
    protected getItemType(): string;
    /**
     * Creates a formatter that renders a link to an item.
     * @param itemType - Item type key; defaults to the grid item type.
     * @param idField - Id field name; defaults to the grid id property.
     * @param text - Optional text formatter.
     * @param cssClass - Optional CSS class formatter.
     * @param encode - Whether to HTML-encode the link text.
     * @returns A formatter function.
     */
    protected itemLink(itemType?: string, idField?: string, text?: Format<TItem>, cssClass?: (ctx: FormatterContext) => string, encode?: boolean): Format<TItem>;
    /** Renders an edit link for the item in current row. Returns a DocumentFragment for non-data rows, and an anchor element otherwise. */
    EditLink: (props: {
        /** formatter context (contains item, value etc) */
        context?: FormatterContext;
        /** The id of the entity to link to. If not provided it will be taken from ctx.item[idField] */
        id?: string;
        /** The name of the field in item that contains the entity id. Defaults to idProperty. Used if id is not provided. */
        idField?: string;
        /** The item type to link to. Defaults to this.getItemType() */
        itemType?: string;
        /** Extra CSS class to add to the link element besides s-EditLink. Optional. */
        cssClass?: string;
        /** The tabindex to assign to the link, default is undefined */
        tabindex?: number;
        /** @deprecated Use tabindex. */
        tabIndex?: number;
        /** The link text. If not provided it will be taken from ctx.escape(ctx.value) */
        children?: any;
    }) => any;
    /**
     * Returns the columns key used to load property items.
     * @returns The columns key, or null for none.
     */
    protected getColumnsKey(): string;
    /**
     * Returns the columns revision used to detect incompatible persisted column layouts.
     * @returns The columns revision number (0 means no revision).
     */
    protected getColumnsRevision(): number;
    /**
     * Returns the property items for this grid.
     * @returns The property items.
     */
    protected getPropertyItems(): PropertyItem[];
    /**
     * Loads the property items data, either from script data or local items.
     * @returns The property items data.
     */
    protected getPropertyItemsData(): PropertyItemsData;
    /**
     * Asynchronously loads the property items data, which a grid that defers its initialization uses. A subclass that
     * gives its items by overriding only the sync {@link getPropertyItemsData}, or {@link getPropertyItems} without a
     * script to load, gets them here too, as the sync loader would.
     * @returns A promise resolving to the property items data.
     */
    protected getPropertyItemsDataAsync(): Promise<PropertyItemsData>;
    /** @deprecated override createColumns */
    protected getColumns(): Column<TItem>[];
    /**
     * Wraps a column formatter with an edit link formatter.
     * @param column - Column to wrap.
     * @param item - Property item describing the edit link.
     */
    protected wrapFormatterWithEditLink(column: Column, item: PropertyItem): void;
    private primaryEditLinkCache;
    /**
     * Returns how the columns with an edit link to the record of their row show it, `"all"` for each as a link,
     * or `"primary"` for only the primary one, see `getPrimaryEditLinkColumn`, while the others are quiet links.
     * A column whose `EditLink` attribute sets `Quiet` (the `editLinkQuiet` of its property item) is quiet or a
     * full link as it says, in both. Defaults to `DataGrid.defaultOptions.editLinks`, which is `"all"` when not set.
     */
    protected getEditLinks(): "all" | "primary";
    /**
     * Returns the column whose edit link to the record of its row is shown as a link, when `getEditLinks` is
     * `"primary"`: the first visible one, in the order they are shown, so that another one takes its place when
     * it is hidden or moved. It is called again after the columns change. A column that is quiet by its
     * `EditLink` attribute is not one of them, while one that is a full link by it is, so that the ones after it
     * are quiet.
     * @param columns - The visible columns with an edit link to the record of their row, which are not quiet by
     * their attribute, in the order shown.
     * @returns The primary column, or null for none.
     */
    protected getPrimaryEditLinkColumn(columns: Column[]): Column;
    /**
     * Tells whether the edit link of a column is a quiet one: as its `EditLink` attribute says when it sets
     * `Quiet`, and otherwise when it links to the record of its row and is not the primary one, see `getEditLinks`.
     * @param column - The column.
     */
    protected isQuietEditLinkColumn(column: Column): boolean;
    /**
     * Converts property items to grid columns, wrapping edit-link columns.
     * @param propertyItems - Property items to convert.
     * @returns The grid columns.
     */
    protected propertyItemsToColumns(propertyItems: PropertyItem[]): Column[];
    /**
     * Returns the SleekGrid options for this grid.
     * @returns Grid options.
     */
    protected getSlickOptions(): GridOptions;
    /**
     * Locks the view against population.
     */
    protected populateLock(): void;
    /**
     * Unlocks the view population.
     */
    protected populateUnlock(): void;
    /**
     * Determines whether the grid can load data, notifying onCanSubmit subscribers.
     * @returns True when the grid can load.
     */
    protected getGridCanLoad(): boolean;
    /**
     * Prepares submit arguments in this.view.params by calling this.view.onSubmit if available, or this.handleViewSubmit if not.
     * Note that if getGridCanLoad returns false, the prepared arguments might be in an incomplete state.
     * @returns True when the submit should proceed.
     */
    prepareSubmit(): boolean;
    /**
     * Refreshes the grid data, waiting for visibility if configured to do so.
     */
    refresh(): void;
    /**
     * Refreshes the grid if a refresh was requested while hidden.
     */
    protected refreshIfNeeded(): void;
    /**
     * Performs the actual data refresh by populating the view.
     */
    protected internalRefresh(): void;
    private _readonly;
    /**
     * Whether the grid is in read-only mode.
     * @returns `true` if read-only, otherwise `false`.
     */
    get readOnly(): boolean;
    /**
     * Sets whether the grid is in read-only mode.
     * @param value - `true` to enable read-only mode, `false` to disable.
     */
    set readOnly(value: boolean);
    /**
     * Returns whether the grid is in read-only mode.
     * @returns True when read-only.
     */
    get_readOnly(): boolean;
    /**
     * Sets whether the grid is in read-only mode and updates the interface.
     * @param value - True to enable read-only mode.
     */
    set_readOnly(value: boolean): void;
    /**
     * Updates the toolbar interface to reflect the current grid state.
     */
    updateInterface(): void;
    /**
     * Returns the row definition for this grid.
     * @returns The row definition, or null for none.
     */
    protected getRowDefinition(): IRowDefinition;
    private _localTextDbPrefix;
    /**
     * Returns the local text database prefix for this grid.
     * @returns The local text db prefix.
     */
    protected getLocalTextDbPrefix(): string;
    /**
     * Returns the local text prefix for this grid.
     * @returns The local text prefix, or undefined.
     */
    protected getLocalTextPrefix(): string;
    private _idProperty;
    /**
     * Returns the id property name for this grid.
     * @returns The id property name.
     */
    protected getIdProperty(): string;
    /**
     * Returns the is-deleted property name for this grid.
     * @returns The is-deleted property name, or undefined.
     */
    protected getIsDeletedProperty(): string;
    private _isActiveProperty;
    /**
     * Returns the is-active property name for this grid.
     * @returns The is-active property name.
     */
    protected getIsActiveProperty(): string;
    /**
     * Resizes the underlying grid canvas.
     */
    protected resizeCanvas(): void;
    /**
     * Refreshes the grid when a sub-dialog reports a data change.
     */
    protected subDialogDataChange(): void;
    /**
     * Adds a separator to the quick filter bar.
     */
    protected addFilterSeparator(): void;
    /**
     * Resolves a localized text using the grid's local text db prefix.
     * @param getKey - Callback that builds the text key from the prefix.
     * @returns The localized text, or null if not found.
     */
    protected determineText(getKey: (prefix: string) => string): string;
    /**
     * Adds a quick filter to the quick filter bar.
     * @param opt - Quick filter definition.
     * @returns The created widget instance.
     */
    protected addQuickFilter<TWidget extends Widget<any>, P>(opt: QuickFilter<TWidget, P>): TWidget;
    /**
     * Adds a date range quick filter for the specified field.
     * @param field - Field name.
     * @param title - Optional display title.
     * @returns The created date editor.
     */
    protected addDateRangeFilter(field: string, title?: string): DateEditor;
    /**
     * Creates a date range quick filter definition.
     * @param field - Field name.
     * @param title - Optional display title.
     * @returns A quick filter definition.
     */
    protected dateRangeQuickFilter(field: string, title?: string): QuickFilter<DateEditor<DateEditorOptions>, DateTimeEditorOptions>;
    /**
     * Adds a date-time range quick filter for the specified field.
     * @param field - Field name.
     * @param title - Optional display title.
     * @returns The created date-time editor.
     */
    protected addDateTimeRangeFilter(field: string, title?: string): DateTimeEditor<DateTimeEditorOptions>;
    /**
     * Creates a date-time range quick filter definition.
     * @param field - Field name.
     * @param title - Optional display title.
     * @returns A quick filter definition.
     */
    protected dateTimeRangeQuickFilter(field: string, title?: string): QuickFilter<DateTimeEditor<DateTimeEditorOptions>, DateTimeEditorOptions>;
    /**
     * Adds a boolean quick filter for the specified field.
     * @param field - Field name.
     * @param title - Optional display title.
     * @param yes - Optional text for the true option.
     * @param no - Optional text for the false option.
     * @returns The created select editor.
     */
    protected addBooleanFilter(field: string, title?: string, yes?: string, no?: string): SelectEditor;
    /**
     * Creates a boolean quick filter definition.
     * @param field - Field name.
     * @param title - Optional display title.
     * @param yes - Optional text for the true option.
     * @param no - Optional text for the false option.
     * @returns A quick filter definition.
     */
    protected booleanQuickFilter(field: string, title?: string, yes?: string, no?: string): QuickFilter<SelectEditor<SelectEditorOptions>, SelectEditorOptions>;
    /**
     * Invokes the quick filter submit handlers with the current view params.
     */
    protected invokeSubmitHandlers(): void;
    /**
     * Handles quick filter changes by persisting settings and refreshing.
     * @param e - Change event.
     */
    protected quickFilterChange(e: Event): void;
    /**
     * Returns the storage used for grid persistence.
     * @returns The persistence storage.
     */
    protected getPersistenceStorage(): SettingStorage;
    /**
     * Returns the key used to store grid settings.
     * @returns The persistence key.
     */
    protected getPersistenceKey(): string;
    /**
     * Returns the default persistence flags for this grid. Restore options apply to automatic storage restores.
     * @returns Grid persistence flags.
     */
    protected gridPersistenceFlags(): GridPersistenceFlags;
    /**
     * Retrieves the persisted grid settings from storage.
     * @returns The persisted settings, or a promise resolving to them.
     */
    protected getPersistedSettings(): PersistedGridSettings | Promise<PersistedGridSettings>;
    /**
     * Restores grid settings from the given settings or from storage.
     * @param settings - Optional settings to restore; defaults to persisted settings.
     * @param flags - Optional flags; storage restores show new visible columns and reset the layout on a revision mismatch unless restoreOptions say otherwise.
     * @returns Void or a promise that resolves when restoration completes.
     */
    protected restoreSettings(settings?: PersistedGridSettings, flags?: GridPersistenceFlags): void | Promise<void>;
    /**
     * Restores grid state from a persisted settings snapshot.
     * @param settings - The settings to restore.
     * @param flags - Optional flags; direct restores keep the snapshot as is unless restoreOptions say otherwise.
     */
    protected restoreSettingsFrom(settings: PersistedGridSettings, flags?: GridPersistenceFlags): void;
    private _persistenceLock;
    /**
     * Increments the persistence lock, preventing settings from being persisted.
     */
    persistenceLock(): void;
    /**
     * Decrements the persistence lock.
     */
    persistenceUnlock(): void;
    /**
     * Persists the current grid settings to storage.
     * @param flags - Optional persistence flags.
     * @returns Void or a promise that resolves when the write completes.
     */
    persistSettings(flags?: GridPersistenceFlags): void | Promise<void>;
    /**
     * Resets the grid to its initial settings, the ones it had before its saved settings were restored, e.g. its
     * columns, their widths, the sorting, the quick filters with their initial values, the filters and the quick search,
     * and deletes its saved settings, so that they are not restored the next time, and loads its rows again.
     * @returns Void or a promise that resolves when the saved settings are deleted.
     */
    resetSettings(): void | Promise<void>;
    /**
     * Returns the current grid settings snapshot.
     * @param flags - Optional persistence flags.
     * @returns The current grid settings.
     */
    getCurrentSettings(flags?: GridPersistenceFlags): PersistedGridSettings;
    /**
     * Returns the root DOM element of the grid widget.
     * @returns The grid container element.
     */
    getElement(): HTMLElement;
    /**
     * Returns the underlying SleekGrid instance.
     * @returns The grid instance.
     */
    getGrid(): ISleekGrid<TItem>;
    /**
     * The underlying SleekGrid instance.
     * @returns The current SleekGrid instance.
     */
    get sleekGrid(): ISleekGrid<TItem>;
    /**
     * Sets the underlying SleekGrid instance.
     * @param value - SleekGrid instance to set.
     */
    protected set sleekGrid(value: ISleekGrid<TItem>);
    /**
     * @deprecated Use `sleekGrid` or `getGrid()`.
     * @returns The underlying SleekGrid instance.
     */
    get slickGrid(): ISleekGrid<TItem>;
    /**
     * Returns the remote view used for paging and server communication.
     * @returns The remote view instance.
     */
    getView(): IRemoteView<TItem>;
    /**
     * Returns the filter store owned by the grid.
     * @returns The filter store, or null if no filter bar exists.
     */
    getFilterStore(): FilterStore;
    /**
     * All columns including hidden ones.
     * @returns All columns from the underlying SleekGrid.
     */
    get allColumns(): Column[];
    /** The currently visible columns. */
    get columns(): Column<TItem>[];
    /** The initial persisted settings captured at startup. */
    get initialSettings(): PersistedGridSettings;
    /** Sets the initial persisted settings. */
    protected set initialSettings(value: PersistedGridSettings);
    /**
     * @deprecated Use `defaultPersistenceStorage` — this has a typo.
     * @returns The current persistence storage.
     */
    static get defaultPersistanceStorage(): SettingStorage;
    /**
     * @deprecated Use `defaultPersistenceStorage` — this has a typo.
     * @param value - Persistence storage to set.
     */
    static set defaultPersistanceStorage(value: SettingStorage);
}
/**
 * Base event arguments for data grid events.
 */
export interface DataGridEvent {
    /** The data grid that raised the event. */
    dataGrid: DataGrid<any>;
}
/** Event raised when the grid data changes. */
export type DataGridChangeEvent = DataGridEvent;
/** Event raised after the grid is initialized. */
export type DataGridInitEvent = DataGridEvent;
/**
 * Event raised to determine whether the grid view submit should proceed.
 */
export interface DataGridSubmitEvent extends DataGridEvent {
    /** When true, the submit is cancelled. */
    cancel?: boolean;
}
/**
 * Event raised while filtering items in the view.
 * @typeParam TItem - Row type displayed in the grid.
 */
export interface DataGridFilteringEvent<TItem = any> extends DataGridEvent {
    /** The item being filtered. */
    item: TItem;
    /** Whether the item matches the filter; subscribers may change this. */
    isMatch: boolean;
    /** Whether an item that is only hidden under a collapsed row, e.g. of a tree, is a match. */
    ignoreCollapsed?: boolean;
}
/**
 * Event raised when the view processes a list response.
 * @typeParam TItem - Row type displayed in the grid.
 */
export interface DataGridProcessEvent<TItem> extends DataGridEvent {
    /** The list response being processed. */
    response: ListResponse<TItem>;
}
/**
 * Base grid for entity-bound data; integrates routing, permissions, dialogs,
 * toolbar buttons, filtering and service integration on top of {@link DataGrid}.
 * Registered via modern `static override [Symbol.typeInfo] = this.registerClass(...)`.
 * @typeParam TItem - Entity row type.
 * @typeParam P - Widget props type.
 */
export declare class EntityGrid<TItem, P = DataGridOptions> extends DataGrid<TItem, P> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates an entity grid and wires the route handler.
     * @param props - Widget props forwarded to {@link DataGrid}.
     */
    constructor(props: WidgetProps<P>);
    /**
     * Cleans up the route-fixup handler and delegates to the base destroy.
     */
    destroy(): void;
    /**
     * Handles hash-based routing for new/edit dialog invocations.
     * @param e - Route event containing the hash fragment and navigation metadata.
     */
    protected handleRoute(e: HandleRouteEvent): void;
    /**
     * Indicates whether a pager should be rendered; entity grids use a pager by default.
     * @returns True when paging is enabled.
     */
    protected usePager(): boolean;
    /**
     * Creates standard toolbar extensions such as the include-deleted toggle and quick search.
     */
    protected createToolbarExtensions(): void;
    /**
     * Returns the initial title for the grid panel.
     * @returns Localized plural display name.
     */
    protected getInitialTitle(): RenderableContent;
    /**
     * Resolves the local text prefix for this grid; falls back to the entity type.
     * @returns Local text prefix key.
     */
    protected getLocalTextPrefix(): string;
    private _entityType;
    /**
     * Returns the entity type name derived from the grid class name.
     * @returns Entity type (e.g. "Administration.User").
     */
    protected getEntityType(): string;
    private _displayName;
    /**
     * Returns the localized plural display name for the entity.
     * @returns Display name for the grid title.
     */
    protected getDisplayName(): string;
    private _itemName;
    /**
     * Returns the localized singular name for a single entity item.
     * @returns Singular display name.
     */
    protected getItemName(): string;
    /**
     * Returns the caption for the add/new button.
     * @returns Localized add button text.
     */
    protected getAddButtonCaption(): string;
    /**
     * Builds the grid toolbar buttons including add, refresh, column picker and filter bar.
     * @returns Array of tool button definitions.
     */
    protected getButtons(): ToolButton[];
    /**
     * Shows or hides the filter bar depending on whether active filters exist.
     */
    protected setFilterBarVisibility(): void;
    /**
     * Creates the filter bar and syncs its visibility.
     */
    protected createFilterBar(): void;
    /**
     * Invoked when the filter store changes; refreshes the filter bar visibility.
     */
    protected filterStoreChanged(): void;
    /**
     * Creates a refresh toolbar button.
     * @param noText - When true, only an icon with a hint is shown.
     * @returns Tool button definition for refreshing the grid.
     */
    protected newRefreshButton(noText?: boolean): ToolButton;
    /**
     * Handles the add button click by opening a new-item dialog.
     */
    protected addButtonClick(): void;
    /**
     * Opens an edit dialog for an existing entity or a new instance.
     * @param entityOrId - Entity instance or identifier to edit.
     */
    protected editItem(entityOrId: any): void;
    /**
     * Opens the dialog of the row of the cursor on Enter, like a click on its edit link, when the grid navigates
     * rows (`enableCellNavigation: "row"`), e.g. a list whose rows open a dialog. A grid whose cells are edited
     * in place leaves Enter to its cell editors.
     * @param e - Cell keyboard event.
     * @param row - Row index of the cursor.
     * @param cell - Cell index of the cursor.
     */
    protected onKeyDown(e: CellKeyboardEvent, row: number, cell: number): void;
    /**
     * Opens an edit dialog for a specific item type, used for polymorphic entities.
     * @param itemType - Entity type key.
     * @param entityOrId - Entity instance or identifier to edit.
     */
    protected editItemOfType(itemType: string, entityOrId: any): void;
    private _service;
    /**
     * Returns the service endpoint path for the entity (e.g. "Administration/User").
     * @returns Service path derived from the entity type.
     */
    protected getService(): string;
    /**
     * Returns the service method name for listing entities.
     * @returns Service method (defaults to "<service>/List").
     */
    protected getServiceMethod(): string;
    /**
     * Returns the absolute URL for the list service endpoint.
     * @returns Resolved service URL.
     */
    protected getServiceUrl(): string;
    /**
     * Returns view options including the service URL.
     * @returns Remote view options with URL populated.
     */
    protected getViewOptions(): RemoteViewOptions;
    /**
     * Returns the entity item type key used to resolve dialogs and row definitions.
     * @returns Item type key.
     */
    protected getItemType(): string;
    /**
     * Registers hash-based routing for the specified dialog.
     * @param itemType - Entity type key for the dialog.
     * @param dialog - Dialog widget to route.
     */
    protected routeDialog(itemType: string, dialog: Widget<any>): void;
    /**
     * Returns the permission key required to insert a row.
     * @returns Insert permission or undefined if none is configured.
     */
    protected getInsertPermission(): string;
    /**
     * Returns the permission key required to update a row.
     * @returns Update permission or undefined.
     */
    protected getUpdatePermission(): string;
    /**
     * Returns the permission key required to delete a row.
     * @returns Delete permission or undefined.
     */
    protected getDeletePermission(): string;
    /**
     * Checks whether the current user may delete rows.
     * @returns True when deletion is allowed.
     */
    protected hasDeletePermission(): boolean;
    /**
     * Returns the permission key required to undelete a row.
     * @returns Undelete permission or undefined.
     */
    protected getUndeletePermission(): string;
    /**
     * Checks whether the current user may undelete rows.
     * @returns True when undeletion is allowed.
     */
    protected hasUndeletePermission(): boolean;
    /**
     * Creates the include-deleted toggle button when the row type supports it
     * and the current user is allowed to undelete rows.
     */
    protected createIncludeDeletedButton(): void;
    /**
     * Checks whether the current user may insert rows.
     * @returns True when insertion is allowed.
     */
    protected hasInsertPermission(): boolean;
    /**
     * Checks whether the current user may update rows.
     * @returns True when updates are allowed.
     */
    protected hasUpdatePermission(): boolean;
    /**
     * Propagates the grid read-only state to a newly created dialog.
     * @param dialog - Dialog instance to configure.
     */
    protected transferDialogReadOnly(dialog: Widget<any>): void;
    /**
     * Initializes a dialog bound to the primary item type.
     * @param dialog - Dialog instance to initialize.
     */
    protected initDialog(dialog: Widget<any>): void;
    /**
     * Initializes a dialog for the given item type, wiring data-change and routing.
     * @param itemType - Entity type key.
     * @param dialog - Dialog instance to initialize.
     */
    protected initEntityDialog(itemType: string, dialog: Widget<any>): void;
    /**
     * Creates a dialog widget for the specified item type, initializing and routing it.
     * @param itemType - Entity type key whose dialog type will be resolved.
     * @param callback - Optional callback invoked with the created dialog.
     * @returns The dialog instance or a promise that resolves to it.
     */
    protected createEntityDialog(itemType: string, callback?: (dlg: Widget<any>) => void): (Widget<any> | PromiseLike<Widget<any>>);
    /**
     * Returns default options for the primary entity dialog.
     * @returns Dialog options.
     */
    protected getDialogOptions(): any;
    /**
     * Returns dialog options for a specific item type.
     * @param itemType - Entity type key.
     * @returns Dialog options for that type.
     */
    protected getDialogOptionsFor(itemType: string): any;
    /**
     * Resolves the dialog type for the given item type.
     * @param itemType - Entity type key.
     * @returns Dialog constructor or a promise that resolves to it.
     */
    protected getDialogTypeFor(itemType: string): DialogType | PromiseLike<DialogType>;
    private _dialogType;
    /**
     * Resolves the dialog type for the primary entity; cached and may be loaded lazily.
     * @returns Dialog constructor or a promise that resolves to it.
     */
    protected getDialogType(): DialogType | PromiseLike<DialogType>;
}
/**
 * Pager widget for SlickGrid / SleekGrid views that provides page navigation, page size selection, and
 * status information. A view that shows a range of the rows instead of a page of them, e.g. the rows it
 * has loaded as the grid is scrolled, gets no page navigation, and a status that tells of its range.
 * @typeParam P - Options type for the widget.
 */
export declare class SlickPager<P extends PagerOptions = PagerOptions> extends Widget<P> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * The defaults of the options of every pager, which a pager or an application can change, e.g. to
     * bring back the first and last page buttons that most pagers leave out, as the page box takes a
     * number anyway.
     */
    static readonly defaults: PagerOptions;
    private currentPage;
    private totalPages;
    private pageSize;
    private stat;
    private extra;
    private firstButton;
    private prevButton;
    private nextButton;
    private lastButton;
    private indeterminate;
    /** What is only shown while the total of the rows is known. */
    private pageSeparator;
    /** Whether the view shows a range of the rows instead of a page of them, so there is no page navigation. */
    private rowsMode;
    /** What the extra content of the last update was, so it is not rendered again when it did not change. */
    private lastExtra;
    /** The subscription to the paging info of the view, which is removed when the pager is destroyed. */
    private pagingInfoChanged;
    /**
     * Creates a pager for the view specified in the options.
     * @param props - Widget props including the view to page.
     */
    constructor(props: WidgetProps<P>);
    /**
     * Changes the current page based on the requested navigation action.
     * @param ctype - Navigation action: "first", "prev", "next", "last", or "input".
     * @returns True if the page change was handled, false otherwise.
     */
    _changePage(ctype: string): boolean;
    /**
     * Dims a navigation button that can't go anywhere, and tells it to assistive technology.
     * @param button - The button to set the state of.
     * @param disabled - Whether the button is disabled.
     */
    protected setDisabled(button: HTMLDivElement, disabled: boolean): void;
    /**
     * Shows the extra content the grid or the view gives before the controls, e.g. the totals of the page
     * and of all the rows. A string is text, an element or a fragment is appended as it is, so the pager
     * never parses markup. It is only rendered again when the content changes.
     * @param info - The paging info of the view.
     */
    protected updateExtra(info: PagingInfo): void;
    /**
     * Removes the subscription to the view, so a view that outlives its pager does not keep updating it.
     * The grid binding of a scroll view is left alone, as the view belongs to the grid, which may set
     * another pager for it.
     */
    destroy(): void;
    /**
     * Gets the rows the pager tells of, which the view gives for a range view, and are the rows of its
     * current page for a paged one.
     * @param info - The paging info of the view.
     * @returns The rows, or null when there are none.
     */
    protected getRowRange(info: PagingInfo): PagingRowRange;
    /**
     * Refreshes the pager UI from the current view paging info.
     */
    _updatePager(): void;
}
/**
 * Adds tree / hierarchy support to a {@link DataGrid} by handling indentation,
 * expand/collapse toggles, and parent-before-child ordering.
 * Attach by constructing the mixin with the target grid and hierarchy options.
 * @typeParam TItem - Row type displayed in the grid.
 */
export declare class TreeGridMixin<TItem> {
    private options;
    /** Underlying data grid this mixin is attached to. */
    private dataGrid;
    /**
     * Creates a tree mixin for the specified grid.
     * @param options - Hierarchy configuration including grid reference and parent id accessor.
     */
    constructor(options: TreeGridMixinOptions<TItem>);
    /** Collapses the active row with the left arrow key, and expands it with the right one, if it has children. */
    private handleKeyDown;
    /**
     * Toggles all rows between collapsed and expanded.
     * If every row is collapsed, all rows are expanded and vice versa.
     */
    toggleAll(): void;
    /** Collapses all rows in the associated grid. */
    collapseAll(): void;
    /** Expands all rows in the associated grid. */
    expandAll(): void;
    /**
     * Reorders a set of items so that parents comes before their children.
     * This method is required for proper tree ordering, as it is not so easy to perform with SQL.
     * @param items list of items to be ordered
     * @param getId a delegate to get ID of a record (must return same ID with grid identity field)
     * @param getParentId a delegate to get parent ID of a record
     */
    static applyTreeOrdering<TItem>(items: TItem[], getId: (item: TItem) => any, getParentId: (item: TItem) => any, cutOff?: Set<any>): TItem[];
}
/**
 * Options for {@link TreeGridMixin}.
 * @typeParam TItem - Row type displayed in the grid.
 */
export interface TreeGridMixinOptions<TItem> {
    /** Target data grid to enhance with tree behaviour. */
    grid: DataGrid<TItem, any>;
    /** Callback that returns the parent identifier for a row. */
    getParentId: (item: TItem) => any;
    /** Field / column id where the expand/collapse toggle is rendered. */
    toggleField: string;
    /** Optional callback that controls whether rows start collapsed. */
    initialCollapse?: () => boolean;
}
/**
 * A field element rendered by the property grid, augmented with the editor
 * widget, its loading promise and the associated {@link PropertyItem}.
 */
export type PropertyFieldElement = HTMLElement & {
    /** The editor widget created for this field, once loaded. */
    editorWidget?: Widget<any>;
    /** A promise that resolves when the editor type finishes loading. */
    editorPromise?: PromiseLike<void>;
    /** A promise that resolves when an editor that defers its initialization, see PropertyGridOptions.deferInit, is initialized. */
    editorInitPromise?: PromiseLike<void>;
    /** The property item this field was rendered from. */
    propertyItem?: PropertyItem;
};
/**
 * What the conditions of a field, see {@link PropertyItem.visibleWhen}, {@link PropertyItem.readOnlyWhen} and
 * {@link PropertyItem.requiredWhen}, make of it for the current values of the other fields. They only add to what the
 * property item and the mode make of it, e.g. a field hidden by a permission stays hidden.
 */
export interface PropertyFieldConditionState {
    /** Whether the field is hidden by a condition of its own, or by one on a field that is hidden by a condition. */
    hidden?: boolean;
    /** Whether the field is read only by its conditions. */
    readOnly?: boolean;
    /** Whether the field is required by its conditions, which a hidden or read only field is not. */
    required?: boolean;
}
/**
 * Renders the caption (label) for a property field, including the required
 * marker and localized title/hint text.
 * @param props - Caption rendering props.
 * @returns The label element for the field.
 */
export declare function PropertyFieldCaption(props: {
    item: Pick<PropertyItem, "name" | "hint" | "labelWidth" | "required" | "title">;
    idPrefix?: string;
    localTextPrefix?: string;
}): HTMLLabelElement;
/**
 * Creates and initializes the editor widget for a property field, applying
 * editor params, max length, placeholder and editor addons.
 * @param props - Editor rendering props.
 */
export declare function PropertyFieldEditor(props: {
    fieldElement: PropertyFieldElement;
    item: Pick<PropertyItem, "editorCssClass" | "editorType" | "editorParams" | "maxLength" | "name" | "editorAddons" | "placeholder">;
    idPrefix?: string;
    localTextPrefix?: string;
    deferInit?: boolean;
}): void;
/**
 * Renders a line-break element when the item's form CSS class requests one at
 * the current breakpoint, or null otherwise.
 * @param props - Line-break rendering props.
 * @returns A line-break element, or null if none is needed.
 */
export declare function PropertyFieldLineBreak(props: {
    item: Pick<PropertyItem, "formCssClass">;
}): HTMLElement;
/**
 * Renders a full property field (caption plus editor) for a property item and
 * appends it to the given container.
 * @param props - Field rendering props.
 * @returns The created field element.
 */
export declare function PropertyField(props: {
    item: PropertyItem;
    container?: ParentNode;
    idPrefix?: string;
    localTextPrefix?: string;
    deferInit?: boolean;
}): PropertyFieldElement;
/**
 * Renders a category title with localized text.
 * @param props - Category title rendering props.
 * @returns The category title element.
 */
export declare function PropertyCategoryTitle(props: {
    category: string;
    localTextPrefix: string;
}): HTMLElement;
/**
 * Renders a collapsible category container holding its child fields.
 * @param props - Category rendering props.
 * @returns The category element.
 */
export declare function PropertyCategory(props: {
    category?: string;
    children?: any;
    collapsed?: boolean;
    localTextPrefix?: string;
}): HTMLElement;
/**
 * Renders a single tab item in the property tab list.
 * @param props - Tab item rendering props.
 * @returns The tab list item element.
 */
export declare function PropertyTabItem(props: {
    title: string;
    active?: boolean;
    paneId?: string;
    localTextPrefix?: string;
}): HTMLLIElement;
/**
 * Renders a single tab pane that hosts the fields of a tab.
 * @param props - Tab pane rendering props.
 * @returns The tab pane element.
 */
export declare function PropertyTabPane(props: {
    active?: boolean;
    id?: string;
    children?: any;
}): HTMLElement;
/**
 * Adds a tab to the tabs of a property grid, e.g. of the form of an entity dialog, after its own tabs: an item with
 * the key, and an empty pane, which is returned to be filled, e.g. by a feature that adds a tab to the dialogs of some
 * entities. The tab is shown by the tabs of the grid like its own ones.
 * @param container - The element of the property grid, or one that contains it.
 * @param opt - The key of the tab, e.g. "History", its title, and the id of its pane.
 * @returns The pane of the tab, or null when the grid has no tabs.
 */
export declare function addPropertyTab(container: ParentNode, opt: {
    key: string;
    title: string;
    paneId: string;
}): HTMLElement | null;
/**
 * Gets the key of the active tab of a property grid, which is the key of a tab of its form, e.g. "General", or the key
 * of a tab added with {@link addPropertyTab}.
 * @param container - The element of the property grid, or one that contains it.
 * @returns The key of the active tab, or null when the grid has no tabs.
 */
export declare function activePropertyTabKey(container: ParentNode): string | null;
/**
 * Renders the categories container and populates it with fields for the given
 * property items, grouping them by category.
 * @param props - Categories rendering props.
 * @returns The categories element.
 */
export declare function PropertyCategories(props: {
    items: PropertyItem[];
    container?: ParentNode;
    fieldElements?: PropertyFieldElement[];
    idPrefix?: string;
    localTextPrefix?: string;
    deferInit?: boolean;
}): HTMLElement;
/**
 * Renders the tab list (nav) element for the property tabs.
 * @param props - Optional children to place inside the tab list.
 * @returns The tab list element.
 */
export declare function PropertyTabList(props?: {
    children?: any;
}): HTMLElement;
/**
 * Renders the container that holds the tab panes.
 * @returns The tab panes element.
 */
export declare function PropertyTabPanes(_?: {}): HTMLElement;
/**
 * Renders the full tabbed layout for property items that declare a `tab`,
 * grouping items without a tab into a leading untabbed section.
 * @param props - Tabs rendering props.
 * @returns A document fragment containing the tabs, or null when a container
 *   was provided and the content was appended directly to it.
 */
export declare function PropertyTabs(props: {
    items: PropertyItem[];
    container?: ParentNode;
    fieldElements?: PropertyFieldElement[];
    idPrefix?: string;
    localTextPrefix?: string;
    paneIdPrefix?: string;
    deferInit?: boolean;
}): DocumentFragment | null;
/**
 * A widget that renders a set of {@link PropertyItem}s as a form, organizing
 * them into categories and/or tabs, and manages loading/saving values to and
 * from the underlying editors.
 * @typeParam P - Widget props type, constrained to {@link PropertyGridOptions}.
 */
export declare class PropertyGrid<P extends PropertyGridOptions = PropertyGridOptions> extends Widget<P> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * The defaults of the options of the property grids of an application, which a script that runs before they are
     * created may change, e.g. `PropertyGrid.defaultOptions.labelPlacement = "top";`
     */
    static readonly defaultOptions: {
        /** Where the labels of the fields are when a property grid does not say: beside the editors unless set to "top". */
        labelPlacement: "side" | "top";
    };
    private fieldElements;
    /** What the conditions made of the fields that have some, when they were last applied. */
    private conditionStates;
    private updatingConditions;
    /**
     * Renders the property grid contents, building categories/tabs and loading
     * the initial value.
     * @returns The rendered contents.
     */
    protected renderContents(): any;
    /**
     * Adds the validation rules of a field, see {@link PropertyItem.validationRules}, to the element of its editor as a
     * custom rule of the validator, once its editor is loaded. The editor has to be one the validator validates, i.e. an
     * input, a select or a text area, like for the required fields.
     * @param fieldElement - The field.
     */
    protected attachValidationRules(fieldElement: PropertyFieldElement): void;
    /**
     * Checks the value of a field by its validation rules, unless it is read only, as its value can't be changed then.
     * Hidden fields are not validated by the validator.
     * @param fieldElement - The field.
     * @returns The message of the first rule its value is not valid by, or null.
     */
    protected checkValidationRules(fieldElement: PropertyFieldElement): string | null;
    /**
     * Gets whether any field has conditions on the values of the others.
     */
    protected hasConditions(): boolean;
    /**
     * Gets the current value of a field, for the conditions of the others, which is undefined when there is no such
     * field, or its editor is not loaded yet.
     * @param name - The name of the field.
     */
    protected getConditionValue(name: string): any;
    /**
     * Gets what the conditions make of the fields that have some, for the current values of the fields. A field hidden by
     * its own condition also hides the fields whose visibility conditions are on it, as they depend on a field that can't
     * be seen.
     * @returns The states by the field elements.
     */
    protected getConditionStates(): Map<PropertyFieldElement, PropertyFieldConditionState>;
    /**
     * Updates the fields whose conditions changed by the current values of the fields, and the categories and tabs
     * they are in. A field whose conditions didn't change is left as it is, e.g. one a dialog made read only itself.
     * It is called as the values change, and can be called after setting the value of an editor in code, which
     * doesn't tell it.
     */
    updateConditions(): void;
    /**
     * Hides the categories and the tabs whose fields are all hidden, when they have a field with a visibility condition,
     * so the others are left as they were.
     */
    protected updateConditionContainers(): void;
    /**
     * Destroys all field editors and clears the grid contents.
     */
    destroy(): void;
    /**
     * Returns the editor widgets for all rendered fields.
     * @returns Array of editor widgets.
     */
    get_editors(): Widget<any>[];
    /**
     * Returns the property items for all rendered fields.
     * @returns Array of property items.
     */
    get_items(): PropertyItem[];
    /**
     * Returns the id prefix used by this grid.
     * @returns The id prefix.
     */
    get_idPrefix(): string;
    /**
     * Gets a promise for the editors that are still loading, as their types are loaded on demand, e.g. a lazily loaded
     * editor, or as they defer their initialization, e.g. loading their lookups, see {@link PropertyGridOptions.deferInit}. The
     * values can't be saved, see {@link save}, until they are loaded.
     * @returns The promise, or null when all the editors are loaded.
     */
    getEditorsLoading(): Promise<void> | null;
    /**
     * Invokes a callback for each rendered field with its property item and
     * editor widget.
     * @param callback - Callback receiving the property item and editor widget.
     */
    enumerateItems(callback: (p1: PropertyItem, p2: Widget<any>) => void): void;
    /**
     * Returns the current grid mode (insert or update).
     * @returns The current {@link PropertyGridMode}.
     */
    get_mode(): PropertyGridMode;
    /**
     * Sets the grid mode and refreshes the interface.
     * @param value - The new {@link PropertyGridMode}.
     */
    set_mode(value: PropertyGridMode): void;
    /**
     * Loads a field's value from a source object into its editor, applying
     * defaults in insert mode.
     * @param source - The source object to read values from.
     * @param fieldElement - The field element whose editor receives the value.
     * @param mode - The grid mode, used to apply insert defaults.
     */
    static loadFieldValue(source: any, fieldElement: PropertyFieldElement, mode?: PropertyGridMode): void;
    /**
     * The fields in the order they get their values: a field that others depend on, see `cascadeFrom`, comes before them, as a
     * change of its value clears theirs.
     */
    private getLoadOrder;
    /**
     * Loads values from a source object into all field editors.
     * @param source - The source object to read values from.
     */
    load(source: any): void;
    /**
     * Saves a field's editor value into a target object when the item is
     * modifiable.
     * @param target - The target object to write values into.
     * @param fieldElement - The field element whose editor value is saved.
     * @param canModify - Whether the item may be modified; defaults to the
     *   result of {@link PropertyGrid.canModifyItem}.
     */
    static saveFieldValue(target: any, fieldElement: PropertyFieldElement, canModify?: boolean): void;
    /**
     * Saves all field editor values into a target object.
     * @param target - Optional target object; a new object is created if omitted.
     * @returns The object containing the saved values.
     */
    save(target?: any): any;
    /**
     * Commits pending edits on all editors that support it.
     * @returns True if all commits succeeded, false if any editor rejected.
     */
    commitEdits(): Promise<boolean>;
    /**
     * Whether an editor has edits that would be lost when the form is left, as the value of the form does not have them
     * yet, e.g. a grid with a cell that is still edited. It asks the editors that have a `hasPendingEdits` method, which is
     * for the ones that also have `commitEdits`.
     */
    hasPendingEdits(): boolean;
    /**
     * Gets the current values of all editors as an object.
     */
    get value(): any;
    /**
     * Loads values from an object into all editors.
     * @param val - The object containing values to load.
     */
    set value(val: any);
    /**
     * Determines whether a property item may be modified in the given mode,
     * taking insert/update permissions into account.
     * @param item - The property item to check.
     * @param mode - The grid mode; defaults to update semantics when omitted.
     * @returns True if the item can be modified.
     */
    static canModifyItem(item: PropertyItem, mode?: PropertyGridMode): boolean;
    /**
     * Determines whether a property item may be modified in the current mode.
     * @param item - The property item to check.
     * @returns True if the item can be modified.
     */
    protected canModifyItem(item: PropertyItem): boolean;
    /**
     * Updates a field element's editor read-only/required state and visibility
     * based on the item and mode.
     * @param fieldElement - The field element to update.
     * @param mode - The grid mode.
     * @param canModify - Whether the item may be modified.
     * @param conditions - What the conditions of the field make of it, which only add to the rest, e.g. a field hidden
     *   by a permission stays hidden.
     */
    static updateFieldElement(fieldElement: PropertyFieldElement, mode?: PropertyGridMode, canModify?: boolean, conditions?: PropertyFieldConditionState): void;
    /**
     * Updates a single field element in the current mode.
     * @param fieldElement - The field element to update.
     */
    protected updateFieldElement(fieldElement: PropertyFieldElement): void;
    /**
     * Refreshes the read-only/required state and visibility of all fields, including what their conditions make of them.
     */
    updateInterface(): void;
}
/**
 * Determines the editing mode of a {@link PropertyGrid}, which affects how
 * defaults, permissions and visibility are applied to fields.
 */
export declare enum PropertyGridMode {
    /** The grid is used for inserting a new record. */
    insert = 1,
    /** The grid is used for updating an existing record. */
    update = 2
}
/**
 * Options for configuring a {@link PropertyGrid}.
 */
export interface PropertyGridOptions {
    /** Optional id prefix used for field element ids. */
    idPrefix?: string;
    /** The property items to render as fields. */
    items: PropertyItem[];
    /** Optional local text prefix used to localize captions and hints. */
    localTextPrefix?: string;
    /** Optional initial value to load into the editors. */
    value?: any;
    /** The grid mode; defaults to {@link PropertyGridMode.insert}. */
    mode?: PropertyGridMode;
    /**
     * Asks the editors whose classes support both (see Widget.isDeferredInit) to defer their initialization (true), e.g. to
     * load their lookups asynchronously, which a form that defers its own sets, or to initialize in their constructors
     * (false); {@link PropertyGrid.getEditorsLoading} waits for the ones that defer it.
     */
    deferInit?: boolean;
    /**
     * Where the labels of the fields are: "side", beside the editors, or "top", over them, which suits a form whose
     * fields are in columns. Without it, `PropertyGrid.defaultOptions.labelPlacement` applies. A dialog passes the one
     * of its form, see `LabelPlacementAttribute`.
     */
    labelPlacement?: "side" | "top";
}
/**
 * Options for the {@link EntityLocalizer}.
 */
export interface EntityLocalizerOptions {
    /** Resolves an element by id within the dialog. */
    byId: (id: string) => Fluent;
    /** Id prefix used for generated elements. */
    idPrefix: string;
    /** Whether the entity is new (no id). */
    isNew: () => boolean;
    /**
     * Maps a source property item to the item used in the localization grid. The default
     * returns the item as is. Return an item with `localizable: false` to skip it, or a copy
     * with modified permissions / insertable / updatable flags to customize editability
     * (e.g. require a translation specific permission).
     */
    mapSourceItem?: (item: PropertyItem) => PropertyItem;
    /** Returns the localization toggle button. */
    getButton: () => Fluent;
    /** Returns the current entity. */
    getEntity: () => any;
    /** Returns the list of available languages. */
    getLanguages: () => LanguageList;
    /** Returns the property grid element. */
    getPropertyGrid: () => Fluent;
    /** Returns the toolbar button elements. */
    getToolButtons: () => HTMLElement[];
    /** Options for the localization property grid. */
    pgOptions: PropertyGridOptions;
    /** Retrieves existing localizations for the entity. */
    retrieveLocalizations: () => PromiseLike<{
        [languageId: string]: any;
    }>;
    /** Validates the main form before switching modes. */
    validateForm: () => boolean;
}
/**
 * Manages the localization grid for an entity dialog, letting users edit
 * translations of localizable fields for each language.
 */
export declare class EntityLocalizer {
    protected grid: PropertyGrid;
    protected pendingValue: any;
    protected lastValue: any;
    protected targetLanguage: HTMLSelectElement;
    private options;
    /** The request for the translations that is not answered yet, for the record that is loaded. */
    private loadRequest;
    /**
     * Creates a localizer and builds the localization grid.
     * @param opt - Options for the localizer.
     */
    constructor(opt: EntityLocalizerOptions);
    /**
     * Destroys the localization grid.
     */
    destroy(): void;
    /**
     * Clears pending and last localization values.
     */
    clearValue(): void;
    /**
     * Loads the translations of the record that is just loaded, when they are what is shown.
     */
    recordLoaded(): void;
    /**
     * Whether the localization grid is enabled (there are localizable fields).
     * @returns True when enabled.
     */
    isEnabled(): boolean;
    /**
     * Maps a source property item to the item used in the localization grid, using the
     * dialog supplied {@link EntityLocalizerOptions.mapSourceItem} callback. The callback
     * may return a modified item (e.g. with different permissions / insertable / updatable
     * flags, or `localizable: false` to skip it), or null/undefined to use the item as is.
     * @param item - Source property item.
     * @returns The item to use.
     */
    protected mapSourceItem(item: PropertyItem): PropertyItem;
    /**
     * Applies the insert/update mode to the localization grid, so that insertable /
     * updatable flags and field level permissions are evaluated for the current operation.
     * The dialog calls this whenever the main property grid mode changes.
     * @param mode - The property grid mode.
     */
    setMode(mode: PropertyGridMode): void;
    /**
     * Whether the dialog is currently in localization mode.
     * @returns True when in localization mode.
     */
    protected isLocalizationMode(): boolean;
    /**
     * Whether the localization values changed since the last save.
     * @returns True when changed.
     */
    protected isLocalizationModeAndChanged(): boolean;
    /** Takes what is edited in the localization grid, so that it is a part of the save request. */
    private takeChanges;
    /**
     * Whether there are translations that the user changed, and that are not saved yet.
     * @returns True if there are any.
     */
    hasPendingChanges(): boolean;
    /**
     * Toggles localization mode and loads/saves localization values.
     */
    buttonClick(): void;
    /**
     * Loads localization values into the grid.
     */
    protected loadLocalization(): void;
    /**
     * Copies current field values into the localization grid as hints.
     */
    protected setLocalizationGridCurrentValues(): void;
    /**
     * Returns the localization values from the grid, keyed by language and field.
     * @returns The localization values.
     */
    protected getLocalizationGridValue(): any;
    /**
     * Adds pending localizations to a save request.
     * @param req - The save request to modify.
     */
    editSaveRequest(req: SaveRequest<any>): void;
    /**
     * Returns pending localizations grouped by language.
     * @returns The pending localizations.
     */
    protected getPendingLocalizations(): any;
    /**
     * Updates the UI to reflect the current localization mode.
     */
    updateInterface(): void;
}
/**
 * Identifies how a save operation was initiated.
 */
export type SaveInitiator = "save-and-close" | "apply-changes" | "save-and-new" | "save-and-next";
/**
 * Creates a toolbar button that saves the entity and closes the dialog. Ctrl+S is the last one of its hotkeys, so it is for
 * the apply changes button in a dialog that shows that one, and for this button in the others.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export declare function saveAndCloseToolButton(opt?: ToolButton): ToolButton;
/**
 * Creates a toolbar button that saves the entity and keeps the dialog open.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export declare function applyChangesToolButton(opt?: ToolButton): ToolButton;
/**
 * Creates the cancel button of a dialog that has its save button in its footer, which closes it without saving.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export declare function cancelToolButton(opt?: ToolButton): ToolButton;
/**
 * Creates the item of the save button that saves the entity and loads a new one, see `saveSplitToolButton`.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export declare function saveAndNewToolButton(opt?: ToolButton): ToolButton;
/**
 * Creates the item of the save button that saves the entity and loads the next one of the list the dialog was
 * opened from, see `saveSplitToolButton` and `EntityDialog.navigationSource`.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export declare function saveAndNextToolButton(opt?: ToolButton): ToolButton;
/**
 * Makes a save button a split button, whose arrow opens the other ways of saving, e.g. the apply changes button as
 * its "Save & Keep Open" item. An item that has a hint and no title, like the apply changes button, has its hint
 * as its title, and the items have no icons and colors of their own.
 * @param save - The save button, e.g. the result of `saveAndCloseToolButton`.
 * @param items - The other buttons, e.g. the results of `applyChangesToolButton` and `saveAndNewToolButton`.
 * @returns Tool button definition.
 */
export declare function saveSplitToolButton(save: ToolButton, items: ToolButton[]): ToolButton;
/**
 * Creates a toolbar button that deletes the entity.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export declare function deleteToolButton(opt?: ToolButton): ToolButton;
/**
 * Creates a toolbar button that undeletes a soft-deleted entity.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export declare function undeleteToolButton(opt?: ToolButton): ToolButton;
/**
 * Creates a toolbar button that switches the dialog to edit mode.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export declare function editToolButton(opt?: ToolButton): ToolButton;
/**
 * Creates a toolbar button that toggles the localization editor.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export declare function localizationToolButton(opt?: ToolButton): ToolButton;
/**
 * Creates a toolbar button that clones the current entity.
 * @param opt - Optional overrides merged into the button definition.
 * @returns Tool button definition.
 */
export declare function cloneToolButton(opt?: ToolButton): ToolButton;
/** The arguments of the handler of `EntityDialog.enableUnsavedChangesGuard`. */
export interface UnsavedChangesGuardArgs {
    dialog: EntityDialog<any, any>;
    /** Set to true to leave the dialog without the guard. */
    cancel: boolean;
}
/**
 * Base dialog for editing entities, integrating property grids, save/delete
 * operations, localization, and toolbar buttons.
 * @typeParam TItem - Entity row type.
 * @typeParam P - Widget props type.
 */
export declare class EntityDialog<TItem, P = {}> extends BaseDialog<P> implements IEditDialog, IReadOnly {
    #private;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    private _entity;
    private _entityId;
    protected propertyItemsData: PropertyItemsData;
    protected propertyGrid: PropertyGrid;
    /**
     * Settings for all entity dialogs, which an application sets in its script initialization. They are not merged
     * into the options of a dialog: each dialog reads them when it needs them. A dialog changes one for itself by
     * overriding the method that the setting names, e.g. `useSaveSplitButton` for `saveSplitButton`.
     */
    static readonly defaultOptions: {
        /**
         * Whether the save and apply changes buttons of the dialogs are one split button: its main part saves and
         * closes, and its arrow opens "Save & Keep Open", which is the apply changes button, "Save & New" and
         * "Save & Next". With `buttonPlacement`, "Save & Keep Open" is where `applyChangesPlacement` tells instead. A
         * dialog can tell it for itself by overriding `useSaveSplitButton`. Default is null, which is false.
         */
        saveSplitButton: boolean;
        /**
         * Whether the dialogs place their buttons like a modal with a header and a footer, also as a panel: the save
         * button, as a primary button, and a cancel button in the footer, the toolbar with the other buttons in the
         * title bar, next to the title, and the duplicate and delete buttons in the actions menu of the toolbar. See
         * also `applyChangesPlacement`. A
         * dialog can tell it for itself by overriding `useButtonPlacement`. Default is null, which is false.
         */
        buttonPlacement: boolean;
        /**
         * Where the dialogs with `buttonPlacement` have their apply changes button, which does not close the dialog like the
         * ones in the footer: `hint` has it as a small button in the hint of its hotkey at the start of the footer, e.g.
         * "Ctrl S to save & keep open", and as a button of the footer where the hint is not shown, e.g. on a phone. `toolbar`
         * has it as the first button of the toolbar, as an icon with a tooltip.
         * A dialog can tell it for itself by overriding `getApplyChangesPlacement`. Default is null, which is `hint`.
         */
        applyChangesPlacement: "hint" | "toolbar";
        /**
         * Whether the dialogs keep a record with unsaved changes from being left by mistake: closing such a dialog
         * shows "Keep editing" and "Discard changes" in place of its cancel button, with a message, and every
         * further try shakes "Discard changes"; a dialog with no cancel button in its footer asks to discard in a
         * confirmation. Leaving the page asks too. A dialog can tell it for itself by overriding
         * `useUnsavedChangesGuard`. Default is null, which is false. `EntityDialog.enableUnsavedChangesGuard` turns
         * it on with a handler that can leave some dialogs out.
         */
        unsavedChangesGuard: boolean;
        /**
         * Whether the dialogs that have a `navigationSource`, e.g. the grid they were opened from, have previous and
         * next record buttons that load the record before or after theirs in it. A dialog can tell it for itself by
         * overriding `useRecordNavigation`. Default is null, which is true.
         */
        recordNavigation: boolean;
        /**
         * The most visible fields of a form that opens as a modal dialog, though the entity dialogs open as panels: a
         * dialog with no tabs and at most this many fields in its form, unless its class asks for a panel itself, i.e.
         * has a panel attribute of its own and not only the one of `EntityDialog`. Opening it with `dialogOpen(true)`,
         * or `openDialogAsPanel` of an inplace add, still makes it a panel. A dialog can tell it for itself by
         * overriding `getPreferPanel`. Default is null, which is 6; 0 turns it off.
         */
        smallFormFields: number;
        /**
         * Called with the standard toolbar buttons of each dialog, e.g. to give the apply changes button a title, a
         * button a hint or another icon, or to add or remove a button. It can change the buttons in place or return
         * other ones. It runs before the save button becomes a split button and before the buttons are placed in the
         * footer, title bar and actions menu, so a title given to the apply changes button is also its title as an item
         * of the split button, while `saveSplitButton` and `buttonPlacement` still decide where they are. The dialog is
         * the second argument; it is an `EntityGridDialog` for one, which shares these buttons. A dialog can still
         * override `getToolbarButtons` for itself. Default is null.
         */
        entityToolbarButtons: (buttons: ToolButton[], dialog: EntityDialog<any, any>) => ToolButton[] | void;
    };
    private static unsavedChangesGuardHandler;
    /**
     * Turns the guard of the unsaved changes on for the entity dialogs, see
     * `EntityDialog.defaultOptions.unsavedChangesGuard`. A handler can leave a dialog out by setting `cancel`, e.g.
     * by its type; a dialog class can do so itself by overriding `useUnsavedChangesGuard`.
     * @param handler - Called once for each dialog that is created.
     */
    static enableUnsavedChangesGuard(handler?: (args: UnsavedChangesGuardArgs) => void): void;
    /** Whether the guard is used by the dialog, as its handler told when it was first asked. */
    private unsavedGuardUsed;
    /** What the dialog would save, as it was when its record was loaded, see `hasUnsavedChanges`. */
    private unsavedGuardState;
    private unsavedGuardChecks;
    private unsavedGuardLeaving;
    /** Whether the guard of the unsaved changes is shown in the footer. */
    private unsavedGuardShown;
    /** What "Discard changes" does instead of closing the dialog, see `leaveGuarded`. */
    private unsavedGuardLeave;
    private unsavedGuardMessage;
    private unsavedGuardUnload;
    private navSource;
    private navUnsubscribe;
    /** The index the record last had in the navigation source, to step from when it is not there any more. */
    private navLastIndex;
    private navBusy;
    /**
     * The list of records the dialog steps through with its previous and next record buttons, e.g. the grid or the
     * view it was opened from. An entity grid sets itself for the dialogs it opens, unless one is set already; null
     * for a dialog without these buttons. See also `useRecordNavigation`.
     */
    get navigationSource(): RecordNavigationSource;
    set navigationSource(value: RecordNavigationSource);
    /**
     * Whether the dialog has previous and next record buttons while it has a `navigationSource`, which is by
     * `EntityDialog.defaultOptions.recordNavigation`, true by default; a dialog can override it for itself.
     */
    protected useRecordNavigation(): boolean;
    /**
     * Returns where the record of the dialog is in its `navigationSource`; null when it has none, does not use it,
     * or has no record that is in it, e.g. a new one. A record that was in it and is not any more, e.g. as it does not
     * match the filters of the grid after a save, has an index of -1, and can still be stepped from.
     */
    protected getRecordPosition(): RecordPosition | null;
    /**
     * Loads the record before or after the one of the dialog in its `navigationSource`, after its unsaved changes
     * are discarded, if it has any, see `leaveGuarded`.
     * @param direction - -1 for the record before it, 1 for the one after it.
     */
    navigateRecord(direction: -1 | 1): void;
    /** Steps to a record like {@link navigateRecord}, and calls `stayed` when the dialog is left with its record. */
    private navigateRecordOr;
    /** Puts the ID of the record that was stepped to into the route of the dialog, in place of the one before. */
    private updateRecordRoute;
    /**
     * Returns the button with the previous and next record buttons of the dialog, a `stepper` with where its record
     * is in its `navigationSource` between them, e.g. "3 of 120". It is shown while the record is in a list of more
     * than one. Like the other buttons of a dialog with its toolbar in its title bar, it is in the actions menu in a
     * narrow one; a dialog can return it with `inActionsMenu: false` to keep it there, or return null to have none.
     */
    protected getRecordNavigationButton(): ToolButton | null;
    /** The number of the save calls that did not end yet, which is set only after the first one. */
    private savesInProgress;
    private changesInProgress;
    private destroyAfterChanges;
    private endHandlerWaits;
    protected saveAndCloseButton: Fluent;
    protected applyChangesButton: Fluent;
    protected saveAndNewButton: Fluent;
    protected saveAndNextButton: Fluent;
    /** The hint of the hotkey of the save button in the footer; null when the dialog has none. */
    private saveHotkeyHint;
    /** The toolbar whose changes the hint follows. */
    private hintToolbar;
    /** Whether the hint tells that the hotkey keeps the dialog open. */
    private saveHintKeepsOpen;
    /** A copy of the entity the dialog was opened with for a new record, which "Save & New" loads again. */
    private newEntityTemplate;
    /** Set by a dialog that opens this one to clone its record, whose values are not those of a new record. */
    private loadingClone;
    protected deleteButton: Fluent;
    protected undeleteButton: Fluent;
    protected cloneButton: Fluent;
    protected editButton: Fluent;
    protected localizer: EntityLocalizer;
    protected localizerButton: Fluent;
    /**
     * Static event raised after any entity dialog loads an entity, a new one or one by its id, once the dialog has
     * updated its interface for it.
     */
    static readonly onAfterLoadEntity: PubSub<EntityDialogEvent>;
    /** Raised after this dialog loads an entity. */
    readonly onAfterLoadEntity: PubSub<EntityDialogEvent>;
    /**
     * Creates an entity dialog and loads property items.
     * @param props - Widget props forwarded to the base dialog.
     */
    constructor(props?: WidgetProps<P>);
    /**
     * Initializes a dialog that defers its initialization (see {@link Widget.isDeferredInit}): its form and localizer, with the
     * property items it loads asynchronously, and then {@link afterInit}, either of which may be async.
     */
    protected deferredInit(): void | PromiseLike<void>;
    /**
     * The entity type of the dialog, e.g. "Northwind.Order", which is the class name of the dialog without its root
     * namespace and "Dialog" suffix, unless the dialog gives another one.
     */
    get entityType(): string;
    /**
     * Called once property items are available; initializes the property grid and localizer.
     * @param itemsData - Property items data.
     */
    protected propertyItemsReady(itemsData: PropertyItemsData): void | PromiseLike<void>;
    /**
     * Hook invoked after the dialog is initialized, which may be async in a dialog that defers its initialization, see
     * {@link Widget.isDeferredInit}.
     */
    protected afterInit(): void | PromiseLike<void>;
    /**
     * Whether property items should be loaded asynchronously.
     * @returns True when async loading is used; false by default.
     * @deprecated Defer the initialization instead, see {@link Widget.isDeferredInit}, which loads them asynchronously and waits for
     * them.
     */
    /**
     * Whether the dialog opens as a panel when the one that opens it doesn't tell. A small form opens as a modal dialog,
     * unless the class asks for a panel itself, see `EntityDialog.defaultOptions.smallFormFields`.
     */
    protected getPreferPanel(): boolean | undefined;
    /**
     * Whether the form is small enough to open as a modal dialog: no tabs, and at most
     * `EntityDialog.defaultOptions.smallFormFields` visible fields.
     */
    protected isSmallForm(): boolean;
    protected useAsync(): boolean;
    /**
     * Cleans up the property grid, localizer, and toolbar buttons.
     */
    destroy(): void;
    /**
     * Returns the current entity.
     * @returns The entity.
     */
    get entity(): TItem;
    /** Sets the current entity. */
    protected set entity(value: TItem);
    /** @deprecated use entityId */
    protected get_entityId(): any;
    /**
     * Returns the current entity id.
     * @returns The entity id.
     */
    get entityId(): any;
    /** Sets the current entity id. */
    protected set entityId(value: any);
    /**
     * Returns the value of the entity name field.
     * @returns The name field value.
     */
    protected getEntityNameFieldValue(): any;
    /**
     * Returns the title for the dialog based on the current mode.
     * @returns The dialog title.
     */
    protected getEntityTitle(): RenderableContent;
    /**
     * Updates the dialog title from the entity.
     */
    protected updateTitle(): void;
    /**
     * Returns the subtitle shown under the title of the dialog, e.g. whose record it is. None by default.
     * @returns The subtitle, or null for none.
     */
    protected getEntitySubtitle(): RenderableContent;
    /**
     * Whether the dialog is in clone mode.
     * @returns True when cloning.
     */
    protected isCloneMode(): boolean;
    /**
     * Whether the dialog is editing an existing entity.
     * @returns True when editing.
     */
    protected isEditMode(): boolean;
    /**
     * Whether the current entity is soft-deleted.
     * @returns True when deleted.
     */
    protected isDeleted(): boolean;
    /**
     * Whether the dialog is creating a new entity.
     * @returns True when new.
     */
    protected isNew(): boolean;
    /**
     * Whether the entity is new or soft-deleted.
     * @returns True when new or deleted.
     */
    protected isNewOrDeleted(): boolean;
    /**
     * Returns the delete request for the current entity.
     * @returns The delete request.
     */
    protected getDeleteRequest(): DeleteRequest;
    /**
     * Returns the options for the delete service call.
     * @param callback - Callback invoked on success.
     * @returns Service options.
     */
    protected getDeleteOptions(callback: (response: DeleteResponse) => void): ServiceOptions<DeleteResponse>;
    /**
     * Executes the delete service call.
     * @param options - Service options.
     * @param callback - Callback invoked on success.
     * @returns A promise resolving to the delete response.
     */
    protected deleteHandler(options: ServiceOptions<DeleteResponse>, callback: (response: DeleteResponse) => void): PromiseLike<DeleteResponse>;
    /**
     * Returns the delete service method name.
     * @returns The service method.
     */
    protected getDeleteServiceMethod(): string;
    /**
     * Deletes the current entity.
     * @param callback - Callback invoked on success.
     * @returns A promise resolving to the delete response.
     */
    protected doDelete(callback: (response: DeleteResponse) => void): PromiseLike<DeleteResponse>;
    /**
     * Hook invoked after a successful delete.
     * @param response - The delete response.
     */
    protected onDeleteSuccess(response: DeleteResponse): void;
    /**
     * Returns the row definition for this dialog.
     * @returns The row definition, or null.
     */
    protected getRowDefinition(): IRowDefinition;
    private _entityType;
    /**
     * Returns the entity type name derived from the dialog class name.
     * @returns The entity type.
     */
    protected getEntityType(): string;
    private _formKey;
    /**
     * Returns the form key used to load property items.
     * @returns The form key.
     */
    protected getFormKey(): string;
    private _localTextDbPrefix;
    /**
     * Returns the local text database prefix for this dialog.
     * @returns The local text db prefix.
     */
    protected getLocalTextDbPrefix(): string;
    /**
     * Returns the local text prefix for this dialog.
     * @returns The local text prefix.
     */
    protected getLocalTextPrefix(): string;
    private _entitySingular;
    /**
     * Returns the localized singular name for the entity.
     * @returns The entity singular name.
     */
    protected getEntitySingular(): string;
    private _nameProperty;
    /**
     * Returns the name property for the entity.
     * @returns The name property name.
     */
    protected getNameProperty(): string;
    private _idProperty;
    /**
     * Returns the id property for the entity.
     * @returns The id property name.
     */
    protected getIdProperty(): string;
    private _isActiveProperty;
    /**
     * Returns the is-active property for the entity.
     * @returns The is-active property name.
     */
    protected getIsActiveProperty(): string;
    protected getIsDeletedProperty(): string;
    /**
     * Returns the concurrency version property for the entity, if any.
     * @returns The concurrency version property name.
     */
    protected getConcurrencyVersionProperty(): string;
    private _service;
    protected getService(): string;
    /**
     * Loads an entity or id into the dialog.
     * @param entityOrId - Entity instance or identifier to load.
     * @param done - Callback invoked when loading completes.
     * @param fail - Optional callback invoked on failure.
     * @returns A promise resolving to the retrieve response.
     */
    load(entityOrId: any, done: () => void, fail?: (ex: any) => void): PromiseLike<RetrieveResponse<TItem>>;
    /**
     * Loads a new empty entity and opens the dialog.
     * @param asPanel - When true, opens as a panel.
     */
    loadNewAndOpenDialog(asPanel?: boolean): void;
    /**
     * Loads an entity and opens the dialog.
     * @param entity - The entity to load.
     * @param asPanel - When true, opens as a panel.
     */
    loadEntityAndOpenDialog(entity: TItem, asPanel?: boolean): void;
    /**
     * Loads a retrieve response into the dialog.
     * @param data - The retrieve response data.
     */
    protected loadResponse(data: any): void;
    /**
     * Whether the dialog keeps its record from being left with unsaved changes, see
     * `EntityDialog.defaultOptions.unsavedChangesGuard`, which a dialog can override for itself.
     */
    protected useUnsavedChangesGuard(): boolean;
    /**
     * Returns what tells the unsaved changes of the dialog: what it would save, as a string, which is compared with
     * the one taken when the record was loaded. Override to add what is edited outside the form.
     */
    protected getUnsavedChangesState(): string;
    /**
     * Takes what the dialog would save now as its saved state, so it has no unsaved changes until it is edited
     * again. It is called when a record is loaded; call it after changing the form in code, e.g. after a value is
     * saved by a service of its own and put into the form.
     */
    protected resetUnsavedChanges(): void;
    /**
     * Whether the dialog has changes that are not saved. It is false for a dialog without the guard, see
     * `useUnsavedChangesGuard`, and after a save or a delete until a record is loaded again.
     */
    hasUnsavedChanges(): boolean;
    /**
     * Adds a check of something that is edited in the dialog outside its form and saved on its own, e.g. a note that
     * is being written in a tab: while it returns true, the dialog has unsaved changes, see `hasUnsavedChanges`, also
     * right after its record is saved, and in view mode. It is only asked in a dialog that uses the guard, see
     * `useUnsavedChangesGuard`.
     * @param check - Returns whether there is something that would be lost.
     */
    addUnsavedChangesCheck(check: () => boolean): void;
    private hasOtherUnsavedChanges;
    /**
     * Runs an action that leaves the record of the dialog, e.g. one that loads another record into it: at once when
     * there are no unsaved changes, and otherwise when "Discard changes" of the guard is clicked.
     * @param leave - The action; null closes the dialog.
     * @param result - The result the dialog is closed with when there is no action.
     */
    leaveGuarded(leave?: () => void, result?: string): void;
    /** Its window is disposed after the answer of a save or delete that it is closed before, see initDialog. */
    private get disposesWindowItself();
    /** @inheritdoc */
    protected onDialogClose(result?: string): void;
    /** @inheritdoc */
    dialogClose(result?: string): void;
    /** Hides the guard of the unsaved changes, as "Keep editing" does. */
    protected hideUnsavedChangesGuard(): void;
    protected initDialog(): void;
    /**
     * Loads an entity into the property grid.
     * @param entity - The entity to load.
     */
    protected loadEntity(entity: TItem): void;
    /**
     * Hook invoked before loading an entity; clears localization state.
     * @param entity - The entity being loaded.
     */
    protected beforeLoadEntity(entity: TItem): void;
    /**
     * Hook invoked after loading an entity; updates the interface and title.
     */
    protected afterLoadEntity(): void;
    /**
     * Loads an entity by id and opens the dialog.
     * @param entityId - The entity id to load.
     * @param asPanel - When true, opens as a panel.
     * @param callback - Optional callback invoked on success.
     * @param fail - Optional callback invoked on failure.
     * @returns A promise resolving to the retrieve response.
     */
    loadByIdAndOpenDialog(entityId: any, asPanel?: boolean, callback?: (response: RetrieveResponse<TItem>) => void, fail?: () => void): PromiseLike<RetrieveResponse<TItem>>;
    /**
     * Hook invoked when data starts loading.
     * @param data - The retrieve response data.
     */
    protected onLoadingData(data: RetrieveResponse<TItem>): void;
    /**
     * Returns the options for the retrieve service call.
     * @param id - The entity id to load.
     * @param callback - Callback invoked on success.
     * @returns Service options.
     */
    protected getLoadByIdOptions(id: any, callback: (response: RetrieveResponse<TItem>) => void): ServiceOptions<RetrieveResponse<TItem>>;
    /**
     * Returns the retrieve request for an entity id.
     * @param id - The entity id.
     * @returns The retrieve request.
     */
    protected getLoadByIdRequest(id: any): RetrieveRequest;
    /**
     * Reloads the current entity by id.
     */
    protected reloadById(): void;
    /**
     * Returns the retrieve service method name.
     * @returns The service method.
     */
    protected getRetrieveServiceMethod(): string;
    /**
     * Loads an entity by id.
     * @param id - The entity id.
     * @param callback - Optional callback invoked on success.
     * @param fail - Optional callback invoked on failure.
     * @returns A promise resolving to the retrieve response.
     */
    loadById(id: any, callback?: (response: RetrieveResponse<TItem>) => void, fail?: () => void): PromiseLike<RetrieveResponse<TItem>>;
    /**
     * Executes the retrieve service call.
     * @param options - Service options.
     * @param callback - Callback invoked on success.
     * @param fail - Callback invoked on failure.
     * @returns A promise resolving to the retrieve response.
     */
    protected loadByIdHandler(options: ServiceOptions<RetrieveResponse<TItem>>, callback: (response: RetrieveResponse<TItem>) => void, fail: () => void): PromiseLike<RetrieveResponse<TItem>>;
    /**
     * Retrieves existing localizations for the current entity.
     * @returns A promise resolving to the localizations keyed by language.
     */
    protected retrieveLocalizations(): Promise<Record<string, Partial<TItem>>>;
    /**
     * Returns the options for the entity localizer.
     * @returns Localizer options.
     */
    protected getLocalizerOptions(): EntityLocalizerOptions;
    /**
     * Initializes the entity localizer.
     */
    protected initLocalizer(): void;
    /**
     * Returns the list of languages for localization.
     * @returns The language list.
     */
    protected getLanguages(): LanguageList;
    /**
     * Maps a property item to the item used in the localization grid. The default returns
     * the item as is (return null for the same effect). Override to clear or modify
     * permissions / insertable / updatable flags, or to exclude items by returning an item
     * with `localizable: false`.
     * @param item - Property item.
     * @returns The item to use, or null to use the item as is.
     */
    protected mapSourceItem(item: PropertyItem): PropertyItem;
    /**
     * Initializes the property grid from the PropertyGrid element.
     */
    protected initPropertyGrid(): void;
    /**
     * Returns the property items for this dialog.
     * @returns The property items.
     */
    protected getPropertyItems(): PropertyItem[];
    /**
     * Loads the property items data, either from script data or local items.
     * @returns The property items data.
     */
    protected getPropertyItemsData(): PropertyItemsData;
    /**
     * Asynchronously loads the property items data, which a dialog that defers its initialization uses. A subclass that
     * gives its items by overriding only the sync {@link getPropertyItemsData}, or {@link getPropertyItems} without a
     * script to load, gets them here too, as the sync loader would.
     * @returns A promise resolving to the property items data.
     */
    protected getPropertyItemsDataAsync(): Promise<PropertyItemsData>;
    /**
     * Returns the options for the property grid.
     * @returns Property grid options.
     */
    protected getPropertyGridOptions(): PropertyGridOptions;
    /**
     * Commits pending edits in the property grid.
     * @returns True when the commit succeeds.
     */
    protected commitEdits(): Promise<boolean>;
    /**
     * Validates the form before saving.
     * @returns True when the form is valid.
     */
    protected validateBeforeSave(): boolean;
    /**
     * Returns the create service method name.
     * @returns The service method.
     */
    protected getCreateServiceMethod(): string;
    /**
     * Returns the update service method name.
     * @returns The service method.
     */
    protected getUpdateServiceMethod(): string;
    /**
     * Returns the options for the save service call.
     * @param callback - Callback invoked on success.
     * @param initiator - How the save was initiated.
     * @returns Service options.
     */
    protected getSaveOptions(callback: (response: SaveResponse) => void, initiator?: SaveInitiator): ServiceOptions<SaveResponse>;
    /**
     * Returns the entity populated from the property grid.
     * @returns The saved entity.
     */
    protected getSaveEntity(): TItem;
    /**
     * Returns the save request for the current entity.
     * @returns The save request.
     */
    protected getSaveRequest(): SaveRequest<TItem>;
    /**
     * Hook invoked after a successful save.
     * @param response - The save response.
     * @param initiator - How the save was initiated.
     */
    protected onSaveSuccess(response: SaveResponse, initiator?: SaveInitiator): void;
    /**
     * Submits the save after validation.
     * @param callback - Callback invoked on success.
     * @param initiator - How the save was initiated.
     * @returns A promise resolving to the save response.
     */
    protected save_submitHandler(callback: (response: SaveResponse) => void, initiator: SaveInitiator): PromiseLike<SaveResponse>;
    /**
     * Validates and saves the entity.
     * @param callback - Optional callback invoked on success.
     * @param initiator - How the save was initiated.
     * @returns A promise resolving to the save response, or false when validation fails.
     */
    protected save(callback?: (response: SaveResponse) => void, initiator?: SaveInitiator): PromiseLike<SaveResponse> | false;
    /**
     * Executes the save service call. The button that saves is busy until the call ends, and the save buttons do nothing.
     * @param options - Service options.
     * @param callback - Callback invoked on success.
     * @param initiator - How the save was initiated.
     * @returns A promise resolving to the save response.
     */
    protected saveHandler(options: ServiceOptions<SaveResponse>, callback: (response: SaveResponse) => void, initiator: SaveInitiator): PromiseLike<SaveResponse>;
    /**
     * Shows a success message after saving.
     * @param response - The save response.
     * @param initiator - How the save was initiated.
     */
    protected showSaveSuccessMessage(response: SaveResponse, initiator?: SaveInitiator): void;
    /**
     * Whether the save and apply changes buttons are one split button, see
     * `EntityDialog.defaultOptions.saveSplitButton`, which a dialog can override for itself.
     */
    protected useSaveSplitButton(): boolean;
    /**
     * Whether the dialog places its buttons in its footer and title bar, see
     * `EntityDialog.defaultOptions.buttonPlacement`, which a dialog can override for itself.
     */
    protected useButtonPlacement(): boolean;
    /**
     * Where the dialog has its apply changes button when it places its buttons in its footer and title bar, see
     * `EntityDialog.defaultOptions.applyChangesPlacement`, which a dialog can override for itself.
     */
    protected getApplyChangesPlacement(): "hint" | "toolbar";
    /**
     * Whether the dialog offers "Save & New" for a new record, in the split save button. Override to return false
     * for a dialog whose new records can't be started by the dialog alone, e.g. one that is opened with values
     * that change from one record to the next.
     */
    protected canSaveAndNew(): boolean;
    /**
     * Returns the entity "Save & New" loads after saving: a copy of what the dialog was opened with for its new
     * record, e.g. the ID of its master record, so the next one starts the same way.
     */
    protected getSaveAndNewEntity(): TItem;
    /**
     * Returns the toolbar buttons for the entity dialog.
     * @returns Tool button definitions.
     */
    protected getToolbarButtons(): ToolButton[];
    /**
     * Whether the dialog offers "Save & Next" in the split save button, which saves its record and loads the next
     * one of its `navigationSource`: while it edits a record that has one after it there. Override to return false
     * for a dialog that should not have it.
     */
    protected canSaveAndNext(): boolean;
    /**
     * Returns the hint that tells the hotkey that saves beside the buttons in the footer, e.g. "Ctrl S
     * to save", for a dialog that has its save button there, see `useButtonPlacement`. It is asked when the
     * interface of the dialog is first updated, and when `keepsOpen` changes, and is hidden while the record can't be saved. The part of its text in
     * square brackets, e.g. "{0} to [save]", is a button that does what the hotkey does, when
     * `applyChangesPlacement` is `hint`. Override to return
     * null for a dialog without the hint, or something else to tell.
     * @param hotkey - "mod+s" when the save button has it, else the first hotkey of the button, and null when it has none.
     * @param keepsOpen - Whether the hotkey keeps the dialog open now, which it does not when only the save button is shown.
     */
    protected getSaveHotkeyHint(hotkey: string, keepsOpen?: boolean): RenderableContent;
    private hotkeyKeepsOpen;
    /** Does what the link in the hint says, unless the button for it is not there or is disabled since then. */
    private clickSaveLink;
    /**
     * Creates the hint of the hotkey of the save button when it is first needed, and shows or hides it.
     * @param again - Whether it is the second one of an update, after the dialog has shown or hidden its buttons itself.
     */
    private updateSaveHotkeyHint;
    private getEntityToolbarButtons;
    /**
     * Returns a clone of the current entity with identity and state fields removed. The fields of the upload editors
     * are left out, too, as their files belong to the current entity, and only new uploads are accepted for another one.
     * @returns The cloning entity.
     */
    protected getCloningEntity(): TItem;
    /**
     * Updates the interface to reflect the current mode and permissions.
     */
    protected updateInterface(): void;
    /**
     * Returns the undelete request for the current entity.
     * @returns The undelete request.
     */
    protected getUndeleteRequest(): UndeleteRequest;
    /**
     * Returns the options for the undelete service call.
     * @param callback - Optional callback invoked on success.
     * @returns Service options.
     */
    protected getUndeleteOptions(callback?: (response: UndeleteResponse) => void): ServiceOptions<UndeleteResponse>;
    /**
     * Executes the undelete service call.
     * @param options - Service options.
     * @param callback - Optional callback invoked on success.
     * @returns A promise resolving to the undelete response.
     */
    protected undeleteHandler(options: ServiceOptions<UndeleteResponse>, callback?: (response: UndeleteResponse) => void): PromiseLike<UndeleteResponse>;
    /**
     * Returns the undelete service method name.
     * @returns The service method.
     */
    protected getUndeleteServiceMethod(): string;
    /**
     * Undeletes the current entity.
     * @param callback - Optional callback invoked on success.
     * @returns Void or a promise resolving to the undelete response.
     */
    protected undelete(callback?: (response: UndeleteResponse) => void): void | PromiseLike<UndeleteResponse>;
    private _readonly;
    /** Whether the dialog is in read-only mode. */
    get readOnly(): boolean;
    /** Sets whether the dialog is in read-only mode. */
    set readOnly(value: boolean);
    /**
     * Returns whether the dialog is in read-only mode.
     * @returns True when read-only.
     */
    get_readOnly(): boolean;
    /**
     * Sets whether the dialog is in read-only mode and updates the interface.
     * @param value - True to enable read-only mode.
     */
    set_readOnly(value: boolean): void;
    /**
     * Returns the insert permission for the entity.
     * @returns The insert permission, or undefined.
     */
    protected getInsertPermission(): string;
    /**
     * Returns the update permission for the entity.
     * @returns The update permission, or undefined.
     */
    protected getUpdatePermission(): string;
    /**
     * Returns the delete permission for the entity.
     * @returns The delete permission, or undefined.
     */
    protected getDeletePermission(): string;
    /**
     * Whether the current user has delete permission.
     * @returns True when permitted.
     */
    protected hasDeletePermission(): boolean;
    /**
     * Returns the permission key required to undelete a row.
     * @returns Undelete permission or undefined.
     */
    protected getUndeletePermission(): string;
    /**
     * Checks whether the current user may undelete rows.
     * @returns True when undeletion is allowed.
     */
    protected hasUndeletePermission(): boolean;
    /**
     * Whether the current user has insert permission.
     * @returns True when permitted.
     */
    protected hasInsertPermission(): boolean;
    /**
     * Whether the current user has update permission.
     * @returns True when permitted.
     */
    protected hasUpdatePermission(): boolean;
    /**
     * Whether the current user has save permission (insert or update).
     * @returns True when permitted.
     */
    protected hasSavePermission(): boolean;
    protected editClicked: boolean;
    private editClickedAt;
    /**
     * Whether the dialog is in view mode (read-only display of an existing entity).
     * @returns True when in view mode.
     */
    protected isViewMode(): boolean;
    /**
     * Whether view mode is enabled for this dialog.
     * @returns True when view mode is used.
     */
    protected useViewMode(): boolean;
    /**
     * Renders the dialog contents with toolbar, form, and property grid.
     * @returns The rendered content.
     */
    protected renderContents(): any;
    /**
     * Returns the default language list for localization.
     * @returns The default language list.
     */
    static get defaultLanguageList(): string[][];
    /** Sets the default language list for localization. */
    static set defaultLanguageList(value: string[][]);
}
/** The event args of the events of an entity dialog, e.g. `EntityDialog.onAfterInit`. */
export interface EntityDialogEvent {
    /** The dialog that raised the event. */
    dialog: EntityDialog<any, any>;
}
/** Where an addon is placed in an entity dialog. */
export type DialogAddonPlacement = 
/** A tab after the tabs of the form, or of the template of the dialog, e.g. the history of the record. In a dialog
 * without tabs, it is a toolbar button that opens it in a dialog. */
"tab" | 
/** A button of the toolbar, e.g. a link to a page. */
"button" | 
/** An item of a menu of the toolbar, which collects the menu items of a dialog. */
"menu";
/**
 * Something that a feature adds to the dialogs of an entity type: a tab, e.g. the history of the record or a dashboard,
 * or a toolbar button or menu item, e.g. a link to a page with the record in its address. The addons of an entity type
 * come from the sources (see {@link DialogAddons.addSource}), e.g. the providers of the server, and the components of
 * the tabs from {@link DialogAddons.registerComponent}.
 *
 * The texts of `Title`, `Url` and `Options` may have placeholders of the fields of the record, e.g.
 * "~/Dashboards/customer?f.Customer={CustomerID}", which are filled from the record as it is edited, URL-encoded in the
 * address. An addon whose placeholder has no value, e.g. as no customer is chosen yet, is not shown until it has one.
 */
export interface DialogAddon {
    /** The key of the addon, unique in a dialog, e.g. "History", which is the key of its tab. */
    Key: string;
    /** Where it is placed, a tab by default. */
    Placement?: DialogAddonPlacement | string;
    /** The title of the tab, the button or the menu item, which may be a local text key. */
    Title?: string;
    /** The icon, e.g. "fa fa-history". */
    Icon?: string;
    /** The hint of a button or a menu item. */
    Hint?: string;
    /** The order of the addon among the others, lower first. */
    Order?: number;
    /** The key of the component that a tab shows, or that a button or a menu item opens in a dialog. */
    Component?: string;
    /** The address that a button or a menu item opens, instead of a component. */
    Url?: string;
    /** The target of the address, e.g. "_blank". */
    Target?: string;
    /** The key of the tab of the form that a button or a menu item is shown on only. */
    VisibleOnTab?: string;
    /** Whether it is shown for a new record too, false by default. */
    ShowForNew?: boolean;
    /** The options of the component. */
    Options?: Record<string, any>;
}
/** What a component of an addon gets: the dialog, the addon, and the record of the dialog. */
export interface DialogAddonContext {
    /** The entity dialog, or null when a page shows the addon, see {@link DialogAddons.createContext}. */
    dialog: EntityDialog<any, any> | null;
    /** The addon, as its source gave it. */
    addon: DialogAddon;
    /** The entity type of the dialog, e.g. "Northwind.Order". */
    entityType: string;
    /** The ID of the record of the dialog, or null for a new one. */
    entityId: any;
    /** The record of the dialog, with the values that are being edited. */
    entity: any;
    /** The options of the addon, with the placeholders of the fields of the record filled. */
    options: Record<string, any>;
    /**
     * Shows a count beside the title of the tab of the addon, e.g. how many notes the record has, or removes it with
     * null or zero. It does nothing for an addon that is not a tab.
     */
    setCount(count: number | null): void;
}
/** The record that addons are for, see {@link DialogAddons.createContext}. */
export interface DialogAddonRecord {
    /** The entity type, e.g. "Northwind.Order". */
    entityType: string;
    /** The ID of the record, or null for a new one. */
    entityId: any;
    /** The values of the record, which the placeholders of the texts of the addons are filled from. */
    entity: any;
    /** The entity dialog of the record, if it is in one. */
    dialog?: EntityDialog<any, any> | null;
}
/** A component that an addon shows in a tab or a dialog. */
export interface DialogAddonComponent {
    /** Called when the dialog loads another record, e.g. the next one, to show it. */
    update?(context: DialogAddonContext): void;
    /**
     * Whether it has something that is written but not saved, e.g. a note that is not added yet. The dialog then asks
     * before it is closed or another record is loaded, as it does for the unsaved changes of its form, when it uses
     * the unsaved changes guard.
     */
    hasUnsavedChanges?(): boolean;
    /** Called when the dialog is closed. */
    destroy?(): void;
}
/** Creates a component in its host element, e.g. the pane of a tab. */
export type DialogAddonFactory = (host: HTMLElement, context: DialogAddonContext) => DialogAddonComponent | void;
/** More about a component of an addon, see {@link DialogAddons.registerComponent}. */
export interface DialogAddonComponentOptions {
    /**
     * Gives the count that is shown beside the title of the tab of the addon before the tab is opened, e.g. how many
     * notes the record has. It is asked for every record that the dialog loads, until the tab is opened and its
     * component is created, which then sets the count itself, see {@link DialogAddonContext.setCount}.
     */
    count?: (context: DialogAddonContext) => number | null | PromiseLike<number | null>;
    /**
     * Whether a page that shows a record without an entity dialog, e.g. the one of the users or the roles, shows the
     * component too. The `dialog` of its context is null there. It is false by default, so a component that needs the
     * dialog is shown in the dialogs only.
     */
    pages?: boolean;
}
/** Gives the addons of the dialogs of an entity type, e.g. by asking the server. */
export type DialogAddonSource = (entityType: string) => DialogAddon[] | PromiseLike<DialogAddon[]>;
/** The arguments of the handler of {@link DialogAddons.enableAutoRegister}, which can change or cancel an addon. */
export interface DialogAddonRegisterArgs {
    dialog: EntityDialog<any, any>;
    /** A copy of the addon, which the handler may change for the dialog. */
    addon: DialogAddon;
    /** Set to true to leave the addon out of the dialog. */
    cancel: boolean;
}
/**
 * Adds what the features give to the dialogs of the entities: tabs, e.g. the history of a record, and toolbar buttons or
 * menu items, e.g. links to pages with the record in their addresses. The addons of an entity type come from the
 * sources ({@link DialogAddons.addSource}), e.g. the one of Serenity.Extensions that asks the providers of the server,
 * and the components of the tabs from {@link DialogAddons.registerComponent}.
 */
export declare namespace DialogAddons {
    /**
     * Registers a component that an addon shows, by the key that the addon gives in `Component`.
     * @param key - The key, e.g. "Serenity.Pro.Extensions.AuditHistory".
     * @param factory - Creates the component in its host element.
     * @param options - More about the component, e.g. the count that its tab shows before it is opened.
     */
    function registerComponent(key: string, factory: DialogAddonFactory, options?: DialogAddonComponentOptions): void;
    /**
     * Adds a source of the addons of the dialogs, e.g. one that asks the server. A key that two sources give is taken
     * from the first one.
     */
    function addSource(source: DialogAddonSource): void;
    /**
     * Adds the addons to every entity dialog that is created from then on. A handler can change an addon for a dialog,
     * or leave it out with `cancel`. It is not called for the pages that show addons, see {@link getAddons}, which have
     * options of their own for that.
     */
    function enableAutoRegister(registerHandler?: (args: DialogAddonRegisterArgs) => void): void;
    /**
     * Gets the addons of an entity type from the sources, in their order, for a page that shows a record without an
     * entity dialog and places the addons itself. It should show the components that {@link supportsPages} only. The
     * entity dialogs take theirs by {@link enableAutoRegister}.
     * @param entityType - The entity type, e.g. "Administration.User".
     * @returns Copies of the addons, which the caller may change; none when they can't be read.
     */
    function getAddons(entityType: string): Promise<DialogAddon[]>;
    /**
     * Creates the context of an addon for a record, which {@link createComponent}, {@link getCount} and {@link open} take.
     * @param addon - The addon.
     * @param record - The record that it is for.
     * @param setCount - Shows the count of the addon, e.g. beside the title of its tab.
     */
    function createContext(addon: DialogAddon, record: DialogAddonRecord, setCount?: (count: number | null) => void): DialogAddonContext;
    /** Gets the title of an addon in the current language, or its key if it has none. */
    function getTitle(addon: DialogAddon): string;
    /** Whether the component that an addon shows is registered, see {@link registerComponent}. */
    function hasComponent(addon: DialogAddon): boolean;
    /** Whether the component that an addon shows is registered for pages too, see {@link DialogAddonComponentOptions.pages}. */
    function supportsPages(addon: DialogAddon): boolean;
    /**
     * Creates the component of an addon in a host element.
     * @returns The component, or null when it is not registered.
     */
    function createComponent(host: HTMLElement, context: DialogAddonContext): DialogAddonComponent | null;
    /**
     * Gets the count of an addon whose component is not created yet, see {@link DialogAddonComponentOptions.count}.
     * @returns The count, null when it has none, or undefined when it can't be read.
     */
    function getCount(context: DialogAddonContext): Promise<number | null | undefined>;
    /** Opens an addon of a button or a menu item: its address, or its component in a dialog. */
    function open(context: DialogAddonContext): void;
    /**
     * Fills the placeholders of the fields of a record in a text, e.g. "~/Customer?id={CustomerID}", URL-encoded when it
     * is an address.
     * @returns The text, or null when a placeholder has no value, so that what it is for is not shown until it has one.
     */
    function fillTemplate(template: string | null | undefined, data: any, encode?: boolean): string | null;
    /** Forgets the addons that were read, e.g. after the permissions of the user change. */
    function reset(): void;
}
/**
 * Helper functions for extending jQuery UI dialogs.
 */
export declare namespace DialogExtensions {
    /**
     * Makes a jQuery UI dialog resizable and applies optional size constraints.
     * @param dialog - The dialog element or jQuery collection.
     * @param w - Optional width.
     * @param h - Optional height.
     * @param mw - Optional minimum width.
     * @param mh - Optional minimum height.
     */
    function dialogResizable(dialog: HTMLElement | ArrayLike<HTMLElement>, w?: any, h?: any, mw?: any, mh?: any): void;
    /**
     * Adds a maximize button to a jQuery UI dialog.
     * @param dialog - The dialog element or jQuery collection.
     */
    function dialogMaximizable(dialog: HTMLElement | ArrayLike<HTMLElement>): void;
}
/**
 * Options for the {@link UIDialogMaximizer} widget.
 */
export interface UIDialogMaximizerProps {
    /** Whether double-clicking the title bar toggles maximize. */
    dblclick?: boolean;
    /** Whether to show the maximize/restore buttons. */
    showButton?: boolean;
}
/**
 * Adds maximize / restore functionality to a jQuery UI dialog.
 * Ported from the jquery.dialogextend plugin, converted from a jQuery UI widget
 * into a plain class. Requires jQuery UI dialogs; it throws an error without them.
 */
export declare class UIDialogMaximizer extends Widget<UIDialogMaximizerProps> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /** Default options for the maximizer. */
    static readonly defaults: UIDialogMaximizerProps;
    private maximized;
    private snapshot;
    /**
     * Creates a maximizer for the dialog containing the given element.
     * @param props - Widget props including the dialog element.
     */
    constructor(props: WidgetProps<UIDialogMaximizerProps>);
    private addButton;
    /**
     * Returns the current state, e.g. "normal" or "maximized".
     * @returns True when the dialog is maximized.
     */
    get isMaximized(): boolean;
    private setMaximized;
    /**
     * Maximizes the dialog to fill the window.
     */
    maximize(): void;
    /**
     * Restores the dialog to its previous size and position.
     */
    restore(): void;
    private restoreSnapshot;
    private saveSnapshot;
}
/**
 * A dialog that edits a single entity's properties using a property grid,
 * with OK/Cancel buttons and optional static panel behavior.
 * @typeParam TItem - Entity row type.
 * @typeParam P - Widget props type.
 */
export declare class PropertyDialog<TItem, P> extends BaseDialog<P> {
    #private;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    private _entity;
    private _entityId;
    protected propertyItemsData: PropertyItemsData;
    private committingEdits;
    /**
     * Whether the dialog can be closed; false for static panels.
     * @returns True when the dialog is closable.
     */
    protected isClosable(): boolean;
    /**
     * Whether the dialog renders as a static (non-closable) panel.
     * @returns True when static.
     */
    protected isStatic(): boolean;
    /**
     * Creates a property dialog and loads property items.
     * @param props - Widget props forwarded to the base dialog.
     */
    constructor(props?: WidgetProps<P>);
    /**
     * Initializes a dialog that defers its initialization (see {@link Widget.isDeferredInit}): its form, with the property items it
     * loads asynchronously, and then {@link afterInit}, either of which may be async.
     */
    protected deferredInit(): void | PromiseLike<void>;
    /**
     * Called once property items are available; initializes the property grid and loads the initial entity.
     * @param itemsData - Property items data.
     */
    protected propertyItemsReady(itemsData: PropertyItemsData): void | PromiseLike<void>;
    /**
     * Hook invoked after the dialog is initialized, which may be async in a dialog that defers its initialization, see
     * {@link Widget.isDeferredInit}.
     */
    protected afterInit(): void | PromiseLike<void>;
    /**
     * Whether property items should be loaded asynchronously.
     * @returns True when async loading is used; false by default.
     * @deprecated Defer the initialization instead, see {@link Widget.isDeferredInit}, which loads them asynchronously and waits for
     * them.
     */
    protected useAsync(): boolean;
    /**
     * Cleans up the property grid and delegates to the base destroy.
     */
    destroy(): void;
    /**
     * Returns the dialog options with a narrower width.
     * @returns Dialog options.
     */
    protected getDialogOptions(): DialogOptions;
    /**
     * Returns the dialog buttons; static panels have none.
     * @returns Dialog button definitions.
     */
    protected getDialogButtons(): DialogButton[];
    /** Calls back at once, or once what is being edited in the editors, e.g. a cell of a grid, is a part of their values. */
    private commitEditsThen;
    /**
     * Handles the OK button click, validating before saving.
     */
    protected okClick(): void;
    /**
     * Closes the dialog with an OK result after validation passes.
     */
    protected okClickValidated(): void;
    /**
     * Closes the dialog with a cancel result.
     */
    protected cancelClick(): void;
    /**
     * Initializes the property grid from the PropertyGrid element.
     */
    protected initPropertyGrid(): void;
    /**
     * Returns the form key derived from the dialog class name.
     * @returns The form key.
     */
    protected getFormKey(): string;
    /**
     * Returns the options for the property grid.
     * @returns Property grid options.
     */
    protected getPropertyGridOptions(): PropertyGridOptions;
    /**
     * Returns the property items for this dialog.
     * @returns The property items.
     */
    protected getPropertyItems(): PropertyItem[];
    /**
     * Loads the property items data, either from script data or local items.
     * @returns The property items data.
     */
    protected getPropertyItemsData(): PropertyItemsData;
    /**
     * Asynchronously loads the property items data, which a dialog that defers its initialization uses. A subclass that
     * gives its items by overriding only the sync {@link getPropertyItemsData}, or {@link getPropertyItems} without a
     * script to load, gets them here too, as the sync loader would.
     * @returns A promise resolving to the property items data.
     */
    protected getPropertyItemsDataAsync(): Promise<PropertyItemsData>;
    /**
     * Returns the entity populated from the property grid.
     * @returns The saved entity.
     */
    protected getSaveEntity(): TItem;
    /**
     * Loads an empty entity into the property grid.
     */
    protected loadInitialEntity(): void;
    /**
     * Returns the current entity.
     * @returns The entity.
     */
    get entity(): TItem;
    /** Sets the current entity. */
    protected set entity(value: TItem);
    /**
     * Returns the current entity id.
     * @returns The entity id.
     */
    get entityId(): any;
    /** Sets the current entity id. */
    protected set entityId(value: any);
    /**
     * Validates the form before saving.
     * @returns True when the form is valid.
     */
    protected validateBeforeSave(): boolean;
    /**
     * Hook for subclasses to update the dialog title.
     */
    protected updateTitle(): void;
    protected propertyGrid: PropertyGrid;
    /**
     * Renders the dialog contents with a form and property grid.
     * @returns The rendered content.
     */
    protected renderContents(): any;
}
/**
 * Options controlling AutoNumeric formatting, parsing and display behavior.
 */
export interface AutoNumericOptions {
    /** allowed decimal separator characters
     * period "full stop" = '.'
     * comma = ','
     * @default '.'
     */
    aDec?: string;
    /** allow to declare alternative decimal separator which is automatically replaced by aDec
     * developed for countries the use a comma ',' as the decimal character
     * and have keyboards\numeric pads that have a period 'full stop' as the decimal characters (Spain is an example)
     * @default null
     */
    altDec?: string;
    /** determine if the default value will be formatted on page ready.
     * true = automatically formats the default value on page ready
     * false = will not format the default value
     * @default true
     */
    aForm?: boolean;
    /** allowed numeric values
     * please do not modify
     * @default '0123456789'
     */
    aNum?: string;
    /** allowed thousand separator characters
     * comma = ','
     * period "full stop" = '.'
     * apostrophe is escaped = '\''
     * space = ' '
     * none = ''
     * NOTE: do not use numeric characters
     * @default ','
     */
    aSep?: string;
    /** allowed currency symbol
     * Must be in quotes aSign: '$', a space is allowed aSign: '$ '
     * @default ''
     */
    aSign?: string;
    /** controls decimal padding
     * aPad: true - always Pad decimals with zeros
     * aPad: false - does not pad with zeros.
     * aPad: `some number` - pad decimals with zero to number different from mDec
     * thanks to Jonas Johansson for the suggestion
     * @default true
     */
    aPad?: boolean;
    /** digital grouping for the thousand separator used in Format
     * dGroup: '2', results in 99,99,99,999 common in India for values less than 1 billion and greater than -1 billion
     * dGroup: '3', results in 999,999,999 default
     * dGroup: '4', results in 9999,9999,9999 used in some Asian countries
     * @default '3'
     */
    dGroup?: string;
    /** controls leading zero behavior
     * lZero: 'allow', - allows leading zeros to be entered. Zeros will be truncated when entering additional digits. On focusout zeros will be deleted.
     * lZero: 'deny', - allows only one leading zero on values less than one
     * lZero: 'keep', - allows leading zeros to be entered. on fousout zeros will be retained.
     * @default 'allow'
     */
    lZero?: string;
    /** max number of decimal places = used to override decimal places set by the vMin & vMax values
     * value must be enclosed in quotes example mDec: '3',
     * This can also set the value via a call back function mDec: 'css:#
     * @default null
     */
    mDec?: number;
    /** method used for rounding
     * mRound: 'S', Round-Half-Up Symmetric (default)
     * mRound: 'A', Round-Half-Up Asymmetric
     * mRound: 's', Round-Half-Down Symmetric (lower case s)
     * mRound: 'a', Round-Half-Down Asymmetric (lower case a)
     * mRound: 'B', Round-Half-Even "Bankers Rounding"
     * mRound: 'U', Round Up "Round-Away-From-Zero"
     * mRound: 'D', Round Down "Round-Toward-Zero" - same as truncate
     * mRound: 'C', Round to Ceiling "Toward Positive Infinity"
     * mRound: 'F', Round to Floor "Toward Negative Infinity"
     * @default 'S'
     */
    mRound?: string;
    /** places brackets on negative value -$ 999.99 to (999.99)
     * visible only when the field does NOT have focus the left and right symbols should be enclosed in quotes and separated by a comma
     * nBracket: null, nBracket: '(,)', nBracket: '[,]', nBracket: '<,>' or nBracket: '{,}'
     * @default null
     */
    nBracket?: string;
    /** placement of currency sign
     * for prefix pSign: 'p',
     * for suffix pSign: 's',
     * @default 'p'
     */
    pSign?: string;
    /** maximum possible value
     * value must be enclosed in quotes and use the period for the decimal point
     * value must be larger than vMin
     * @default '9999999999999.99'
     */
    vMax?: any;
    /** minimum possible value
     * value must be enclosed in quotes and use the period for the decimal point
     * value must be smaller than vMax
     * @default '0.00'
     */
    vMin?: any;
    /** Displayed on empty string
     * wEmpty: 'empty', - input can be blank
     * wEmpty: 'zero', - displays zero
     * wEmpty: 'sign', - displays the currency sign
     * @default 'empty'
     */
    wEmpty?: string;
}
/**
 * A jQuery-independent port of the autoNumeric library for formatting numeric inputs.
 */
export declare class AutoNumeric {
    /** Default autoNumeric options. */
    static defaults: AutoNumericOptions;
    /**
     * Initializes autoNumeric on an input element.
     * @param input - The input element.
     * @param options - AutoNumeric options.
     */
    static init(input: HTMLInputElement, options: AutoNumericOptions): void;
    /**
     * Removes autoNumeric settings and event handlers from an input.
     * @param input - The input element.
     */
    static destroy(input: HTMLInputElement): void;
    /**
     * Updates autoNumeric settings on an input.
     * @param input - The input element.
     * @param options - The options to update.
     */
    static updateOptions(input: HTMLInputElement, options: AutoNumericOptions): void;
    /**
     * Sets the formatted value of an input.
     * @param input - The input element.
     * @param valueIn - The value to set.
     * @returns The formatted value.
     */
    static setValue(input: HTMLInputElement, valueIn: number | string): string;
    /**
     * Clears an input.
     * @param input - The input element.
     */
    static clear(input: HTMLInputElement): void;
    /**
     * Whether the number in an input is between the minimum and maximum of its settings. An empty one is, and also a number that
     * is set by {@link setValue} until it is changed, so that a record can be saved whose value the user didn't touch.
     * @param input - The input element.
     */
    static isInRange(input: HTMLInputElement): boolean;
    /**
     * Returns the unformatted numeric value of an input.
     * @param input - The input element.
     * @returns The numeric value as a string.
     */
    static getValue(input: HTMLInputElement): string;
    /**
     * Returns the autoNumeric settings for an input.
     * @param input - The input element.
     * @returns The settings.
     */
    static getSettings(input: HTMLInputElement): AutoNumericOptions;
    /**
     * Whether an input has an autoNumeric instance.
     * @param input - The input element.
     * @returns True when initialized.
     */
    static hasInstance(input: HTMLInputElement): boolean;
    /** Setting keys that can be passed through from editor options. */
    static readonly allowedSettingKeys: Set<string>;
}
/**
 * Where the caption of a checkbox is, when it is rendered in a form field.
 */
export declare enum CheckLabelPosition {
    /** The default: the caption is at the start (left in LTR) in the caption area, and the checkbox is after it, where the other editors start. */
    Start = 0,
    /** The checkbox is first and the caption is after it, on the end side (right in LTR). It saves horizontal space, and lets several checkboxes share a row. */
    End = 1,
    /** Like `End`, but the caption area before the checkbox is left empty, so the checkbox starts where the other editors do. For a checkbox alone in its row. */
    EndAligned = 2
}
/**
 * Options for the {@link BooleanEditor}.
 */
export interface BooleanEditorOptions {
    /**
     * Where the field caption is, when the editor is rendered in a form field. At the start in the caption area by default.
     * With `End`, the checkbox is placed first and the caption is shown after it, on the end side (right in LTR), which
     * saves horizontal space and lets several checkboxes share a row. `EndAligned` leaves the caption area empty, so the
     * checkbox lines up with the other editors, for one that is alone in its row.
     */
    labelPosition?: CheckLabelPosition;
    /**
     * Shows a switch instead of a checkbox, e.g. for a setting that turns something on or off. The value is the same.
     */
    switch?: boolean;
}
/**
 * An editor that renders a checkbox, or a switch with the `switch` option, for boolean values.
 * @typeParam P - Widget props type.
 */
export declare class BooleanEditor<P extends BooleanEditorOptions = BooleanEditorOptions> extends EditorWidget<P> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /** Creates the default checkbox input element.
     * @returns The checkbox input element. */
    static createDefaultElement(): HTMLInputElement;
    /** The checkbox input element that backs the editor. */
    readonly domNode: HTMLInputElement;
    /**
     * Creates a boolean editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Returns the current boolean value.
     * @returns True when the checkbox is checked.
     */
    get value(): boolean;
    /**
     * Returns the current boolean value.
     * @returns True when the checkbox is checked.
     */
    protected get_value(): boolean;
    /** Sets the boolean value.
     * @param value - The boolean value to set. */
    set value(value: boolean);
    /** Sets the boolean value.
     * @param value - The boolean value to set. */
    protected set_value(value: boolean): void;
}
/**
 * A single item in a check tree editor.
 * @typeParam TSource - The source item type.
 */
export interface CheckTreeItem<TSource> {
    /** Whether the item is selected. */
    isSelected?: boolean;
    /** Whether to hide the checkbox for this item. */
    hideCheckBox?: boolean;
    /** Whether all descendants are selected. */
    isAllDescendantsSelected?: boolean;
    /** Unique identifier of the tree item, used as the node key and selection value. */
    id?: string;
    /** Display text. */
    text?: string;
    /** Parent item id. */
    parentId?: string;
    /** Child items. */
    children?: CheckTreeItem<TSource>[];
    /** The source item. */
    source?: TSource;
}
/**
 * A grid-based editor that renders a hierarchical tree of checkboxes.
 * @typeParam TItem - The tree item type.
 * @typeParam P - Widget props type.
 */
export declare class CheckTreeEditor<TItem extends CheckTreeItem<TItem>, P = {}> extends DataGrid<TItem, P> implements IGetEditValue, ISetEditValue, IReadOnly {
    #private;
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /** Creates the default div element for the check tree editor.
     * @returns The div element. */
    static createDefaultElement(): HTMLDivElement;
    private itemById;
    /** The IDs of the value that have no item, as the items may come later. */
    private missingIds;
    /**
     * Creates a check tree editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Initializes an editor that defers its initialization (see Widget.isDeferredInit): the grid, and then what the
     * constructor does for the others.
     */
    protected deferredInit(): void | PromiseLike<void>;
    /**
     * Returns the id property name.
     * @returns "id".
     */
    protected getIdProperty(): string;
    /**
     * Returns the tree items to display.
     * @returns The tree items.
     */
    protected getTreeItems(): TItem[];
    /**
     * Loads the tree items into the view.
     */
    protected updateItems(): void;
    /**
     * Gets the edit value into a target object.
     * @param property - The property item.
     * @param target - The target object.
     */
    getEditValue(property: PropertyItem, target: any): void;
    /**
     * Sets the edit value from a source object.
     * @param source - The source object.
     * @param property - The property item.
     */
    setEditValue(source: any, property: PropertyItem): void;
    /**
     * Returns the toolbar buttons for the editor.
     * @returns Tool button definitions.
     */
    protected getButtons(): ToolButton[];
    /**
     * Hook invoked when an item's selection changes.
     * @param item - The item.
     */
    protected itemSelectedChanged(item: TItem): void;
    /**
     * Whether an item has the text that is searched, so that Select All selects it.
     * @param item - The item.
     */
    protected matchesSearch(item: TItem): boolean;
    /**
     * Returns the text for the select-all button.
     * @returns The select-all text.
     */
    protected getSelectAllText(): string;
    /**
     * Whether the tree uses a three-state hierarchy.
     * @returns True when three-state.
     */
    protected isThreeStateHierarchy(): boolean;
    /**
     * Initializes the grid with tree-specific styling.
     */
    protected initSleekGrid(): void;
    /**
     * Filters view items for the tree hierarchy.
     * @param item - The item to filter.
     * @returns True when the item matches.
     */
    protected onViewFilter(item: TItem): boolean;
    /**
     * Returns the initial collapse state for tree rows.
     * @returns True when collapsed.
     */
    protected getInitialCollapse(): boolean;
    /**
     * Processes the list response, setting tree indents.
     * @param response - The list response.
     * @returns The processed response.
     */
    protected onViewProcessData(response: ListResponse<TItem>): ListResponse<TItem>;
    /**
     * Handles cell clicks, toggling checkboxes and tree expansion.
     * @param e - Click event.
     * @param row - Row index.
     * @param cell - Cell index.
     */
    protected onClick(e: Event, row: number, cell: number): void;
    /**
     * Updates the select-all button state.
     */
    protected updateSelectAll(): void;
    /**
     * Updates the selection flags for all items.
     */
    protected updateFlags(): void;
    /**
     * Whether all descendants of an item are selected.
     * @param item - The item.
     * @returns True when all descendants are selected.
     */
    protected getDescendantsSelected(item: TItem): boolean;
    /**
     * Sets the selection state of all descendants of an item.
     * @param item - The item.
     * @param selected - The selection state.
     * @returns True when any item changed.
     */
    protected setAllSubTreeSelected(item: TItem, selected: boolean): boolean;
    /**
     * Whether all items are selected.
     * @returns True when all items are selected.
     */
    protected allItemsSelected(): boolean;
    /**
     * Whether all descendants of an item are selected.
     * @param item - The item.
     * @returns True when all descendants are selected.
     */
    protected allDescendantsSelected(item: TItem): boolean;
    /**
     * Returns whether the value is delimited.
     * @returns True when delimited.
     */
    protected getDelimited(): boolean;
    /**
     * Whether any descendant of an item is selected.
     * @param item - The item.
     * @returns True when any descendant is selected.
     */
    protected anyDescendantsSelected(item: TItem): boolean;
    /**
     * Creates the grid columns for the tree.
     * @returns The columns.
     */
    protected createColumns(): Column[];
    /**
     * Returns the display text for an item.
     * @param ctx - The formatter context.
     * @returns The item text.
     */
    protected getItemText(ctx: FormatterContext): FormatterResult;
    /**
     * Returns the grid options for the editor.
     * @returns Grid options.
     */
    protected getSlickOptions(): GridOptions;
    /**
     * Sorts items, moving selected items to the top.
     */
    protected sortItems(): void;
    /**
     * Whether selected items should be moved to the top.
     * @returns True when moving selected items up.
     */
    protected moveSelectedUp(): boolean;
    private _readOnly;
    /**
     * Returns whether the editor is read-only.
     * @returns True when read-only.
     */
    get_readOnly(): boolean;
    /**
     * Sets whether the editor is read-only.
     * @param value - True to enable read-only mode.
     */
    set_readOnly(value: boolean): void;
    private get_value;
    /** Returns the selected item ids.
     * @returns Array of selected ids. */
    get value(): string[];
    /** Sets the selected item ids.
     * @param value - Comma-delimited string or array of ids to select. */
    private set_value;
    /** Sets the selected item ids.
     * @param v - Array of ids to select. */
    set value(v: string[]);
}
/**
 * Options for the {@link CheckLookupEditor}.
 */
export interface CheckLookupEditorOptions {
    /** Lookup key for the source lookup. */
    lookupKey?: string;
    /** Whether to move checked items to the top of the list. */
    checkedOnTop?: boolean;
    /** Whether to show the select-all toolbar button. */
    showSelectAll?: boolean;
    /** Whether to hide the quick search box. */
    hideSearch?: boolean;
    /** Whether the edit value is a comma-delimited string. */
    delimited?: boolean;
    /** Id of the parent editor to cascade from. */
    cascadeFrom?: string;
    /** Field name in the lookup used for cascading. */
    cascadeField?: string;
    /** Current cascade value used to filter items. */
    cascadeValue?: any;
    /** Field name in the lookup used for filtering. */
    filterField?: string;
    /** Current filter value used to filter items. */
    filterValue?: any;
}
/**
 * A {@link CheckTreeEditor} that populates its tree from a lookup, with optional cascading, filtering and search.
 * @typeParam TItem - The lookup item type.
 * @typeParam P - Widget props type.
 */
export declare class CheckLookupEditor<TItem extends CheckTreeItem<TItem> = any, P extends CheckLookupEditorOptions = CheckLookupEditorOptions> extends CheckTreeEditor<CheckTreeItem<TItem>, P> {
    #private;
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    private searchText;
    private enableUpdateItems;
    private lookupChangeOff;
    /**
     * Creates a check lookup editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Initializes an editor that defers its initialization (see Widget.isDeferredInit), e.g. as the form of a dialog that
     * defers its own asks for it: the grid, and then, with its lookup loaded asynchronously, what the constructor does
     * for the others, so that it doesn't block.
     */
    protected deferredInit(): void | PromiseLike<void>;
    /**
     * Cleans up lookup change handlers, unbinds the cascade link and delegates to the base destroy.
     */
    destroy(): void;
    protected updateItems(): void;
    protected getLookupKey(): string;
    protected getButtons(): ToolButton[];
    protected createToolbarExtensions(): void;
    protected getSelectAllText(): string;
    protected cascadeItems(items: TItem[]): TItem[];
    protected filterItems(items: TItem[]): TItem[];
    protected getLookupItems(lookup: Lookup<TItem>): TItem[];
    protected getTreeItems(): {
        id: any;
        text: any;
        source: TItem;
    }[];
    protected onViewFilter(item: CheckTreeItem<TItem>): boolean;
    protected matchesSearch(item: CheckTreeItem<TItem>): boolean;
    protected moveSelectedUp(): boolean;
    protected get_cascadeFrom(): string;
    /** Returns the id of the parent editor to cascade from.
     * @returns The cascade source id. */
    get cascadeFrom(): string;
    protected getCascadeFromValue(parent: Widget<any>): any;
    protected cascadeLink: CascadedWidgetLink<Widget<any>>;
    protected setCascadeFrom(value: string): void;
    /** Sets the cascade source.
     * @param value - Id of the parent editor to cascade from. */
    protected set_cascadeFrom(value: string): void;
    /** Sets the cascade source.
     * @param value - Id of the parent editor to cascade from. */
    set cascadeFrom(value: string);
    protected get_cascadeField(): string;
    /** Returns the field name used for cascading.
     * @returns The cascade field. */
    get cascadeField(): string;
    /** Sets the field name used for cascading.
     * @param value - The cascade field name. */
    protected set_cascadeField(value: string): void;
    /** Sets the field name used for cascading.
     * @param value - The cascade field name. */
    set cascadeField(value: string);
    protected get_cascadeValue(): any;
    /** Returns the current cascade filter value.
     * @returns The cascade value. */
    get cascadeValue(): any;
    /** Sets the cascade filter value and refreshes items.
     * @param value - The cascade value to set. */
    protected set_cascadeValue(value: any): void;
    /** Sets the cascade filter value.
     * @param value - The cascade value to set. */
    set cascadeValue(value: any);
    protected get_filterField(): string;
    /** Returns the field name used for filtering.
     * @returns The filter field. */
    get filterField(): string;
    /** Sets the field name used for filtering.
     * @param value - The filter field name. */
    protected set_filterField(value: string): void;
    /** Sets the field name used for filtering.
     * @param value - The filter field name. */
    set filterField(value: string);
    protected get_filterValue(): any;
    /** Returns the current filter value.
     * @returns The filter value. */
    get filterValue(): any;
    /** Sets the filter value and refreshes items.
     * @param value - The filter value to set. */
    protected set_filterValue(value: any): void;
    /** Sets the filter value.
     * @param value - The filter value to set. */
    set filterValue(value: any);
}
/**
 * An editor that renders a select of years around the current year.
 * @typeParam P - Widget props type.
 */
export declare class DateYearEditor<P extends DateYearEditorOptions = DateYearEditorOptions> extends SelectEditor<P> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /**
     * Creates a date year editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Returns the year options for the editor.
     * @returns The list of year strings.
     */
    getItems(): any[];
    /** The years of the value that are not in the list, which the record would lose otherwise. */
    private extraYears;
    private addYearsOf;
    set_value(value: string): void;
    protected set_values(value: string[]): void;
}
/**
 * Options for the {@link DateYearEditor}.
 */
export interface DateYearEditorOptions extends SelectEditorOptions {
    /** Minimum year as an absolute value or relative offset (e.g. "-10" or "+5"). */
    minYear?: string;
    /** Maximum year as an absolute value or relative offset (e.g. "+10" or "-5"). */
    maxYear?: string;
    /** Whether years are listed in descending order. */
    descending?: boolean;
}
/**
 * Options for the {@link DecimalEditor}.
 */
export interface DecimalEditorOptions {
    /** Minimum allowed value as a string. */
    minValue?: string;
    /** Maximum allowed value as a string. */
    maxValue?: string;
    /** Number of decimal places. */
    decimals?: any;
    /** Whether to pad decimals with zeros. */
    padDecimals?: any;
    /** Whether negative values are allowed. */
    allowNegatives?: boolean;
}
/**
 * An editor that renders a decimal input with AutoNumeric formatting.
 * @typeParam P - Widget props type.
 */
export declare class DecimalEditor<P extends DecimalEditorOptions = DecimalEditorOptions> extends EditorWidget<P> implements IDoubleValue {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /** Creates the default text input element.
     * @returns The text input element. */
    static createDefaultElement(): HTMLInputElement;
    /** The text input element that backs the editor. */
    readonly domNode: HTMLInputElement;
    /**
     * Creates a decimal editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Adds a validation rule for the minimum and maximum, which shows a message and keeps the number in the input.
     */
    protected addRangeRule(): void;
    /**
     * Cleans up the AutoNumeric instance.
     */
    destroy(): void;
    /**
     * Initializes the AutoNumeric instance.
     */
    protected initAutoNumeric(): void;
    /**
     * Returns the AutoNumeric options for this editor.
     * @returns AutoNumeric options.
     */
    protected getAutoNumericOptions(): AutoNumericOptions;
    /**
     * Returns the current decimal value.
     * @returns The value, or null when empty.
     */
    get_value(): number;
    /**
     * Returns the current decimal value.
     * @returns The value, or null when empty.
     */
    get value(): number;
    /**
     * Sets the decimal value.
     * @param value - The value to set.
     */
    set_value(value: number): void;
    /** Sets the decimal value.
     * @param v - The decimal value to set. */
    set value(v: number);
    /**
     * Whether the current value is valid.
     * @returns True when valid.
     */
    get_isValid(): boolean;
    /**
     * Returns the default AutoNumeric options for decimal editors.
     * @returns AutoNumeric options.
     */
    static defaultAutoNumericOptions(): AutoNumericOptions;
}
/**
 * Utility functions for working with editor widgets.
 */
export declare namespace EditorUtils {
    /**
     * Returns the display text of an editor's current value.
     * @param editor - The editor widget.
     * @returns The display text.
     */
    function getDisplayText(editor: Widget<any>): string;
    /**
     * Returns the current value of an editor.
     * @param editor - The editor widget.
     * @returns The value.
     */
    function getValue(editor: Widget<any>): any;
    /**
     * Saves an editor's value into a target object.
     * @param editor - The editor widget.
     * @param item - The property item.
     * @param target - The target object.
     */
    function saveValue(editor: Widget<any>, item: PropertyItem, target: any): void;
    /**
     * Sets the value of an editor.
     * @param editor - The editor widget.
     * @param value - The value to set.
     */
    function setValue(editor: Widget<any>, value: any): void;
    /**
     * Loads a value from a source object into an editor.
     * @param editor - The editor widget.
     * @param item - The property item.
     * @param source - The source object.
     */
    function loadValue(editor: Widget<any>, item: PropertyItem, source: any): void;
    /**
     * This functions sets readonly class and disabled (for select, radio, checkbox) or readonly attribute (for other inputs) on given elements
     * or widgets. If a widget is passed and it has set_readOnly method it is called instead of setting readonly class or attributes.
     * Note that if an element, instead of the widget attached to it is passed directly, this searchs for a widget attached to it.
     * If you don't want this behavior, use setElementReadOnly method.
     * @param elements
     * @param value
     */
    function setReadonly(elements: Element | Widget<any> | ArrayLike<Element | Widget>, value: boolean): void;
    /**
     * Legacy alias for setReadonly
     */
    const setReadOnly: typeof setReadonly;
    /**
     * Sets the required state of an editor.
     * @param widget - The editor widget.
     * @param isRequired - Whether the field is required.
     */
    function setRequired(widget: Widget<any>, isRequired: boolean): void;
    /**
     * Sets all editors within a container to read-only.
     * @param container - The container element.
     * @param readOnly - Whether to enable read-only mode.
     */
    function setContainerReadOnly(container: ArrayLike<HTMLElement> | HTMLElement, readOnly: boolean): void;
}
/**
 * An editor that renders a text input for string values.
 * @typeParam P - Widget props type.
 */
export declare class StringEditor<P = {}> extends EditorWidget<P> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /** The text input element that backs the editor. */
    readonly domNode: HTMLInputElement;
    /** Creates the default text input element.
     * @returns The text input element. */
    static createDefaultElement(): HTMLInputElement;
    /**
     * Returns the current string value.
     * @returns The input value.
     */
    get value(): string;
    /**
     * Returns the current string value.
     * @returns The input value.
     */
    protected get_value(): string;
    /** Sets the string value.
     * @param value - The string value to set. */
    set value(value: string);
    /** Sets the string value.
     * @param value - The string value to set. */
    protected set_value(value: string): void;
}
/**
 * An editor that renders an email address input.
 * @typeParam P - Widget props type.
 */
export declare class EmailAddressEditor<P = {}> extends StringEditor<P> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    static createDefaultElement(): HTMLInputElement;
    /**
     * Creates an email address editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
}
/**
 * Options for the {@link EmailEditor}.
 */
export interface EmailEditorOptions {
    /** Fixed domain appended to the user part. */
    domain?: string;
    /** Whether the domain part is read-only. */
    readOnlyDomain?: boolean;
}
/**
 * An editor that renders user and domain parts of an email address separately.
 * @typeParam P - Widget props type.
 */
export declare class EmailEditor<P extends EmailEditorOptions = EmailEditorOptions> extends EditorWidget<P> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    static createDefaultElement(): HTMLInputElement;
    readonly domNode: HTMLInputElement;
    private readonly domain;
    /**
     * Creates an email editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Registers the custom email validation method.
     */
    static registerValidationMethods(): void;
    /**
     * Returns the full email address.
     * @returns The email value.
     */
    get_value(): string;
    /**
     * Returns the full email address.
     * @returns The email value.
     */
    get value(): string;
    /**
     * Sets the email address, splitting it into user and domain parts.
     * @param value - The email value.
     */
    set_value(value: string): void;
    /** Sets the email address. */
    set value(v: string);
    /**
     * Returns whether the editor is read-only.
     * @returns True when read-only.
     */
    get_readOnly(): boolean;
    /**
     * Sets whether the editor is read-only.
     * @param value - True to enable read-only mode.
     */
    set_readOnly(value: boolean): void;
}
/**
 * Options for the {@link EnumEditor}.
 */
export interface EnumEditorOptions extends ComboboxCommonOptions {
    /** Key of the enum to load items from. */
    enumKey?: string;
    /** The enum type to load items from. */
    enumType?: any;
    /**
     * Whether the enum is a set of flags, like a [Flags] enum on the server side. Along with the multiple option, the value is a
     * number, the members selected OR-ed together, or null for none, and the members combining others, like SourceAdapter of the
     * list request capabilities, are offered too, while none (zero) is not. Without multiple, a single member is selected as usual.
     * When it is not set, it is what the enum is registered with, see the enumFlags option of registerEnum.
     */
    flags?: boolean;
}
/**
 * An editor that renders a select of enum values.
 * @typeParam P - Widget props type.
 */
export declare class EnumEditor<P extends EnumEditorOptions = EnumEditorOptions> extends ComboboxEditor<P, ComboboxItem> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /**
     * Creates an enum editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /** The selection of a set of flags after it was last set or normalized, see normalizeFlags. */
    private flagsSelection;
    /** The load of the enum, while a lazy loaded one is loading, see updateItems. */
    private loadingItems;
    /**
     * The value set while the enum is loading, which can't be selected yet as its item is not there, and is selected when the
     * items arrive: `value` for set_value, `values` for set_values. Null when none was set.
     */
    private valueWhileLoading;
    /**
     * Whether the enum is a set of flags, by the flags option, or else by the registration of the enum, when it is already
     * loaded.
     * @returns True for a set of flags.
     */
    protected isFlags(): boolean;
    /**
     * Whether several members of a set of flags are selected, whose value is the number they make together.
     * @returns True for a set of flags with the multiple option.
     */
    protected isMultipleFlags(): boolean;
    /**
     * Maps an enum value to a combobox item.
     * @param value The enum value.
     * @param opt The enum key and type.
     * @returns The combobox item representing the enum value.
     */
    protected mapEnum(value: number | string, opt: {
        enumKey: string;
        enumType: any;
    }): ComboboxItem<any>;
    /**
     * Maps an enum value to an icon class name.
     * @param value The enum value.
     * @param opt The enum key and type.
     * @returns The icon class name representing the enum value, or undefined if none.
     */
    protected mapIcon(value: number | string, opt: {
        enumKey: string;
        enumType: any;
    }): IconClassName | undefined;
    /**
     * Loads the enum values into the editor.
     * @returns Void or a promise that resolves when items are loaded.
     */
    protected updateItems(): void | PromiseLike<void>;
    /**
     * What the user changes until the items arrive, e.g. clearing the value, replaces the value that is kept. Without
     * `keepUnlistedValues` the editor shows no value until then, so there is nothing to change, and an event that the code
     * triggers must not clear the value.
     */
    private followChangesWhileLoading;
    /**
     * Sets the value. While a lazy loaded enum is loading, the value is kept and selected when its items arrive.
     * @param value The value.
     */
    set_value(value: string): void;
    /**
     * Gets the value, which is the one set while a lazy loaded enum is loading, see {@link set_value}.
     * @returns The value.
     */
    get_value(): string;
    protected get_values(): string[];
    /**
     * Gets or sets the value of a set of flags with the multiple option, which is the members selected OR-ed together, or null when
     * none is selected. Setting it selects the members that show it:
     * - for a checklist, see the checkList option, every member whose bits are all in the value, so that the check box of a member
     *   combining others, like SourceAdapter, is checked when they are, as each check box tells whether its bits are set;
     * - otherwise, the fewest members that make it, so that there is a choice for each: the ones combining others first, the larger
     *   first, as long as all their bits are in the value and some are not covered yet, and then the single bits left.
     * The selection that the user makes is shown the same way, see normalizeFlags, so that it is shown as it is after the value is
     * saved and loaded.
     */
    get flagsValue(): number | null;
    set flagsValue(value: number | string | null);
    /**
     * Returns the members that show a value of a set of flags, see {@link flagsValue}, in the order of the members.
     * @param flags - The value.
     */
    protected flagsSelectionOf(flags: number): string[];
    protected set_values(value: string[]): void;
    /**
     * Shows the selection of a set of flags with the multiple option as it is after its value is saved and loaded, see
     * {@link flagsValue}, after the user changes it: the value is the one before, with the bits of the members that were
     * selected, and without the ones of the members that were unselected, so that unselecting a member combining others, e.g.
     * one whose check box is checked as its bits are set, removes its bits, instead of leaving them to the others.
     */
    protected normalizeFlags(): void;
    /**
     * Sets the edit value from a source object, which is a number for several members of a set of flags.
     * @param source - The source object.
     * @param property - The property item.
     */
    setEditValue(source: any, property: PropertyItem): void;
    /**
     * Gets the edit value into a target object, which is a number for several members of a set of flags.
     * @param property - The property item.
     * @param target - The target object.
     */
    getEditValue(property: PropertyItem, target: any): void;
    /**
     * Whether the editor allows clearing the selection.
     * @returns True when clear is allowed.
     */
    protected allowClear(): boolean;
}
export interface TiptapModule {
    Editor: any;
    [key: string]: any;
}
export interface TiptapToolbarHiddenOption {
    alignment?: boolean;
    alignmentJustify?: boolean;
    blockquote?: boolean;
    boldItalicUnderline?: boolean;
    inlineCode?: boolean;
    headings?: boolean;
    image?: boolean;
    link?: boolean;
    listOptions?: boolean;
    strike?: boolean;
    superSubScript?: boolean;
    undoRedo?: boolean;
}
/** The HTML editor provider to use. */
export type HtmlContentEditorProvider = "ckeditor" | "tiptap";
/**
 * Options for the {@link HtmlContentEditor}.
 */
export interface HtmlContentEditorOptions {
    /** Number of columns. */
    cols?: number;
    /** Number of rows. */
    rows?: number;
    /** The editor provider to use. */
    editorProvider?: HtmlContentEditorProvider;
}
/**
 * Configuration for the CKEditor instance.
 */
export interface CKEditorConfig {
}
/**
 * An editor that renders rich HTML content using CKEditor or Tiptap.
 * @typeParam P - Widget props type.
 */
export declare class HtmlContentEditor<P extends HtmlContentEditorOptions = HtmlContentEditorOptions> extends EditorWidget<P> implements IStringValue, IReadOnly {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    private _ckInstanceReady;
    readonly domNode: HTMLTextAreaElement;
    /** The Tiptap module loader. */
    static tiptapModule: TiptapModule | (() => (TiptapModule | Promise<TiptapModule>));
    private tiptapEditor;
    private tiptapElement;
    /** Whether the style attributes are hidden from the parser of tiptap, see createTiptapStyleReader. */
    private tiptapHidesStyles;
    /**
     * The value last loaded into the rich text editor, and what the editor returned for it, which is often not the same
     * HTML, e.g. CKEditor adds a line break to its end. The content is not set until the editor has loaded the value.
     */
    private loadedHtml;
    private tiptapSyncTimeout;
    /** How long the last {@link syncTiptap} took, in milliseconds. */
    private tiptapSyncTime;
    /** The HTML of the last document of tiptap that it was asked for. */
    private tiptapHtml;
    /** The last HTML that was sanitized for the value. */
    private sanitizedHtml;
    static createDefaultElement(): HTMLTextAreaElement;
    /** Default editor provider. */
    static defaultEditorProvider: HtmlContentEditorProvider;
    /** Default options for the editor. */
    static readonly defaultOptions: Partial<HtmlContentEditorOptions>;
    /**
     * Creates an HTML content editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Handles the CKEditor instance-ready event.
     * @param x - The CKEditor event.
     */
    protected handleCKInstanceReady(x: any): void;
    /**
     * Loads a value into CKEditor, and keeps what the editor returns for it, see `loadedHtml`. CKEditor loads the data
     * asynchronously, and shows the first one when it is set again at once, so a value that is set while another one
     * is loading waits for it.
     */
    private setCKEditorData;
    /**
     * Handles the CKEditor change event.
     * @param e - The CKEditor event.
     */
    protected handleCKEditorChange(e: any): void;
    /**
     * Handles the CKEditor key event.
     * @param e - The CKEditor event.
     */
    protected handleCKKey(e: any): void;
    /**
     * Returns the CKEditor language code.
     * @returns The language code.
     */
    protected getCKEditorLanguage(): string;
    private triggerKeyupEvent;
    /** [DEPRECATED] Override and use getCKEditorConfig() */
    protected getConfig(): CKEditorConfig;
    /**
     * Returns the CKEditor configuration.
     * @returns The CKEditor config.
     */
    protected getCKEditorConfig(): CKEditorConfig;
    /**
     * Returns the CKEditor instance for this editor.
     * @returns The CKEditor instance.
     */
    protected getCKEditorInstance(): any;
    private sanitize;
    /** The HTML as it is given to the parser of tiptap. */
    private toTiptapContent;
    /**
     * Configures a Tiptap extension.
     * @param extension - The extension to configure.
     * @returns The configured extension.
     */
    protected configureTiptapExtension(extension: any): any;
    /**
     * Returns the Tiptap extensions for this editor.
     * @param tiptap - The Tiptap module.
     * @returns The extensions.
     */
    protected getTiptapExtensions(tiptap: TiptapModule): any[];
    /**
     * Creates the Tiptap toolbar.
     * @param editor - The Tiptap editor.
     * @param hidden - Hidden toolbar options.
     * @returns The toolbar element.
     */
    protected createTiptapToolbar(editor: any, hidden: TiptapToolbarHiddenOption): HTMLElement;
    /**
     * Returns the hidden Tiptap toolbar options.
     * @param editor - The Tiptap editor.
     * @returns The hidden options.
     */
    protected getTiptapToolbarHidden(editor: any): TiptapToolbarHiddenOption;
    /**
     * Cleans up the editor instance.
     */
    destroy(): void;
    /** Writes the text of tiptap into the textarea, and raises the change event. */
    private syncTiptap;
    /** Does now what waits for a pause while typing. */
    private flushTiptap;
    /** Returns the HTML that is in the rich text editor now, or in the textarea until the editor is ready. */
    private getCurrentHtml;
    /**
     * Returns the current HTML value. It is the value that was set, and not the one the rich text editor makes of it,
     * until the content is edited, so that a form that is only opened has no changes.
     * @returns The HTML value.
     */
    get_value(): string;
    /**
     * Returns the current HTML value.
     * @returns The HTML value.
     */
    get value(): string;
    /**
     * Sets the HTML value.
     * @param value - The HTML value to set.
     */
    set_value(value: string): void;
    /** Sets the HTML value. */
    set value(v: string);
    /**
     * Returns whether the editor is read-only.
     * @returns True when read-only.
     */
    get_readOnly(): boolean;
    /**
     * Sets whether the editor is read-only.
     * @param value - True to enable read-only mode.
     */
    set_readOnly(value: boolean): void;
    /** CKEditor version to load. */
    static CKEditorVer: string;
    /** Base path for CKEditor assets. */
    static CKEditorBasePath: string;
    /**
     * Returns the base path for CKEditor assets.
     * @returns The base path.
     */
    static getCKEditorBasePath(): string;
    /**
     * Includes the CKEditor script and invokes the callback when loaded.
     * @param then - Callback invoked when CKEditor is available.
     */
    static includeCKEditor(then: () => void): void;
    /**
     * Returns the active editor provider.
     * @returns The editor provider.
     */
    get editorProvider(): HtmlContentEditorProvider;
}
/** Html content editor variant for notes with limited toolbar options, e.g. undo redo and bold / italic / underline for now */
export declare class HtmlNoteContentEditor<P extends HtmlContentEditorOptions = HtmlContentEditorOptions> extends HtmlContentEditor<P> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    constructor(props: EditorProps<P>);
    protected getCKEditorConfig(): CKEditorConfig;
    protected configureTiptapExtension(extension: any): any;
    protected getTiptapExtensions(tiptap: TiptapModule): any[];
}
/**
 * This is originally was intended to be a subset more compatible with reports,
 * which was necessary as most report rendering engines had limited HTML/CSS support.
 * We will revisit this if needed in future.
 */
export declare class HtmlReportContentEditor<P extends HtmlContentEditorOptions = HtmlContentEditorOptions> extends HtmlContentEditor<P> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    constructor(props: EditorProps<P>);
    protected getCKEditorConfig(): CKEditorConfig;
    protected getTiptapToolbarHidden(editor: any): TiptapToolbarHiddenOption;
    protected configureTiptapExtension(extension: any): any;
}
/**
 * Options for the {@link Int64Editor}.
 */
export interface Int64EditorOptions {
    /** Minimum allowed value. */
    minValue?: number | bigint | string;
    /** Maximum allowed value. */
    maxValue?: number | bigint | string;
    /** Whether negative values are allowed. */
    allowNegatives?: boolean;
}
/**
 * An editor that renders a Int64/long input.
 * @typeParam P - Widget props type.
 */
export declare class Int64Editor<P extends Int64EditorOptions = Int64EditorOptions> extends EditorWidget<P> implements IGetEditValue {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /** Creates the default text input element.
     * @returns The text input element. */
    static createDefaultElement(): HTMLInputElement;
    readonly domNode: HTMLInputElement;
    /**
     * Creates a Int64/long editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    static convertToInt64(value: boolean | string | number | bigint | null | undefined, argumentName?: string): bigint | null;
    getEditValue(property: PropertyItem, target: any): void;
    /**
    * Returns the current Int64/long value.
    * @returns The value, or null when empty.
    */
    get_value(): bigint | null;
    /**
     * Returns the current Int64/long value.
     * @returns The value, or null when empty.
     */
    get value(): bigint | null;
    /**
     * Sets the Int64/long value.
     * @param value - The value to set.
     */
    set_value(value: bigint | string | number | null): void;
    /** Sets the Int64/long value.
     * @param v - The Int64/long value to set. */
    set value(v: bigint | string | number | null);
    /**
     * Whether the current value is valid.
     * @returns True when valid.
     */
    get_isValid(): boolean;
}
/**
 * Options for the {@link IntegerEditor}.
 */
export interface IntegerEditorOptions {
    /** Minimum allowed value. */
    minValue?: number;
    /** Maximum allowed value. */
    maxValue?: number;
    /** Whether negative values are allowed. */
    allowNegatives?: boolean;
}
/**
 * An editor that renders an integer input with AutoNumeric formatting.
 * @typeParam P - Widget props type.
 */
export declare class IntegerEditor<P extends IntegerEditorOptions = IntegerEditorOptions> extends EditorWidget<P> implements IDoubleValue {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /** Creates the default text input element.
     * @returns The text input element. */
    static createDefaultElement(): HTMLInputElement;
    /** The text input element that backs the editor. */
    readonly domNode: HTMLInputElement;
    /**
     * Creates an integer editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Adds a validation rule for the minimum and maximum, which shows a message and keeps the number in the input.
     */
    protected addRangeRule(): void;
    /**
     * Cleans up the AutoNumeric instance.
     */
    destroy(): void;
    /**
     * Initializes the AutoNumeric instance.
     */
    protected initAutoNumeric(): void;
    /**
     * Returns the AutoNumeric options for this editor.
     * @returns AutoNumeric options.
     */
    protected getAutoNumericOptions(): AutoNumericOptions;
    /**
     * Returns the current integer value.
     * @returns The value, or null when empty.
     */
    get_value(): number;
    /**
     * Returns the current integer value.
     * @returns The value, or null when empty.
     */
    get value(): number;
    /**
     * Sets the integer value.
     * @param value - The value to set.
     */
    set_value(value: number): void;
    /** Sets the integer value.
     * @param v - The integer value to set. */
    set value(v: number);
    /**
     * Whether the current value is valid.
     * @returns True when valid.
     */
    get_isValid(): boolean;
}
/**
 * Options for the {@link LookupEditor}.
 */
export interface LookupEditorOptions extends ComboboxEditorOptions {
    /** Key of the lookup to load items from. */
    lookupKey?: string;
    /** Whether items are loaded asynchronously. */
    async?: boolean;
}
/**
 * Base editor that renders a combobox over lookup items.
 * @typeParam P - Widget props type.
 * @typeParam TItem - The item type.
 */
export declare abstract class LookupEditorBase<P extends LookupEditorOptions, TItem> extends ComboboxEditor<P, TItem> {
    #private;
    /**
     * It supports both: it loads its lookup in its constructor, or, deferring its initialization, asynchronously, see
     * {@link deferredInit}. Its subclasses don't inherit it, see Attributes.deferInit.
     */
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    private lookupChangeOff;
    /** Whether the items are loaded, see {@link pendingValue}. */
    private itemsLoaded;
    /**
     * A value or values set while an editor that defers its initialization still loads its items, e.g. right after it
     * is created, which it applies once they are loaded, as the select would not find them before.
     */
    private pendingValue;
    /**
     * Creates a lookup editor base.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Initializes an editor that defers its initialization (see Widget.isDeferredInit), e.g. as the form of a dialog that
     * defers its own asks for it: it loads its lookup asynchronously, and then its items as {@link updateItems} does,
     * which finds the lookup loaded, so it doesn't block.
     */
    protected deferredInit(): void | PromiseLike<void>;
    /** Whether a value set now is kept until the items are loaded, see {@link pendingValue}. */
    private get keepsPendingValue();
    get_value(): string;
    set_value(value: string): void;
    protected get_values(): string[];
    protected set_values(value: string[]): void;
    /**
     * Whether the editor has an asynchronous item source.
     * @returns True when async.
     */
    hasAsyncSource(): boolean;
    /**
     * Cleans up the lookup change subscription.
     */
    destroy(): void;
    /**
     * Returns the lookup key for this editor.
     * @returns The lookup key.
     */
    protected getLookupKey(): string;
    protected lookup: Lookup<TItem>;
    /**
     * Asynchronously loads the lookup.
     * @returns A promise resolving to the lookup.
     */
    protected getLookupAsync(): PromiseLike<Lookup<TItem>>;
    /**
     * Returns the lookup synchronously.
     * @returns The lookup.
     */
    protected getLookup(): Lookup<TItem>;
    /**
     * Returns the items for the given lookup, filtered by cascade/filter values.
     * @param lookup - The lookup.
     * @returns The items.
     */
    protected getItems(lookup: Lookup<TItem>): TItem[];
    /**
     * Returns the id field name.
     * @returns The id field.
     */
    protected getIdField(): any;
    /**
     * Returns the display text of an item.
     * @param item - The item.
     * @param lookup - The lookup.
     * @returns The item text.
     */
    protected getItemText(item: TItem, lookup: Lookup<TItem>): string;
    /**
     * Returns the field of an item that holds its local text key, which the lookup script can tell when the editor does
     * not, e.g. one of a table that keeps its texts as keys.
     * @returns The text key field.
     */
    protected getTextKeyField(): string;
    /**
     * Returns the field of an item that holds its CSS class, which the lookup script can tell when the editor does not.
     * @returns The CSS class field.
     */
    protected getCssClassField(): string;
    protected getItemIcon(item: TItem, lookup: Lookup<TItem>): IconClassName;
    /**
     * Maps an item to a combobox item.
     * @param item - The item.
     * @returns The combobox item.
     */
    protected mapItem(item: TItem): ComboboxItem<TItem>;
    /**
     * Whether an item is disabled.
     * @param item - The item.
     * @param lookup - The lookup.
     * @returns True when disabled.
     */
    protected getItemDisabled(item: TItem, lookup: Lookup<TItem>): boolean;
    /**
     * Loads the lookup items into the editor.
     */
    updateItems(): void;
    /**
     * Performs an asynchronous search over the lookup items.
     * @param query - The search query.
     * @returns A promise resolving to the search result.
     */
    protected asyncSearch(query: ComboboxSearchQuery): Promise<ComboboxSearchResult<TItem>>;
    /**
     * Returns the dialog type key for in-place add.
     * @returns The dialog type key.
     */
    protected getDialogTypeKey(): string;
    /**
     * Sets the search term on a new entity.
     * @param entity - The new entity.
     * @param term - The search term.
     */
    protected setCreateTermOnNewEntity(entity: TItem, term: string): void;
    /**
     * Reloads the lookup when the edit dialog data changes.
     */
    protected editDialogDataChange(): void;
}
/**
 * An editor that renders a combobox over lookup items.
 * @typeParam P - Widget props type.
 */
export declare class LookupEditor<P extends LookupEditorOptions = LookupEditorOptions> extends LookupEditorBase<P, {}> {
    /**
     * It supports both, as {@link LookupEditorBase}: it defers its initialization when its creator asks for
     * it, e.g. the form of a dialog that defers its own, loading its lookup asynchronously. Its subclasses don't
     * inherit it, see Attributes.deferInit.
     */
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /**
     * Creates a lookup editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
}
/**
 * An editor that applies a mask to the input using the jQuery masked input plugin.
 * @typeParam P - Widget props type.
 */
export declare class MaskedEditor<P extends MaskedEditorOptions = MaskedEditorOptions> extends EditorWidget<P> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /** Creates the default text input element.
     * @returns The text input element. */
    static createDefaultElement(): HTMLInputElement;
    /** The text input element that backs the editor. */
    readonly domNode: HTMLInputElement;
    /**
     * Creates a masked editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Returns the current masked value.
     * @returns The input value.
     */
    get value(): string;
    /**
     * Returns the current masked value.
     * @returns The input value.
     */
    protected get_value(): string;
    /** Sets the masked value.
     * @param value - The masked string to set. */
    set value(value: string);
    /** Sets the masked value.
     * @param value - The masked string to set. */
    protected set_value(value: string): void;
}
/**
 * Options for the {@link MaskedEditor}.
 */
export interface MaskedEditorOptions {
    /** The mask pattern to apply. */
    mask?: string;
    /** Placeholder character for empty mask positions. */
    placeholder?: string;
}
/**
 * An editor that renders a password input.
 * @typeParam TOptions - Widget options type.
 */
export declare class PasswordEditor<TOptions = {}> extends StringEditor<TOptions> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    static createDefaultElement(): HTMLInputElement;
}
/**
 * Options for the {@link RadioButtonEditor}.
 */
export interface RadioButtonEditorOptions {
    /** Key of the enum to load radio options from. */
    enumKey?: string;
    /** The enum type to load radio options from. */
    enumType?: any;
    /** Key of the lookup to load radio options from. */
    lookupKey?: string;
    /**
     * Shows the options as a segmented control, a row of joined buttons one of which is on, instead of radio buttons
     * with their texts. It is for a few options with short texts, as they are side by side. The value is the same.
     */
    segmented?: boolean;
}
/**
 * An editor that renders a set of radio buttons for enum or lookup values.
 * @typeParam P - Widget props type.
 */
export declare class RadioButtonEditor<P extends RadioButtonEditorOptions = RadioButtonEditorOptions> extends EditorWidget<P> implements IReadOnly, IValidateRequired {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    private _pendingValue;
    private _required;
    /**
     * Creates a radio button editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Returns the enum values for the given enum type.
     * @param enumType - The enum type.
     * @returns The enum values.
     */
    protected getEnumValues(enumType: any): any[];
    /**
     * Adds a radio button for the given value and text.
     * @param value - The radio value.
     * @param text - The display text.
     */
    protected addRadio(value: string, text: string): void;
    /** Applies the value that was set before the radios were ready. */
    private applyPendingValue;
    /**
     * Returns the currently selected radio value.
     * @returns The selected value.
     */
    get_value(): string;
    /**
     * Returns the currently selected radio value.
     * @returns The selected value.
     */
    get value(): string;
    /**
     * Sets the selected radio value.
     * @param value - The value to select.
     */
    set_value(value: string): void;
    /** Sets the selected radio value. */
    set value(v: string);
    /**
     * Returns whether the editor is read-only.
     * @returns True when read-only.
     */
    get_readOnly(): boolean;
    /**
     * Sets whether the editor is read-only.
     * @param value - True to enable read-only mode.
     */
    set_readOnly(value: boolean): void;
    /**
     * Gets whether one of the radios must be selected.
     * @returns True if it is required.
     */
    get_required(): boolean;
    /**
     * Sets whether one of the radios must be selected.
     * @param value - True if it is required.
     */
    set_required(value: boolean): void;
}
/**
 * Options for the {@link Recaptcha} editor.
 */
export interface RecaptchaOptions {
    /** The reCAPTCHA site key. */
    siteKey?: string;
    /** The language code for the reCAPTCHA widget. */
    language?: string;
}
/**
 * An editor that renders a Google reCAPTCHA widget and validates its response.
 * @typeParam P - Widget props type.
 */
export declare class Recaptcha<P extends RecaptchaOptions = RecaptchaOptions> extends EditorWidget<P> implements IStringValue {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /**
     * Creates a reCAPTCHA editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Returns the reCAPTCHA response token.
     * @returns The response value.
     */
    get_value(): string;
    /**
     * Sets the reCAPTCHA value; ignored as it is managed by the widget.
     * @param value - The value to set.
     */
    set_value(value: string): void;
}
/**
 * Options for the {@link ServiceLookupEditor}.
 */
export interface ServiceLookupEditorOptions extends ComboboxEditorOptions {
    /** Service endpoint to load items from. */
    service?: string;
    /** Id field name. */
    idField?: string;
    /** Text field name. */
    textField?: string;
    /** Page size for paged searches. */
    pageSize?: number;
    /** Minimum results required to show the search box. */
    minimumResultsForSearch?: any;
    /** Sort order for results. */
    sort?: string[];
    /** Column selection mode. */
    columnSelection?: ColumnSelection;
    /** Columns to include. */
    includeColumns?: string[];
    /** Columns to exclude. */
    excludeColumns?: string[];
    /** Whether to include deleted rows. */
    includeDeleted?: boolean;
    /** Supported ListRequest capabilities. When omitted, all standard properties are sent. */
    capabilities?: ListRequestCapabilities;
    /**
     * Additional fields searched by the client-side ContainsText fallback.
     * The editor's itemText output is always searched unless ContainsField is set.
     * This fallback cannot reproduce server-side QuickSearch behavior exactly.
     */
    quickSearchFields?: string[];
    /** Field used for contains-text search. */
    containsField?: string;
    /** Equality filter applied to the request. */
    equalityFilter?: any;
    /** Criteria applied to the request. */
    criteria?: any[];
}
/**
 * Base editor that renders a combobox over service list results.
 * @typeParam P - Widget props type.
 * @typeParam TItem - The item type.
 */
export declare abstract class ServiceLookupEditorBase<P extends ServiceLookupEditorOptions, TItem> extends ComboboxEditor<P, TItem> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /**
     * Returns the dialog type key for in-place add.
     * @returns The dialog type key.
     */
    protected getDialogTypeKey(): string;
    /**
     * Returns the service endpoint path.
     * @returns The service path.
     */
    protected getService(): string;
    /**
     * Returns the resolved service URL.
     * @returns The service URL.
     */
    protected getServiceUrl(): string;
    /**
     * Returns the columns to include in the request.
     * @returns The include columns.
     */
    protected getIncludeColumns(): string[];
    /**
     * Returns the sort order for results.
     * @returns The sort descriptors.
     */
    protected getSort(): any[];
    /**
     * Returns the cascade criteria for the request.
     * @returns The cascade criteria.
     */
    protected getCascadeCriteria(): any[];
    /**
     * Returns the filter criteria for the request.
     * @returns The filter criteria.
     */
    protected getFilterCriteria(): any[];
    /**
     * Returns the criteria for the given id list.
     * @param idList - The id list.
     * @returns The criteria.
     */
    protected getIdListCriteria(idList: any[]): any[];
    /**
     * Returns the combined criteria for the request.
     * @param query - The search query.
     * @returns The criteria.
     */
    protected getCriteria(query: ComboboxSearchQuery): any[];
    /**
     * Returns the list request for the given query.
     * @param query - The search query.
     * @returns The list request.
     */
    protected getListRequest(query: ComboboxSearchQuery): ListRequest;
    /**
     * Returns the service call options for the given query.
     * @param query - The search query.
     * @returns Service options.
     */
    protected getServiceCallOptions(query: ComboboxSearchQuery): ServiceOptions<ListResponse<TItem>>;
    /**
     * Whether the editor has an asynchronous item source.
     * @returns True.
     */
    protected hasAsyncSource(): boolean;
    /**
     * Whether a search can be performed.
     * @param byId - Whether the search is by id.
     * @returns True when searchable.
     */
    protected canSearch(byId: boolean): boolean;
    /**
     * Performs an asynchronous search over the service results.
     * @param query - The search query.
     * @returns A promise resolving to the search result.
     */
    protected asyncSearch(query: ComboboxSearchQuery): Promise<ComboboxSearchResult<TItem>>;
}
/**
 * An editor that renders a combobox over service list results.
 * @typeParam P - Widget props type.
 * @typeParam TItem - The item type.
 */
export declare class ServiceLookupEditor<P extends ServiceLookupEditorOptions = ServiceLookupEditorOptions, TItem = any> extends ServiceLookupEditorBase<ServiceLookupEditorOptions, TItem> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /**
     * Creates a service lookup editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
}
/**
 * Options for the {@link TextAreaEditor}.
 */
export interface TextAreaEditorOptions {
    /** Number of columns; 0 disables the attribute. */
    cols?: number;
    /** Number of rows; 0 disables the attribute. */
    rows?: number;
}
/**
 * An editor that renders a textarea for multi-line string values.
 * @typeParam P - Widget props type.
 */
export declare class TextAreaEditor<P extends TextAreaEditorOptions = TextAreaEditorOptions> extends EditorWidget<P> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /** Creates the default textarea element.
     * @returns The textarea element. */
    static createDefaultElement(): HTMLTextAreaElement;
    /**
     * Creates a textarea editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Returns the current textarea value.
     * @returns The value.
     */
    get value(): string;
    /**
     * Returns the current textarea value.
     * @returns The value.
     */
    protected get_value(): string;
    /** Sets the textarea value.
     * @param value - The textarea value to set. */
    set value(value: string);
    /** Sets the textarea value.
     * @param value - The textarea value to set. */
    protected set_value(value: string): void;
}
/**
 * Options for the {@link TimeEditorBase}.
 */
export interface TimeEditorBaseOptions {
    /** Whether to omit the empty option. */
    noEmptyOption?: boolean;
    /** Starting hour for the hour select. */
    startHour?: any;
    /** Ending hour for the hour select. */
    endHour?: any;
    /** Interval in minutes between minute options. */
    intervalMinutes?: any;
}
/**
 * Base editor for time values, providing hour and minute selects.
 * @typeParam P - Widget props type.
 */
export declare class TimeEditorBase<P extends TimeEditorBaseOptions> extends EditorWidget<P> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /** Creates the default select element for the time editor.
     * @returns The hour select element. */
    static createDefaultElement(): HTMLElement;
    /** The hour select element that backs the editor. */
    readonly domNode: HTMLSelectElement;
    protected minutes: Fluent;
    /** The value that is set, and what is selected for it, while they can't tell all of it, e.g. its seconds. */
    private shown;
    /**
     * Creates a time editor base.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Returns the selected hour.
     * @returns The hour value.
     */
    get hour(): number;
    /**
     * Returns the selected minute.
     * @returns The minute value.
     */
    get minute(): number;
    /**
     * Returns whether the editor is read-only.
     * @returns True when read-only.
     */
    get_readOnly(): boolean;
    /**
     * Sets whether the editor is read-only.
     * @param value - True to enable read-only mode.
     */
    set_readOnly(value: boolean): void;
    /** Returns the combined time value in HH:mm format.
     * @returns The time string, or null when empty. */
    get hourAndMin(): string;
    /** Sets the combined time value in HH:mm format.
     * @param value - The time string to set. */
    set hourAndMin(value: string);
    /** Selects the empty option, or the first hour if there is none. */
    protected clearTime(): void;
    /**
     * Selects an hour and minute, and adds the ones that are not in the lists, e.g. 16:33 for an interval of 5 minutes, as the
     * record would lose its value otherwise.
     */
    protected showTime(hour: number, minute: number): void;
    /** Remembers a value the hour and minute can't tell, which {@link getShownValue} returns until another time is selected. */
    protected setShownValue(value: any): void;
    /** Returns the value of {@link setShownValue}, or undefined if there is none or another time is selected. */
    protected getShownValue(): any;
    private removeExtraOptions;
    private selectOrAdd;
}
/**
 * Options for the {@link TimeEditor}.
 */
export interface TimeEditorOptions extends TimeEditorBaseOptions {
    /** Default is 1. Set to 60 to store seconds, 60000 to store ms in an integer field */
    multiplier?: number;
}
/**
 * Options for the {@link TimeEditor}.
 */
export interface TimeEditorOptions extends TimeEditorBaseOptions {
    /** Default is 1. Set to 60 to store seconds, 60000 to store ms in an integer field */
    multiplier?: number;
}
/** Note that this editor's value is number of minutes, e.g. for
 * 16:30, value will be 990. If you want to use a TimeSpan field
 * use TimeSpanEditor instead.
 */
/**
 * An editor for time values stored as a number of minutes.
 * @typeParam P - Widget props type.
 */
export declare class TimeEditor<P extends TimeEditorOptions = TimeEditorOptions> extends TimeEditorBase<P> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /**
     * Creates a time editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Returns the current time value in minutes.
     * @returns The value, or null when empty.
     */
    get value(): number;
    /**
     * Returns the current time value in minutes.
     * @returns The value, or null when empty.
     */
    protected get_value(): number;
    /**
     * Sets the time value in minutes.
     * @param value - The value to set.
     */
    set value(value: number);
    /** Sets the time value in minutes. */
    protected set_value(value: number): void;
}
/**
 * Options for the {@link TimeSpanEditor}.
 */
export interface TimeSpanEditorOptions extends TimeEditorBaseOptions {
}
/**
 * This editor is for TimeSpan fields. It uses a string value in the format "HH:mm".
 */
export declare class TimeSpanEditor<P extends TimeSpanEditorOptions = TimeSpanEditorOptions> extends TimeEditorBase<P> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /**
     * Creates a time span editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Returns the current time span value.
     * @returns The value in "HH:mm" format.
     */
    protected get_value(): string;
    /** Sets the time span value.
     * @param value - The time span value to set. */
    protected set_value(value: string): void;
    /**
     * Returns the current time span value.
     * @returns The value in "HH:mm" format.
     */
    get value(): string;
    /** Sets the time span value.
     * @param value - The time span string to set. */
    set value(value: string);
}
/**
 * Helper functions for file uploads, image constraints, and file display.
 */
export declare namespace UploadHelper {
    /**
     * Adds an upload input to a container and returns a Fluent wrapper around it.
     * @param options - The upload input options.
     * @returns A Fluent wrapper around the created input element.
     */
    function addUploadInput(options: UploadInputOptions): Fluent;
    /**
     * Creates an upload input element and its associated Uploader.
     * @param options - The upload input options.
     * @returns An object containing the created input element and uploader.
     */
    function createUploadInput(options: UploadInputOptions): {
        input: HTMLInputElement;
        uploader: Uploader;
    };
    /**
     * Checks an uploaded file against the given image constraints, notifying the
     * user of any violation.
     * @param file - The uploaded file response.
     * @param opt - The constraints to check against.
     * @returns True if the file satisfies all constraints, otherwise false.
     */
    function checkImageConstraints(file: UploadResponse, opt: FileUploadConstraints): boolean;
    /**
     * Returns a display string combining a file name and its size.
     * @param name - The file name.
     * @param bytes - The file size in bytes.
     * @returns The combined display string.
     */
    function fileNameSizeDisplay(name: string, bytes: number): string;
    /**
     * Formats a byte count into a human-readable size string (KB or MB).
     * @param bytes - The file size in bytes.
     * @returns The formatted size string.
     */
    function fileSizeDisplay(bytes: number): string;
    /**
     * Returns whether the given filename has a common image extension.
     * @param filename - The filename to check.
     * @returns True if the filename ends with a known image extension.
     */
    function hasImageExtension(filename: string): boolean;
    /**
     * Returns the thumbnail file name for the given filename.
     * @param filename - The original filename.
     * @returns The thumbnail filename.
     */
    function thumbFileName(filename: string): string;
    /**
     * Returns the resolved URL for a database-stored file. The parts of its path are encoded, as a file name can have
     * characters like # or %, so the filename should not be encoded before.
     * @param filename - The filename, as it is stored.
     * @returns The resolved file URL.
     */
    function dbFileUrl(filename: string): string;
    /**
     * Creates a lightbox for a single upload thumbnail anchor element.
     * It uses one of glightbox, simplelightbox or colorbox if available.
     * Override this function to use a different lightbox library.
     */
    function lightbox(link: HTMLElement | ArrayLike<HTMLElement>): void;
    /** @deprecated use lightbox
     * Creates a lightbox for a single upload thumbnail anchor element.
     * @param link - The anchor element (or array-like of elements) to open in a lightbox.
     */
    const colorBox: typeof lightbox;
    /**
     * Populates a container with file item elements for the given uploaded files.
     * @param c - The container element (or array-like of elements) to populate.
     * @param items - The uploaded files to display.
     * @param displayOriginalName - Whether to display the original file names.
     * @param urlPrefix - Optional URL prefix prepended to file names.
     */
    function populateFileSymbols(c: HTMLElement | ArrayLike<HTMLElement>, items: UploadedFile[], displayOriginalName?: boolean, urlPrefix?: string): void;
}
/**
 * Represents an uploaded file.
 */
export interface UploadedFile {
    /**
     * The stored file name.
     */
    Filename?: string;
    /**
     * The original file name.
     */
    OriginalName?: string;
}
/**
 * Options for creating an upload input.
 */
export interface UploadInputOptions {
    /**
     * The container element to add the input to.
     */
    container?: HTMLElement | ArrayLike<HTMLElement>;
    /**
     * The drop zone element.
     */
    zone?: HTMLElement | ArrayLike<HTMLElement>;
    /**
     * The progress element.
     */
    progress?: HTMLElement | ArrayLike<HTMLElement>;
    /**
     * The name of the input element.
     */
    inputName?: string;
    /**
     * Whether multiple files may be selected.
     */
    allowMultiple?: boolean;
    /**
     * An optional upload intent appended to the upload URL.
     */
    uploadIntent?: string;
    /**
     * The upload URL. Defaults to the temporary upload endpoint.
     */
    uploadUrl?: string;
    /**
     * Callback invoked when a file upload completes.
     */
    fileDone?: (p1: UploadResponse, p2: string, p3: any) => void;
}
/**
 * The response returned by a file upload service.
 */
export interface UploadResponse extends ServiceResponse {
    /**
     * The temporary file name.
     */
    TemporaryFile: string;
    /**
     * The file size in bytes.
     */
    Size: number;
    /**
     * Whether the file is an image.
     */
    IsImage: boolean;
    /**
     * The image width.
     */
    Width: number;
    /**
     * The image height.
     */
    Height: number;
}
/**
 * Constraints for validating uploaded files.
 */
export interface FileUploadConstraints {
    /**
     * The minimum image width.
     */
    minWidth?: number;
    /**
     * The maximum image width.
     */
    maxWidth?: number;
    /**
     * The minimum image height.
     */
    minHeight?: number;
    /**
     * The maximum image height.
     */
    maxHeight?: number;
    /**
     * The minimum file size in bytes.
     */
    minSize?: number;
    /**
     * The maximum file size in bytes.
     */
    maxSize?: number;
    /**
     * Whether non-image files are allowed.
     */
    allowNonImage?: boolean;
    /**
     * The name of the property holding the original file name.
     */
    originalNameProperty?: string;
}
/**
 * Options for the {@link FileUploadEditor}.
 */
export interface FileUploadEditorOptions extends FileUploadConstraints {
    /**
     * Whether the editor shows its toolbar with the select file (and delete) buttons, as it did before, instead of a
     * drop box while it has no file and buttons by its files. By default it shows it only when its toolbar has buttons
     * of its own besides the built-in ones, e.g. ones that a subclass adds in getToolButtons. The default can be changed
     * for all the editors with `FileUploadEditor.defaults.toolbar` and `MultipleFileUploadEditor.defaults.toolbar`.
     */
    toolbar?: boolean;
    /**
     * The text of the drop box while the editor has no file, in place of "Drop a file here or click to choose" (or
     * "Drop files here..." for a multiple editor), as a text or a local text key.
     */
    dropHint?: string;
    /** A line under the text of the drop box, e.g. the kind or the size of the files, as a text or a local text key. */
    dropHintDetail?: string;
    /** Whether to display the original file name. */
    displayFileName?: boolean;
    /** Upload intent for the upload service. */
    uploadIntent?: string;
    /** Upload URL. */
    uploadUrl?: string;
    /** URL prefix for file links. */
    urlPrefix?: string;
}
/**
 * Options for the {@link ImageUploadEditor}.
 */
export interface ImageUploadEditorOptions extends FileUploadEditorOptions {
}
/**
 * An editor that uploads and displays a single file.
 * @typeParam P - Widget props type.
 */
export declare class FileUploadEditor<P extends FileUploadEditorOptions = FileUploadEditorOptions> extends EditorWidget<P> implements IReadOnly, IGetEditValue, ISetEditValue, IValidateRequired {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /**
     * The defaults of the options of the single file and image upload editors, e.g. `toolbar`, which an option of an
     * editor overrides.
     */
    static defaults: Pick<FileUploadEditorOptions, "toolbar">;
    /**
     * Creates a file upload editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Returns whether the editor shows its toolbar instead of the drop box and the buttons by the file, see
     * {@link FileUploadEditorOptions.toolbar}.
     * @param buttons - The buttons of the toolbar, from getToolButtons.
     * @returns True to show the toolbar.
     */
    protected useToolbar(buttons: ToolButton[]): boolean;
    /**
     * Removes the file, as the delete button and the remove button by the file do.
     */
    protected removeFile(): void;
    /**
     * Returns the upload input options.
     * @returns Upload input options.
     */
    protected getUploadInputOptions(): UploadInputOptions;
    /**
     * Returns the text for the add-file button.
     * @returns The button text.
     */
    protected addFileButtonText(): string;
    /**
     * Returns the text that the editor shows while it has no file.
     * @returns The text of the drop hint.
     */
    protected dropHintText(): string;
    /**
     * Returns the line under the text of the drop box, if any.
     * @returns The detail of the drop hint, from the dropHintDetail option.
     */
    protected dropHintDetail(): string;
    /**
     * Opens the file chooser, as the add file button does.
     */
    protected chooseFile(): void;
    /**
     * Returns the toolbar buttons for the editor.
     * @returns Tool button definitions.
     */
    protected getToolButtons(): ToolButton[];
    /**
     * Returns whether non-image files are allowed by default.
     * @returns True when non-image files are allowed.
     */
    protected getDefaultAllowNonImage(): boolean;
    /**
     * Populates the file symbols from the current entity.
     */
    protected populate(): void;
    /**
     * Renders the menu on the corner of the file, when the editor has no toolbar, which replaces and removes it.
     * @returns The menu.
     */
    protected renderFileMenu(): HTMLElement;
    /**
     * Updates the interface to reflect the current state.
     */
    protected updateInterface(): void;
    /**
     * Returns whether the editor is read-only.
     * @returns True when read-only.
     */
    get_readOnly(): boolean;
    /**
     * Sets whether the editor is read-only.
     * @param value - True to enable read-only mode.
     */
    set_readOnly(value: boolean): void;
    /**
     * Returns whether the field is required.
     * @returns True when required.
     */
    get_required(): boolean;
    /**
     * Sets whether the field is required.
     * @param value - True when required.
     */
    set_required(value: boolean): void;
    /**
     * Returns the current uploaded file.
     * @returns The uploaded file, or null.
     */
    get_value(): UploadedFile;
    /**
     * Returns the current uploaded file.
     * @returns The uploaded file.
     */
    get value(): UploadedFile;
    /**
     * Sets the uploaded file.
     * @param value - The uploaded file to set.
     */
    set_value(value: UploadedFile): void;
    /** Sets the uploaded file.
     * @param v - The uploaded file to set. */
    set value(v: UploadedFile);
    /**
     * Gets the edit value into a target object.
     * @param property - The property item.
     * @param target - The target object.
     */
    getEditValue(property: PropertyItem, target: any): void;
    /**
     * Sets the edit value from a source object.
     * @param source - The source object.
     * @param property - The property item.
     */
    setEditValue(source: any, property: PropertyItem): void;
    protected entity: UploadedFile;
    protected toolbar: Toolbar;
    protected progress: HTMLElement;
    protected fileSymbols: HTMLElement;
    protected uploadInput: Fluent;
    protected hiddenInput: HTMLInputElement;
    protected dropHint: HTMLButtonElement;
    /** Whether the editor has no toolbar, but the drop box and the menu on the corner of the file. */
    protected compact: boolean;
}
/**
 * An editor that uploads and displays a single image.
 * @typeParam P - Widget props type.
 */
export declare class ImageUploadEditor<P extends ImageUploadEditorOptions = ImageUploadEditorOptions> extends FileUploadEditor<P> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /**
     * Creates an image upload editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Whether non-image files are allowed.
     * @returns False for image editors.
     */
    protected getDefaultAllowNonImage(): boolean;
}
/**
 * Options for the {@link MultipleFileUploadEditor}.
 */
export interface MultipleFileUploadEditorOptions extends FileUploadEditorOptions {
    /** Whether to JSON-encode the value. */
    jsonEncodeValue?: boolean;
}
/**
 * An editor that uploads and displays multiple files.
 * @typeParam P - Widget props type.
 */
export declare class MultipleFileUploadEditor<P extends MultipleFileUploadEditorOptions = MultipleFileUploadEditorOptions> extends EditorWidget<P> implements IReadOnly, IGetEditValue, ISetEditValue, IValidateRequired {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    private entities;
    private toolbar;
    private fileSymbols;
    private uploadInput;
    protected progress: HTMLElement;
    protected hiddenInput: HTMLInputElement;
    protected dropHint: HTMLButtonElement;
    private compact;
    private replaceInput;
    private replaceEntity;
    /**
     * The defaults of the options of the multiple file and image upload editors, e.g. `toolbar`, which an option of an
     * editor overrides.
     */
    static defaults: Pick<MultipleFileUploadEditorOptions, "toolbar">;
    /**
     * Creates a multiple file upload editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Returns whether the editor shows its toolbar instead of the drop box, the menus of the files and the tile that adds
     * more, see {@link FileUploadEditorOptions.toolbar}.
     * @param buttons - The buttons of the toolbar, from getToolButtons.
     * @returns True to show the toolbar.
     */
    protected useToolbar(buttons: ToolButton[]): boolean;
    /**
     * Returns the upload input options.
     * @returns Upload input options.
     */
    protected getUploadInputOptions(): UploadInputOptions;
    /**
     * Updates the editor after its files are changed by the user.
     */
    private filesChanged;
    /**
     * Removes a file, as its delete link and its menu do.
     * @param index - The index of the file.
     */
    protected removeFile(index: number): void;
    /**
     * Opens the file chooser for a file that takes the place of another one, as its menu does.
     * @param index - The index of the file to replace.
     */
    protected replaceFile(index: number): void;
    /**
     * Creates the file input of replaceFile. It is not the one that adds files, so when its chooser is cancelled, the files
     * that are added next don't replace anything.
     */
    private createReplaceInput;
    /**
     * Returns the text for the add-file button.
     * @returns The button text.
     */
    protected addFileButtonText(): string;
    /**
     * Returns the text that the editor shows while it has no files.
     * @returns The text of the drop hint.
     */
    protected dropHintText(): string;
    /**
     * Returns the line under the text of the drop box, if any.
     * @returns The detail of the drop hint, from the dropHintDetail option.
     */
    protected dropHintDetail(): string;
    /**
     * Opens the file chooser, as the add file button does.
     */
    protected chooseFile(): void;
    /**
     * Returns the toolbar buttons for the editor.
     * @returns Tool button definitions.
     */
    protected getToolButtons(): ToolButton[];
    /**
     * Populates the file symbols from the current entities.
     */
    protected populate(): void;
    /**
     * Renders the menu on the corner of a file, when the editor has no toolbar, which replaces and removes it.
     * @param index - The index of the file.
     * @returns The menu.
     */
    protected renderFileMenu(index: number): HTMLElement;
    /**
     * Updates the interface to reflect the current state.
     */
    protected updateInterface(): void;
    /**
     * Returns whether the editor is read-only.
     * @returns True when read-only.
     */
    get_readOnly(): boolean;
    /**
     * Sets whether the editor is read-only.
     * @param value - True to enable read-only mode.
     */
    set_readOnly(value: boolean): void;
    /**
     * Returns whether the field is required.
     * @returns True when required.
     */
    get_required(): boolean;
    /**
     * Sets whether the field is required.
     * @param value - True when required.
     */
    set_required(value: boolean): void;
    /**
     * Returns the current uploaded files.
     * @returns The uploaded files.
     */
    get_value(): UploadedFile[];
    /**
     * Returns the current uploaded files.
     * @returns The uploaded files.
     */
    get value(): UploadedFile[];
    /**
     * Sets the uploaded files.
     * @param value - The uploaded files to set.
     */
    set_value(value: UploadedFile[]): void;
    /** Sets the uploaded files.
     * @param v - The uploaded files to set. */
    set value(v: UploadedFile[]);
    /**
     * Gets the edit value into a target object.
     * @param property - The property item.
     * @param target - The target object.
     */
    getEditValue(property: PropertyItem, target: any): void;
    /**
     * Sets the edit value from a source object.
     * @param source - The source object.
     * @param property - The property item.
     */
    setEditValue(source: any, property: PropertyItem): void;
    /**
     * Whether the value is JSON-encoded.
     * @returns True when JSON-encoded.
     */
    get jsonEncodeValue(): boolean;
    /** Sets whether the value is JSON-encoded.
     * @param value - True to JSON-encode the value. */
    set jsonEncodeValue(value: boolean);
    /**
     * Whether non-image files are allowed.
     * @returns True for multiple file editors.
     */
    protected getDefaultAllowNonImage(): boolean;
}
/**
 * An editor that uploads and displays multiple images.
 * @typeParam P - Widget props type.
 */
export declare class MultipleImageUploadEditor<P extends ImageUploadEditorOptions = ImageUploadEditorOptions> extends MultipleFileUploadEditor<P> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a multiple image upload editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
    /**
     * Whether non-image files are allowed.
     * @returns False for multiple image editors.
     */
    protected getDefaultAllowNonImage(): boolean;
}
/**
 * An editor that renders a URL input and auto-prefixes missing schemes on blur.
 * @typeParam P - Widget props type.
 */
export declare class URLEditor<P = {}> extends StringEditor<P> {
    static [Symbol.typeInfo]: EditorTypeInfo<"Serenity.">;
    /**
     * Creates a URL editor.
     * @param props - Widget props.
     */
    constructor(props: EditorProps<P>);
}
/**
 * A criteria expression paired with its human-readable display text.
 */
interface CriteriaWithText {
    /** The criteria expression. */
    criteria?: any[];
    /** The display text describing the criteria. */
    displayText?: string;
}
/**
 * Describes a filter operator (e.g. equals, contains, is null).
 */
export interface FilterOperator {
    /** Operator key. */
    key?: string;
    /** Display title. */
    title?: string;
    /** Format string used to build the display text. */
    format?: string;
}
/**
 * Constants for the built-in filter operators.
 */
export declare namespace FilterOperators {
    /** Is true operator. */
    const isTrue = "true";
    /** Is false operator. */
    const isFalse = "false";
    /** Contains operator. */
    const contains = "contains";
    /** Starts with operator. */
    const startsWith = "startswith";
    /** Equals operator. */
    const EQ = "eq";
    /** Not equals operator. */
    const NE = "ne";
    /** Greater than operator. */
    const GT = "gt";
    /** Greater than or equal operator. */
    const GE = "ge";
    /** Less than operator. */
    const LT = "lt";
    /** Less than or equal operator. */
    const LE = "le";
    /** Between operator. */
    const BW = "bw";
    /** In operator. */
    const IN = "in";
    /** Is null operator. */
    const isNull = "isnull";
    /** Is not null operator. */
    const isNotNull = "isnotnull";
    /** Maps operator keys to criteria comparison symbols. */
    const toCriteriaOperator: {
        [key: string]: string;
    };
}
/**
 * Interface for filtering handlers that build criteria and editors for a field.
 */
export declare abstract class IFiltering {
    static [Symbol.typeInfo]: InterfaceTypeInfo<"Serenity.">;
}
/**
 * Interface for filtering handlers that build criteria and editors for a field.
 */
export interface IFiltering {
    /** Creates the editor for the current operator. */
    createEditor(): void;
    /** Returns the criteria and display text for the current operator. */
    getCriteria(): CriteriaWithText;
    /** Returns the operators supported by this filtering handler. */
    getOperators(): FilterOperator[];
    /** Loads persisted state into the editor. */
    loadState(state: any): void;
    /** Saves the editor state for persistence. */
    saveState(): any;
    /** Returns the field being filtered. */
    get_field(): PropertyItem;
    /** Sets the field being filtered. */
    set_field(value: PropertyItem): void;
    /** Returns the container element for the editor. */
    get_container(): HTMLElement;
    /** Sets the container element for the editor. */
    set_container(value: HTMLElement): void;
    /** Returns the current operator. */
    get_operator(): FilterOperator;
    /** Sets the current operator. */
    set_operator(value: FilterOperator): void;
}
/**
 * Interface for filtering handlers that can initialize a quick filter.
 */
export declare abstract class IQuickFiltering {
    static [Symbol.typeInfo]: InterfaceTypeInfo<"Serenity.">;
}
/**
 * Interface for filtering handlers that can initialize a quick filter.
 */
export interface IQuickFiltering {
    /** Initializes a quick filter for this field. */
    initQuickFilter(filter: QuickFilter<Widget<any>, any>): void;
}
/**
 * Base class for filtering handlers that build criteria and editors for a field.
 */
export declare abstract class BaseFiltering implements IFiltering, IQuickFiltering {
    private field;
    /**
     * Returns the field being filtered.
     * @returns The field.
     */
    get_field(): PropertyItem;
    /**
     * Sets the field being filtered.
     * @param value - The field.
     */
    set_field(value: PropertyItem): void;
    private container;
    /**
     * Returns the container element for the editor.
     * @returns The container element.
     */
    get_container(): HTMLElement;
    /**
     * Sets the container element for the editor.
     * @param value - The container element.
     */
    set_container(value: HTMLElement): void;
    private operator;
    /**
     * Returns the current operator.
     * @returns The operator.
     */
    get_operator(): FilterOperator;
    /**
     * Sets the current operator.
     * @param value - The operator.
     */
    set_operator(value: FilterOperator): void;
    /**
     * Returns the operators supported by this filtering handler.
     * @returns The operators.
     */
    abstract getOperators(): FilterOperator[];
    /**
     * Appends the is-null and is-not-null operators when the field is nullable.
     * @param list - The operator list.
     * @returns The operator list.
     */
    protected appendNullableOperators(list: FilterOperator[]): FilterOperator[];
    /**
     * Appends the comparison operators (eq, ne, lt, le, gt, ge).
     * @param list - The operator list.
     * @returns The operator list.
     */
    protected appendComparisonOperators(list: FilterOperator[]): FilterOperator[];
    /**
     * Whether the field is nullable.
     * @returns True when the field is not required.
     */
    protected isNullable(): boolean;
    /**
     * Creates the editor for the current operator.
     */
    createEditor(): void;
    /**
     * Returns the format string for an operator.
     * @param op - The operator.
     * @returns The format string.
     */
    protected operatorFormat(op: FilterOperator): string;
    /**
     * Returns the localized title of a field.
     * @param field - The field.
     * @returns The title.
     */
    protected getTitle(field: PropertyItem): string;
    /**
     * Builds the display text for an operator and its values.
     * @param op - The operator.
     * @param values - The filter values.
     * @returns The display text.
     */
    protected displayText(op: FilterOperator, values?: any[]): string;
    /**
     * Returns the criteria field name.
     * @returns The field name.
     */
    protected getCriteriaField(): string;
    /**
     * Returns the criteria and display text for the current operator.
     * @returns The criteria with display text.
     */
    getCriteria(): CriteriaWithText;
    /**
     * Loads persisted state into the editor.
     * @param state - The persisted state.
     */
    loadState(state: any): void;
    /**
     * Saves the editor state for persistence.
     * @returns The saved state.
     */
    saveState(): string;
    /**
     * Returns the error thrown when a required value is missing.
     * @returns The error.
     */
    protected argumentNull(): Error;
    /**
     * Validates the editor value.
     * @param value - The value to validate.
     * @returns The validated value.
     */
    validateEditorValue(value: string): string;
    /**
     * Returns the current editor value.
     * @returns The editor value.
     */
    getEditorValue(): string;
    /**
     * Returns the display text of the current editor value.
     * @returns The editor text.
     */
    getEditorText(): string;
    /**
     * Initializes a quick filter for this field.
     * @param filter - The quick filter to initialize.
     */
    initQuickFilter(filter: QuickFilter<Widget<any>, any>): void;
    protected static registerClass<TypeName>(typeName: StringLiteral<TypeName>, intfAndAttr?: (InterfaceType | AttributeSpecifier)[]): ClassTypeInfo<TypeName>;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
}
/**
 * Base filtering handler that uses an editor widget for comparison operators.
 * @typeParam TEditor - The editor widget type.
 */
export declare abstract class BaseEditorFiltering<TEditor extends Widget<any>> extends BaseFiltering {
    editorTypeRef: any;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a base editor filtering handler.
     * @param editorTypeRef - Constructor of the editor widget type.
     */
    constructor(editorTypeRef: any);
    /**
     * Whether the current operator uses an editor.
     * @returns True when an editor is used.
     */
    protected useEditor(): boolean;
    protected editor: TEditor;
    /**
     * Creates the editor for the current operator.
     */
    createEditor(): void;
    /**
     * Whether to use the id field for the criteria.
     * @returns True when the id field is used.
     */
    protected useIdField(): boolean;
    /**
     * Returns the criteria field name, using the filtering id field when applicable.
     * @returns The criteria field name.
     */
    getCriteriaField(): string;
    /**
     * Returns the options for the editor widget.
     * @returns The editor options.
     */
    getEditorOptions(): any;
    /**
     * Loads persisted state into the editor.
     * @param state - The persisted state.
     */
    loadState(state: any): void;
    /**
     * Saves the editor state for persistence.
     * @returns The saved state.
     */
    saveState(): any;
    /**
     * Returns the current editor value.
     * @returns The editor value.
     */
    getEditorValue(): any;
    /**
     * Initializes a quick filter using the editor type.
     * @param filter - The quick filter to initialize.
     */
    initQuickFilter(filter: QuickFilter<Widget<any>, any>): void;
}
/**
 * Filtering handler for boolean fields, supporting is-true and is-false operators.
 */
export declare class BooleanFiltering extends BaseFiltering {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Returns the operators supported by this filtering handler.
     * @returns The operators.
     */
    getOperators(): FilterOperator[];
}
/**
 * Filtering handler for date fields using a date editor.
 */
export declare class DateFiltering extends BaseEditorFiltering<DateEditor> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a date filtering handler.
     */
    constructor();
    /**
     * Returns the operators supported by this filtering handler.
     * @returns The operators.
     */
    getOperators(): FilterOperator[];
}
/**
 * Filtering handler for date-time fields using a date-time editor.
 */
export declare class DateTimeFiltering extends BaseEditorFiltering<DateEditor> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a date-time filtering handler.
     */
    constructor();
    /** The calendar starts with 00:00, which is the whole day, instead of 12:00. */
    getEditorOptions(): any;
    /**
     * Returns the operators supported by this filtering handler.
     * @returns The operators.
     */
    getOperators(): FilterOperator[];
    /**
     * Returns the criteria for the current operator, handling day-boundary comparisons.
     * @returns The criteria with display text.
     */
    getCriteria(): CriteriaWithText;
}
/**
 * Filtering handler for decimal fields using a decimal editor.
 */
export declare class DecimalFiltering extends BaseEditorFiltering<DecimalEditor> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a decimal filtering handler.
     */
    constructor();
    /**
     * Returns the operators supported by this filtering handler.
     * @returns The operators.
     */
    getOperators(): FilterOperator[];
}
/**
 * A filtering handler that uses an editor type resolved from the editor type registry.
 */
export declare class EditorFiltering extends BaseEditorFiltering<Widget<any>> {
    readonly props: {
        editorType?: string;
        useRelative?: boolean;
        useLike?: boolean;
    };
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates an editor filtering handler.
     * @param props - Options including the editor type and operator flags.
     */
    constructor(props?: {
        editorType?: string;
        useRelative?: boolean;
        useLike?: boolean;
    });
    /** The editor type key. */
    get editorType(): string;
    /** Sets the editor type key. */
    set editorType(value: string);
    /** Whether relative comparison operators are used. */
    get useRelative(): boolean;
    /** Sets whether relative comparison operators are used. */
    set useRelative(value: boolean);
    /** Whether like operators (contains, startsWith) are used. */
    get useLike(): boolean;
    /** Sets whether like operators are used. */
    set useLike(value: boolean);
    /**
     * Returns the operators supported by this filtering handler.
     * @returns The operators.
     */
    getOperators(): FilterOperator[];
    /**
     * Whether the current operator uses an editor.
     * @returns True when an editor is used.
     */
    protected useEditor(): boolean;
    /** Marks the place of the editor while its type is loading. It is gone if the container is emptied meanwhile. */
    private loadingPoint;
    /** The state loaded while the editor type is loading, which is applied once the editor is created. */
    private pendingState;
    /**
     * Whether the type of the editor for the current operator is still loading.
     * @returns True when it is loading.
     */
    private isEditorLoading;
    /**
     * Creates the editor for the current operator. If its type has to be loaded, it is created when the
     * type is loaded, and until then the state methods work with the state that will be applied to it.
     */
    createEditor(): void;
    private newEditor;
    private editorTypeLoaded;
    /**
     * Loads persisted state into the editor, or keeps it until the editor is created.
     * @param state - The persisted state.
     */
    loadState(state: any): void;
    /**
     * Saves the editor state for persistence.
     * @returns The saved state.
     */
    saveState(): any;
    /**
     * Returns the current editor value.
     * @returns The editor value.
     */
    getEditorValue(): any;
    /**
     * Returns the display text of the current editor value, which is the state while the editor is loading.
     * @returns The editor text.
     */
    getEditorText(): string;
    /**
     * Whether to use the id field for the criteria.
     * @returns True when an editor is used.
     */
    protected useIdField(): boolean;
    /**
     * Initializes a quick filter using the editor type.
     * @param filter - The quick filter to initialize.
     */
    initQuickFilter(filter: QuickFilter<Widget<any>, any>): void;
}
/**
 * Filtering handler for enum fields using an enum editor.
 */
export declare class EnumFiltering extends BaseEditorFiltering<EnumEditor> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates an enum filtering handler.
     */
    constructor();
    /**
     * Returns the operators supported by this filtering handler.
     * @returns The operators.
     */
    getOperators(): FilterOperator[];
    /**
     * Returns the display text of the current editor value.
     * @returns The editor text.
     */
    getEditorText(): string;
}
/**
 * Options for the {@link FilterFieldSelect}.
 */
export interface FilterFieldSelectOptions {
    /** The fields to display in the select. */
    fields: PropertyItem[];
}
/**
 * A combobox that lets the user select a filter field.
 * @typeParam P - Widget props type.
 */
export declare class FilterFieldSelect<P extends FilterFieldSelectOptions = FilterFieldSelectOptions> extends ComboboxEditor<P, PropertyItem> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a filter field select.
     * @param props - Widget props.
     */
    constructor(props: WidgetProps<P>);
    /**
     * Returns the empty item text.
     * @returns The empty item text.
     */
    emptyItemText(): string;
    /**
     * Returns the combobox options.
     * @returns Combobox options.
     */
    getComboboxOptions(): ComboboxOptions<any>;
}
/**
 * A combobox that lets the user select a filter operator.
 */
export declare class FilterOperatorSelect extends ComboboxEditor<any, FilterOperator> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a filter operator select.
     * @param props - Widget props including the source operators.
     */
    constructor(props: WidgetProps<{
        source: FilterOperator[];
    }>);
    /**
     * Returns the empty item text.
     * @returns Null.
     */
    emptyItemText(): string;
    /**
     * Returns the combobox options.
     * @returns Combobox options.
     */
    getComboboxOptions(): ComboboxOptions<any>;
}
/**
 * A panel for building filter criteria with multiple filter lines.
 * @typeParam P - Widget props type.
 */
export declare class FilterPanel<P = {}> extends FilterWidgetBase<P> {
    #private;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    private rowsDiv;
    private resetButton;
    private searchButton;
    /**
     * Creates a filter panel.
     * @param props - Widget props.
     */
    constructor(props: WidgetProps<P>);
    /**
     * Initializes a panel that defers its initialization (see Widget.isDeferredInit): its contents, and then what the
     * constructor does for the others.
     */
    protected deferredInit(): void | PromiseLike<void>;
    private _showInitialLine;
    /**
     * Whether an initial empty line is shown.
     * @returns True when shown.
     */
    get showInitialLine(): boolean;
    /** Sets whether an initial empty line is shown. */
    set showInitialLine(value: boolean);
    /**
     * Updates the rows when the filter store changes.
     */
    protected filterStoreChanged(): void;
    /**
     * Rebuilds the filter rows from the store.
     */
    updateRowsFromStore(): void;
    private _showSearchButton;
    /**
     * Whether the search button is shown.
     * @returns True when shown.
     */
    get showSearchButton(): boolean;
    /** Sets whether the search button is shown. */
    set showSearchButton(value: boolean);
    /** Whether the store is updated when the panel is reset. */
    updateStoreOnReset: boolean;
    /**
     * Renders the filter panel contents.
     * @returns The rendered content.
     */
    protected renderContents(): any;
    /**
     * Handles the search button click.
     * @param e - The click event.
     */
    protected searchButtonClick(e: Event): void;
    /**
     * Whether the panel has validation errors.
     * @returns True when errors exist.
     */
    get hasErrors(): boolean;
    /**
     * Whether the panel has validation errors.
     * @returns True when errors exist.
     */
    protected get_hasErrors(): boolean;
    /**
     * Builds filter lines from the current rows and updates the store.
     */
    search(): void;
    /**
     * Handles the add-button click.
     * @param e - The click event.
     */
    protected addButtonClick(e: Event): void;
    /**
     * Handles the reset-button click.
     * @param e - The click event.
     */
    protected resetButtonClick(e: Event): void;
    /**
     * Finds an empty row, if any.
     * @returns The empty row element, or null.
     */
    protected findEmptyRow(): HTMLElement;
    /**
     * Adds an empty filter row.
     * @param popupField - Whether to open the field dropdown.
     * @returns The new row element.
     */
    protected addEmptyRow(popupField: boolean): HTMLElement;
    /**
     * Handles the field change event.
     * @param e - The change event.
     */
    protected onRowFieldChange(e: Event): void;
    /**
     * Handles a field change for a row.
     * @param row - The row element.
     */
    protected rowFieldChange(row: HTMLElement): void;
    /**
     * Removes the filtering handler from a row.
     * @param row - The row element.
     */
    protected removeFiltering(row: HTMLElement): void;
    /**
     * Populates the operator list for a row.
     * @param row - The row element.
     */
    protected populateOperatorList(row: HTMLElement): void;
    /**
     * Returns the field for a row.
     * @param row - The row element.
     * @returns The field, or null.
     */
    protected getFieldFor(row: HTMLElement): PropertyItem;
    /**
     * Returns the filtering handler for a row.
     * @param row - The row element.
     * @returns The filtering handler, or null.
     */
    protected getFilteringFor(row: HTMLElement): IFiltering;
    /**
     * Handles the operator change event.
     * @param e - The change event.
     */
    protected onRowOperatorChange(e: Event): void;
    /**
     * Handles an operator change for a row.
     * @param row - The row element.
     */
    protected rowOperatorChange(row: HTMLElement): void;
    /**
     * Handles the delete-row click.
     * @param e - The click event.
     */
    protected deleteRowClick(e: Event): void;
    /**
     * Updates the visibility of the search and reset buttons.
     */
    protected updateButtons(): void;
    /**
     * Handles the and/or toggle click.
     * @param e - The click event.
     */
    protected andOrClick(e: Event): void;
    /**
     * Handles the left/right parenthesis click.
     * @param e - The click event.
     */
    protected leftRightParenClick(e: Event): void;
    /**
     * Updates the parenthesis indicators for all rows.
     */
    protected updateParens(): void;
}
/**
 * A dialog that hosts a {@link FilterPanel} for editing filters.
 * @typeParam P - Widget props type.
 */
export declare class FilterDialog<P = {}> extends BaseDialog<P> {
    #private;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    private filterPanel;
    /**
     * Creates a filter dialog.
     * @param props - Widget props.
     */
    constructor(props: WidgetProps<P>);
    /**
     * Initializes a dialog that defers its initialization (see Widget.isDeferredInit): its contents, and then what the
     * constructor does for the others.
     */
    protected deferredInit(): void | PromiseLike<void>;
    /**
     * Returns the filter panel.
     * @returns The filter panel.
     */
    get_filterPanel(): FilterPanel;
    /**
     * Renders the dialog contents with the filter panel.
     * @returns The rendered content.
     */
    protected renderContents(): any;
    /**
     * Returns the dialog options.
     * @returns Dialog options.
     */
    protected getDialogOptions(): DialogOptions;
    /**
     * Returns the dialog buttons.
     * @returns Dialog button definitions.
     */
    protected getDialogButtons(): DialogButton[];
}
declare class FilteringTypeRegistryImpl extends BaseTypeRegistry<Function> {
    /**
     * Creates the filtering type registry.
     */
    constructor();
    /**
     * Whether a type is a matching filtering handler.
     * @param type - The type to check.
     * @returns True when assignable from IFiltering.
     */
    protected isMatchingType(type: any): boolean;
    /**
     * Returns the error for a missing filtering handler.
     * @param key - The missing key.
     * @returns The error.
     */
    protected loadError(key: string): void;
}
/**
 * Registry for filtering handler types, resolved by filtering type key.
 */
export declare const FilteringTypeRegistry: FilteringTypeRegistryImpl;
/**
 * Filtering handler for Int64 (64-bit integer) fields using an Int64 editor.
 */
export declare class Int64Filtering extends BaseEditorFiltering<Int64Editor> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates an Int64 filtering handler.
     */
    constructor();
    /**
     * Returns the operators supported by this filtering handler.
     * @returns The operators.
     */
    getOperators(): FilterOperator[];
}
/**
 * Filtering handler for integer fields using an integer editor.
 */
export declare class IntegerFiltering extends BaseEditorFiltering<IntegerEditor> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates an integer filtering handler.
     */
    constructor();
    /**
     * Returns the operators supported by this filtering handler.
     * @returns The operators.
     */
    getOperators(): FilterOperator[];
}
/**
 * Filtering handler for lookup fields using a lookup editor.
 */
export declare class LookupFiltering extends BaseEditorFiltering<LookupEditor> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a lookup filtering handler.
     */
    constructor();
    /**
     * Returns the operators supported by this filtering handler.
     * @returns The operators.
     */
    getOperators(): FilterOperator[];
    /**
     * Whether the current operator uses an editor.
     * @returns True when eq or ne.
     */
    protected useEditor(): boolean;
    /**
     * Whether to use the id field for the criteria.
     * @returns True when an editor is used.
     */
    protected useIdField(): boolean;
    /**
     * Returns the display text of the current editor value.
     * @returns The editor text.
     */
    getEditorText(): string;
}
/**
 * Filtering handler for service lookup fields using a service lookup editor.
 */
export declare class ServiceLookupFiltering extends BaseEditorFiltering<ServiceLookupEditor> {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a service lookup filtering handler.
     */
    constructor();
    /**
     * Returns the operators supported by this filtering handler.
     * @returns The operators.
     */
    getOperators(): FilterOperator[];
    /**
     * Whether the current operator uses an editor.
     * @returns True when eq or ne.
     */
    protected useEditor(): boolean;
    /**
     * Whether to use the id field for the criteria.
     * @returns True when an editor is used.
     */
    protected useIdField(): boolean;
    /**
     * Returns the display text of the current editor value.
     * @returns The editor text.
     */
    getEditorText(): string;
}
/**
 * Filtering handler for string fields.
 */
export declare class StringFiltering extends BaseFiltering {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Returns the operators supported by this filtering handler.
     * @returns The operators.
     */
    getOperators(): FilterOperator[];
    /**
     * Validates the editor value, allowing empty values.
     * @param value - The value to validate.
     * @returns The validated value.
     */
    validateEditorValue(value: string): string;
}
/**
 * Formats big integer values, including values outside the JavaScript safe integer range
 * (2^53) that arrive as strings, without losing precision.
 * @remarks Values that fit in the safe integer range (including numeric strings and small
 * bigints) are delegated to {@link NumberFormatter}. Only integers outside that range are
 * formatted from their `bigint` representation, so no digits are lost.
 */
export declare class BigIntFormatter implements Formatter {
    readonly props: {
        displayFormat?: string;
    };
    static [Symbol.typeInfo]: FormatterTypeInfo<"Serenity.">;
    /**
     * Creates a BigIntFormatter.
     * @param props - Formatter options.
     * @param props.displayFormat - Number format string (default `"0"`).
     */
    constructor(props?: {
        displayFormat?: string;
    });
    /**
     * Formats the cell value as an integer string.
     * @param ctx - Formatter context containing the cell value.
     * @returns Formatted integer string.
     */
    format(ctx: FormatterContext): string;
    /**
     * Static helper to format any big integer value (number, numeric string or bigint).
     * This does not HTML encode the return value.
     * @param value - Number, numeric string or bigint.
     * @param format - Format string (default `"0"`).
     * @returns Formatted string.
     */
    static formatValue(value: any, format?: string): string;
    /**
     * Returns the value as a bigint only when it is an integer outside the safe JavaScript
     * integer range (where a number would lose precision); otherwise `null`, so the caller
     * can delegate to the number formatter.
     * @param value - Number, numeric string or bigint.
     * @returns The value as a bigint, or `null`.
     */
    static getAsBigIntIfUnsafe(value: any): bigint | null;
    /**
     * Formats a bigint using .NET-style integer format strings and {@link Culture} settings.
     * @param value - Value to format.
     * @param format - Format specifier: `"g"`, `"d"`, `"n"`, `"x"`, or a custom pattern (`"#,##0"`, `"000"`, etc.). Defaults to `"0"`.
     * @returns The formatted integer string.
     */
    static formatBigInt(value: bigint, format?: string): string;
    /** Gets the number display format. @returns The display format string. */
    get displayFormat(): string;
    /**
     * Sets the number display format.
     * @param value - The display format string.
     */
    set displayFormat(value: string);
}
/**
 * Renders a boolean value as localized text and/or an icon.
 * Falls back to `DialogTexts.YesButton` / `NoButton` when no explicit texts are provided.
 */
export declare class BooleanFormatter implements Formatter {
    readonly props: {
        falseText?: string;
        falseIcon?: IconClassName;
        nullText?: string;
        nullIcon?: IconClassName;
        trueText?: string;
        trueIcon?: IconClassName;
        showText?: boolean;
        showHint?: boolean;
    };
    static [Symbol.typeInfo]: FormatterTypeInfo<"Serenity.">;
    /**
     * Creates a new BooleanFormatter.
     * @param props - Formatter options.
     * @param props.falseText - Text for `false` values.
     * @param props.falseIcon - Icon class for `false` values.
     * @param props.nullText - Text for `null` values.
     * @param props.nullIcon - Icon class for `null` values.
     * @param props.trueText - Text for `true` values.
     * @param props.trueIcon - Icon class for `true` values.
     * @param props.showText - Whether to show text alongside icon (default `true`).
     * @param props.showHint - Whether to show text as `title` hint.
     */
    constructor(props?: {
        falseText?: string;
        falseIcon?: IconClassName;
        nullText?: string;
        nullIcon?: IconClassName;
        trueText?: string;
        trueIcon?: IconClassName;
        showText?: boolean;
        showHint?: boolean;
    });
    /**
     * Formats the boolean value for display.
     * @param ctx - Formatter context with value/item/column.
     * @returns Text, icon, or combined span per `props`.
     */
    format(ctx: FormatterContext): FormatterResult;
    /** Gets the text for `false` values. @returns The false text. */
    get falseText(): string;
    /**
     * Sets the text for `false` values.
     * @param value - The false text.
     */
    set falseText(value: string);
    /** Gets the text for `true` values. @returns The true text. */
    get trueText(): string;
    /**
     * Sets the text for `true` values.
     * @param value - The true text.
     */
    set trueText(value: string);
}
/**
 * Renders a boolean as a checkbox in the cells that can be edited, and elsewhere as a check mark for `true` and nothing
 * for `false`, so that a cell doesn't look like it can be changed (with optional text). In a header filter and the title
 * of a group it is the text.
 */
export declare class CheckboxFormatter implements Formatter {
    readonly props: {
        falseText?: string;
        falseIcon?: IconClassName;
        nullText?: string;
        nullIcon?: IconClassName;
        trueText?: string;
        trueIcon?: IconClassName;
        showText?: boolean;
        showHint?: boolean;
        showCheckbox?: boolean;
    };
    static [Symbol.typeInfo]: FormatterTypeInfo<"Serenity.">;
    /**
     * Creates a new CheckboxFormatter.
     * @param props - Formatter options.
     * @param props.falseText - Text for `false`.
     * @param props.falseIcon - Icon for `false`.
     * @param props.nullText - Text for `null`.
     * @param props.nullIcon - Icon for `null`.
     * @param props.trueText - Text for `true`.
     * @param props.trueIcon - Icon for `true`.
     * @param props.showText - Whether to show text (defaults to `true`, or `false` in grid cells).
     * @param props.showHint - Whether to surface text as `title` hint.
     * @param props.showCheckbox - `true` for a checkbox in all the cells, e.g. when a click handler changes the value without
     * an editor, and `false` for none. By default, only the cells that can be edited have it.
     */
    constructor(props?: {
        falseText?: string;
        falseIcon?: IconClassName;
        nullText?: string;
        nullIcon?: IconClassName;
        trueText?: string;
        trueIcon?: IconClassName;
        showText?: boolean;
        showHint?: boolean;
        showCheckbox?: boolean;
    });
    /**
     * Formats the boolean value as a checkbox, a check mark or icon/text markup.
     * @param ctx - Formatter context containing the cell value.
     * @returns Checkbox, check mark, icon, or text markup for the cell.
     */
    format(ctx: FormatterContext): FormatterResult;
    private hasCheckbox;
    private checkMark;
}
/** Formats date values using {@link formatDate} / {@link Culture.dateFormat}. */
export declare class DateFormatter implements Formatter {
    readonly props: {
        displayFormat?: string;
    };
    static [Symbol.typeInfo]: FormatterTypeInfo<"Serenity.">;
    /**
     * Creates a new DateFormatter.
     * @param props - Formatter options.
     * @param props.displayFormat - Date format string (default `Culture.dateFormat`).
     */
    constructor(props?: {
        displayFormat?: string;
    });
    /**
     * Static helper to format any date-like value.
     * @param value - Date instance or ISO string.
     * @param format - Format string (defaults to culture format).
     * @returns HTML-encoded formatted string.
     */
    static format(value: any, format?: string): string;
    private static toText;
    /** Gets the date display format. @returns The display format string. */
    get displayFormat(): string;
    /**
     * Sets the date display format.
     * @param value - The display format string.
     */
    set displayFormat(value: string);
    /**
     * Formats the cell value as a date string.
     * @param ctx - Formatter context containing the cell value.
     * @returns HTML-encoded formatted date string.
     */
    format(ctx: FormatterContext): string;
}
/** Variant of {@link DateFormatter} that defaults to `Culture.dateTimeFormat`. */
export declare class DateTimeFormatter extends DateFormatter {
    static [Symbol.typeInfo]: FormatterTypeInfo<"Serenity.">;
    /**
     * Creates a new DateTimeFormatter.
     * @param props - Formatter options.
     * @param props.displayFormat - Date-time format string (default `Culture.dateTimeFormat`).
     */
    constructor(props?: {
        displayFormat?: string;
    });
}
/** Renders enum values as localized text via `Enums.<EnumKey>.<Name>`. */
export declare class EnumFormatter implements Formatter {
    readonly props: {
        enumKey?: string;
    };
    static [Symbol.typeInfo]: FormatterTypeInfo<"Serenity.">;
    /**
     * Creates a new EnumFormatter.
     * @param props - Formatter options.
     * @param props.enumKey - Full enum key (e.g. `"MyProject.MyEnum"`). Resolved via {@link EnumTypeRegistry}.
     */
    constructor(props?: {
        enumKey?: string;
    });
    /**
     * Formats the enum value as localized text.
     * @param ctx - Formatter context containing the enum value.
     * @returns Localized enum text or a placeholder element when the enum type loads asynchronously.
     */
    format(ctx: FormatterContext): FormatterResult;
    /** Gets the enum key used to resolve the enum type. @returns The enum key. */
    get enumKey(): string;
    /**
     * Sets the enum key used to resolve the enum type.
     * @param value - The enum key.
     */
    set enumKey(value: string);
    /**
     * Formats an enum value given an enum type.
     * @param enumType - Registered enum object.
     * @param value - Enum value, numeric or string.
     * @returns Localized display text.
     */
    static format(enumType: any, value: any): string;
    /**
     * Returns the localized text of an enum value as plain text, e.g. for the content of an element, unlike
     * {@link format}, which encodes it to be a part of HTML.
     * @param enumType - The enum type.
     * @param value - The enum value.
     * @returns The localized text, or an empty string when the value is null.
     */
    static toText(enumType: any, value: any): string;
    /**
     * Gets localized text for an enum name.
     * @param enumKey - Enum key (e.g. `"MyEnum"`).
     * @param name - Member name.
     * @returns Localized string (falls back to name).
     */
    static getText(enumKey: string, name: string): string;
    /**
     * Gets the member name for a value.
     * @param enumType - Enum object.
     * @param value - Numeric value.
     * @returns Enum member name or empty string.
     */
    static getName(enumType: any, value: any): string;
}
/**
 * Type token for formatters/editors that need to modify their grid column at setup time
 * (e.g. to declare `referencedFields`).
 */
export declare abstract class IInitializeColumn {
    static [Symbol.typeInfo]: InterfaceTypeInfo<"Serenity.">;
}
export interface IInitializeColumn {
    /**
     * Called during column construction to allow the formatter to adjust column metadata.
     * @param column - Mutable column definition to initialize.
     */
    initializeColumn(column: Column): void;
}
/** Renders a DB file path as a download link with an icon and optional original name. */
export declare class FileDownloadFormatter implements Formatter, IInitializeColumn {
    readonly props: {
        displayFormat?: string;
        originalNameProperty?: string;
        iconClass?: string;
    };
    static [Symbol.typeInfo]: FormatterTypeInfo<"Serenity.">;
    /**
     * Creates a new FileDownloadFormatter.
     * @param props - Formatter options.
     * @param props.displayFormat - Format string for link text (default `"{0}"`).
     * @param props.originalNameProperty - Field holding the original file name.
     * @param props.iconClass - Icon class for the download icon.
     */
    constructor(props?: {
        displayFormat?: string;
        originalNameProperty?: string;
        iconClass?: string;
    });
    /**
     * Formats the stored file path as a download link.
     * @param ctx - Formatter context containing the cell value and row item.
     * @returns Anchor element markup or an empty string if the value is empty.
     */
    format(ctx: FormatterContext): FormatterResult;
    /**
     * Builds the download URL for a temp/upload file, see {@link UploadHelper.dbFileUrl}.
     * @param filename - Stored file path, which is not encoded.
     * @returns Resolved URL under `~/upload/`.
     */
    static dbFileUrl(filename: string): string;
    /**
     * Declares `originalNameProperty` as a referenced field so it is fetched for formatting.
     * @param column - Column being initialized.
     */
    initializeColumn(column: Column): void;
    /** Gets the format string for link text. @returns The display format. */
    get displayFormat(): string;
    /**
     * Sets the format string for link text.
     * @param value - The display format string.
     */
    set displayFormat(value: string);
    /** Gets the field holding the original file name. @returns The original name property. */
    get originalNameProperty(): string;
    /**
     * Sets the field holding the original file name.
     * @param value - The original name property.
     */
    set originalNameProperty(value: string);
    /** Gets the icon class for the download icon. @returns The icon class. */
    get iconClass(): string;
    /**
     * Sets the icon class for the download icon.
     * @param value - The icon class.
     */
    set iconClass(value: string);
}
/**
 * Base class for Serenity formatters. Provides the static `registerFormatter` helper
 * used by formatter subclasses with `static [Symbol.typeInfo] = this.registerFormatter(...)`.
 */
export declare abstract class FormatterBase implements Formatter {
    /**
     * Formats the cell value.
     * @param ctx - Formatter context containing item/column/value/grid.
     * @returns Rendered content for the cell.
     */
    abstract format(ctx: FormatterContext): FormatterResult;
    /**
     * Registers the formatter type under the given formal name.
     * @typeParam TypeName - String literal for the formatter's full name.
     * @param typeName - Full name (e.g. `"MyProject.MyFormatter"`).
     * @param intfAndAttr - Optional interfaces / attribute specifiers.
     * @returns The created type info.
     */
    protected static registerFormatter<TypeName>(typeName: StringLiteral<TypeName>, intfAndAttr?: (InterfaceType | AttributeSpecifier)[]): FormatterTypeInfo<TypeName>;
    static [Symbol.typeInfo]: FormatterTypeInfo<"Serenity.">;
}
/** Formats an integer minute count as `HH:mm` (e.g. 90 → `"01:30"`). */
export declare class MinuteFormatter implements Formatter {
    static [Symbol.typeInfo]: FormatterTypeInfo<"Serenity.">;
    /**
     * Formats the cell value as `HH:mm`.
     * @param ctx - Formatter context containing the minute value.
     * @returns `HH:mm` string.
     */
    format(ctx: FormatterContext): string;
    /**
     * Static helper to format minutes.
     * @param value - Total minutes.
     * @returns `HH:mm` string or empty if invalid.
     */
    static format(value: number): string;
}
/** Formats numeric values via {@link formatNumber} (default `"0.##"`). */
export declare class NumberFormatter implements Formatter {
    readonly props: {
        displayFormat?: string;
    };
    static [Symbol.typeInfo]: FormatterTypeInfo<"Serenity.">;
    /**
     * Creates a new NumberFormatter.
     * @param props - Formatter options.
     * @param props.displayFormat - Number format string (default `"0.##"`).
     */
    constructor(props?: {
        displayFormat?: string;
    });
    /**
     * Formats the cell value as a number string.
     * @param ctx - Formatter context containing the cell value.
     * @returns Formatted number string.
     */
    format(ctx: FormatterContext): string;
    /**
     * Static compat helper to format any numeric-like value with HTML encoding.
     * @param value - Number or numeric string.
     * @param format - Format string (default `"0.##"`).
     * @returns Formatted string.
     */
    static format(value: any, format?: string): string;
    /**
     * Static helper to format any numeric-like value.
     * This does not HTML encode returned value.
     * @param value - Number or numeric string.
     * @param format - Format string (default `"0.##"`).
     * @returns Formatted string.
     */
    static formatValue(value: any, format?: string): string;
    /** Gets the number display format. @returns The display format string. */
    get displayFormat(): string;
    /**
     * Sets the number display format.
     * @param value - The display format string.
     */
    set displayFormat(value: string);
}
/** Renders a value as a hyperlink with configurable URL / display mapping. */
export declare class UrlFormatter implements Formatter, IInitializeColumn {
    readonly props: {
        displayProperty?: string;
        displayFormat?: string;
        urlProperty?: string;
        urlFormat?: string;
        target?: string;
    };
    static [Symbol.typeInfo]: FormatterTypeInfo<"Serenity.">;
    /**
     * Creates a new UrlFormatter.
     * @param props - Formatter options.
     * @param props.displayProperty - Item field used for link text (defaults to cell value).
     * @param props.displayFormat - Format string applied to display value.
     * @param props.urlProperty - Item field used for URL (defaults to cell value).
     * @param props.urlFormat - Format string applied to URL value.
     * @param props.target - Anchor target (e.g. `"_blank"`).
     */
    constructor(props?: {
        displayProperty?: string;
        displayFormat?: string;
        urlProperty?: string;
        urlFormat?: string;
        target?: string;
    });
    /**
     * Formats the cell value as a hyperlink.
     * @param ctx - Formatter context containing the cell value and row item.
     * @returns Anchor element markup or an empty string if the URL is empty.
     */
    format(ctx: FormatterContext): FormatterResult;
    /**
     * Declares any referenced fields so they are fetched for formatting.
     * @param column - Column being initialized.
     */
    initializeColumn(column: Column): void;
    /** Gets the field used for link text. @returns The display property name. */
    get displayProperty(): string;
    /**
     * Sets the field used for link text.
     * @param value - The display property name.
     */
    set displayProperty(value: string);
    /** Gets the format string applied to the display value. @returns The display format. */
    get displayFormat(): string;
    /**
     * Sets the format string applied to the display value.
     * @param value - The display format string.
     */
    set displayFormat(value: string);
    /** Gets the field used for the URL. @returns The URL property name. */
    get urlProperty(): string;
    /**
     * Sets the field used for the URL.
     * @param value - The URL property name.
     */
    set urlProperty(value: string);
    /** Gets the format string applied to the URL value. @returns The URL format. */
    get urlFormat(): string;
    /**
     * Sets the format string applied to the URL value.
     * @param value - The URL format string.
     */
    set urlFormat(value: string);
    /** Gets the anchor target (e.g. `"_blank"`). @returns The target value. */
    get target(): string;
    /**
     * Sets the anchor target.
     * @param value - The target value (e.g. `"_blank"`).
     */
    set target(value: string);
}
/**
 * Base class for column definitions. Exposes each column as a property of the
 * instance, keyed by its id, source item name, or field name.
 * @typeParam TRow - The type of the row data.
 */
export declare class ColumnsBase<TRow = any> {
    private __items;
    /**
     * Creates a new ColumnsBase instance from the given column definitions.
     * @param items - The column definitions.
     */
    constructor(items: Column<TRow>[]);
    /**
     * Returns the underlying column definitions array.
     * @returns The column definitions.
     */
    valueOf(): Column<TRow>[];
}
/**
 * Helpers for the utility columns of a grid, which are the columns the framework adds for its own
 * purposes, like the checkbox column of {@link GridRowSelectionMixin}, rather than showing data.
 * The id of a utility column starts and ends with two underscores, like `__select__`.
 *
 * The functions are meant to be overridable by assigning to them, e.g. `UtilityColumns.isExportable = ...`.
 * They call each other through the namespace, so an override of one is also used by the others.
 */
export declare namespace UtilityColumns {
    /** The prefix and the suffix of the id of a utility column. */
    const idAffix = "__";
    /** The id of the column that shows the checkboxes of the rows. */
    const selectId = "__select__";
    /** The id of the column that shows the radio buttons of the rows. */
    const radioId = "__radio__";
    /** The id of the column that shows the row actions. */
    const actionsId = "__actions__";
    /**
     * Checks if a column is a utility column, which means its id starts and ends with `__`,
     * like `__select__`, `__radio__` or `__actions__`.
     * @param column The column to check.
     * @returns True if the column is a utility column, otherwise false.
     */
    function isUtility(column: Column): boolean;
    /**
     * Checks if a column can be included in an export, which only data columns can.
     * @param column The column to check.
     * @returns True if the column is not a utility column, otherwise false.
     */
    function isExportable(column: Column): boolean;
    /**
     * Gets the text that identifies a column to the user in places like the column picker.
     * For a utility column, the name is often blank, so this falls back to its tooltip,
     * then to a symbol for the known ones, and then to its id without the underscores.
     * For other columns it is the name, the tooltip or the id. The names of the groups that the column is in come before
     * its name, e.g. "Shipping / City", as two groups can have columns with the same name.
     * @param column The column to get the display name of.
     * @returns The display name, or an empty string if the column is null.
     */
    function getDisplayName(column: Column): string;
}
/**
 * Renders an edit link for a given item type and ID.
 * The link will have a CSS class based on the item type and will point to a URL fragment
 * that includes the item type and ID.
 * This is similar to SlickHelper.itemLink function, but it doesn't require a grid context
 * and does not accept FormatterResult (e.g. html string markup) as children.
 *
 * @param props - The properties for the edit link.
 * @returns An HTML anchor element representing the edit link.
 */
export declare function EditLink(props: {
    /**
     * The ID of the item to link to.
     */
    itemId: any;
    /**
     * The type of the item, e.g. "Northwind.Customer".
     */
    itemType?: string;
    /**
     * Additional CSS class to add to the link (besides s-EditLink and s-[ItemType]Link)
     */
    cssClass?: string;
    /**
     * Tab index for the link. Default is null, which means no tabindex attribute.
     */
    tabindex?: number;
    /** @deprecated Use tabindex. */
    tabIndex?: number;
    /**
     * Child elements or text to be displayed inside the link.
     */
    children?: any;
}): HTMLAnchorElement;
/**
 * Formatting purposes for which the edit link should be skipped (e.g. exports,
 * group headers/totals, header filters, and print).
 */
export declare const skipEditLinkFormatPurposes: Set<string>;
/**
 * Options for the {@link GridRadioSelectionMixin}.
 */
export interface GridRadioSelectionMixinOptions {
    /**
     * A function that determines whether an item can be selected.
     */
    selectable?: (item: any) => boolean;
}
/**
 * A mixin that adds single (radio) row selection behavior to a data grid.
 */
export declare class GridRadioSelectionMixin {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /** The id of the column that shows the radio buttons of the rows, which the mixin creates. */
    static get radioColumnId(): string;
    /**
     * Formats a cell of the column of the radio buttons that select a row, and is also what tells that
     * column apart from the column of the check boxes, see {@link GridRowSelectionMixin.formatSelectItem},
     * which has an id of its own, `__select__`, as this one has {@link radioColumnId}.
     * @param ctx - The formatter context.
     * @returns The radio button of the row, or an empty string for a row that has none.
     */
    static formatRadioItem(ctx: FormatterContext): FormatterResult;
    /**
     * Returns the mixin attached to a grid, if it has one.
     * @param grid - The data grid, or the sleek grid of it.
     * @returns The mixin, or `null` when the grid has none.
     */
    static tryGetInstance(grid: IDataGrid | ISleekGrid): GridRadioSelectionMixin | null;
    private idField;
    private include;
    private grid;
    private options;
    /** The name of the radio buttons, as the browser unchecks the other ones with the same name in the page. */
    private readonly groupName;
    /**
     * Creates a new GridRadioSelectionMixin for the given grid.
     * @param grid - The data grid to attach the mixin to.
     * @param options - Optional mixin options.
     */
    constructor(grid: IDataGrid, options?: GridRadioSelectionMixinOptions);
    /** The handler of the clicks of the radio buttons, which is removed when the mixin is destroyed. */
    private clickHandler;
    /**
     * Detaches the mixin from the grid and cleans up event subscriptions.
     */
    destroy(): void;
    private isSelectable;
    /**
     * Clears the current selection.
     */
    clear(): void;
    /**
     * Clears the current selection and refreshes the grid view.
     */
    resetCheckedAndRefresh(): void;
    /**
     * Returns the key of the currently selected item, or null if none is selected.
     * @returns The selected key, or null.
     */
    getSelectedKey(): string;
    /**
     * Returns the selected key parsed as a 32-bit integer, or null if none is selected.
     * @returns The selected key as an int32, or null.
     */
    getSelectedAsInt32(): number | null;
    /**
     * Returns the selected key parsed as a 64-bit integer, or null if none is selected.
     * @returns The selected key as an int64, or null.
     */
    getSelectedAsInt64(): number | null;
    /**
     * Selects the item with the given key, clearing any previous selection.
     * @param key - The key of the item to select.
     */
    setSelectedKey(key: string): void;
    /**
     * Creates a radio select column for the grid.
     * @param getMixin - A function that returns the mixin instance.
     * @param columnOptions - Optional column options to merge into the select column.
     * @returns The select column definition.
     */
    static createSelectColumn(getMixin: () => GridRadioSelectionMixin, columnOptions?: Partial<Column>): Column;
}
/**
 * Helper functions for managing a "select all" toolbar button on a data grid.
 */
export declare namespace GridSelectAllButtonHelper {
    /**
     * Updates the checked state of the select-all button based on whether all
     * items in the grid are selected.
     * @param grid - The data grid.
     * @param getSelected - A function that returns whether an item is selected.
     */
    function update(grid: IDataGrid, getSelected: (p1: any) => boolean): void;
    /**
     * Defines a select-all toolbar button that selects or deselects all items.
     * @param getGrid - A function that returns the data grid.
     * @param getId - A function that returns the id of an item.
     * @param getSelected - A function that returns whether an item is selected.
     * @param setSelected - A function that sets the selected state of an item.
     * @param text - Optional button title text. Defaults to the "Select All" text.
     * @param onClick - Optional callback invoked after the selection is updated.
     * @param canSelect - Optional function that tells whether an item can be selected, e.g. only the ones that are shown.
     * @returns The toolbar button definition.
     */
    function define(getGrid: () => IDataGrid, getId: (p1: any) => any, getSelected: (p1: any) => boolean, setSelected: (p1: any, p2: boolean) => void, text?: string, onClick?: () => void, canSelect?: (p1: any) => boolean): ToolButton;
}
/**
 * Utility functions for working with data grids.
 */
export declare namespace GridUtils {
    /**
     * Adds a toggle button to a toolbar.
     * @param toolDiv - The toolbar element (or array-like of elements).
     * @param cssClass - The CSS class to add to the button.
     * @param callback - Callback invoked with the new pressed state when toggled.
     * @param hint - The tooltip text for the button.
     * @param initial - Optional initial pressed state.
     */
    function addToggleButton(toolDiv: HTMLElement | ArrayLike<HTMLElement>, cssClass: string, callback: (p1: boolean) => void, hint: string, initial?: boolean): void;
    /**
     * Adds an "include deleted" toggle button that sets the IncludeDeleted
     * parameter on the view's submit requests.
     * @param toolDiv - The toolbar element (or array-like of elements).
     * @param view - The remote view.
     * @param hint - Optional tooltip text.
     * @param initial - Optional initial state.
     */
    function addIncludeDeletedToggle(toolDiv: HTMLElement | ArrayLike<HTMLElement>, view: IRemoteView<any>, hint?: string, initial?: boolean): void;
    /**
     * Creates the "include deleted" toggle of a grid as a toolbar button, which sets the IncludeDeleted parameter
     * on the submit requests of the view, and loads the first page again when it is toggled. It has the
     * `s-IncludeDeletedToggle` class the toggle {@link addIncludeDeletedToggle} adds has, and the `pressed` class
     * while it is on.
     * @param view - The remote view.
     * @param opt - Optional overrides merged into the button definition, e.g. `pressed` for its initial state.
     * @returns Tool button definition.
     */
    function includeDeletedToggleButton(view: IRemoteView<any>, opt?: ToolButton): ToolButton;
    /**
     * Adds a quick search input to a container and wires it to the given view. Its element has the `has-custom-search`
     * class when it does not search the view by itself, e.g. as it has a `search` option.
     * @param options - The quick search options.
     * @returns The created QuickSearchInput widget.
     */
    function addQuickSearch({ container, fields, beforeSearch, search, view }: {
        container: HTMLElement | ArrayLike<HTMLElement>;
        fields?: QuickSearchField[];
        beforeSearch?: (args: QuickSearchArgs) => void;
        search?: (args: QuickSearchArgs) => void;
        view?: IRemoteView<any>;
    }): QuickSearchInput;
    /** @deprecated use addQuickSearch with named args
     * Adds a quick search input to a toolbar.
     * @param toolDiv - The toolbar element (or array-like of elements).
     * @param view - The remote view.
     * @param fields - Optional quick search fields.
     * @param onChange - Optional callback invoked before searching.
     * @returns The created QuickSearchInput widget.
     */
    function addQuickSearchInput(toolDiv: HTMLElement | ArrayLike<HTMLElement>, view: IRemoteView<any>, fields?: QuickSearchField[], onChange?: () => void): QuickSearchInput;
    /** @deprecated use addQuickSearch with named args
     * Adds a quick search input with a custom search handler.
     * @param container - The container element (or array-like of elements).
     * @param search - The custom search handler.
     * @param fields - Optional quick search fields.
     * @returns The created QuickSearchInput widget.
     */
    function addQuickSearchInputCustom(container: HTMLElement | ArrayLike<HTMLElement>, search: (field: QuickSearchArgs["field"], query: QuickSearchArgs["query"], done: QuickSearchArgs["done"]) => void, fields?: QuickSearchField[]): QuickSearchInput;
    /**
     * Makes the rows of a grid reorderable by dragging.
     * @param grid - The sleek grid.
     * @param handleMove - Callback invoked with the moved row indexes and the insert-before index.
     */
    function makeOrderable(grid: ISleekGrid, handleMove: (rows: number[], insertBefore: number) => void): void;
    /**
     * Makes the rows of a data grid reorderable and persists the new order by
     * sending update requests to the server.
     * @typeParam TItem - The type of the row items.
     * @typeParam TId - The type of the item id.
     * @param dataGrid - The data grid.
     * @param getId - A function that returns the id of an item.
     * @param getDisplayOrder - A function that returns the display order of an item.
     * @param service - The service URL to send update requests to.
     * @param getUpdateRequest - A function that builds an update request for an item id and order.
     */
    function makeOrderableWithUpdateRequest<TItem = any, TId = any>(dataGrid: IDataGrid, getId: (item: TItem) => TId, getDisplayOrder: (item: TItem) => any, service: string, getUpdateRequest: (id: TId, order: number) => SaveRequest<TItem>): void;
}
/**
 * Helper functions for lazy loading content when it becomes visible.
 */
export declare namespace LazyLoadHelper {
    /**
     * Executes the given callback once when the element becomes visible.
     */
    const executeOnceWhenShown: typeof executeOnceWhenVisible;
    /**
     * Executes the given callback every time the element becomes visible.
     */
    const executeEverytimeWhenShown: typeof executeEverytimeWhenVisible;
}
/**
 * Options for {@link pageHeaderPlacement}.
 */
export interface PageHeaderPlacementOptions {
    /** The header of the page, e.g. `section.content-header`, or a function that returns it when it is first needed. */
    header: HTMLElement | (() => HTMLElement);
    /** The actions of the toolbar buttons that go into the header, see ToolButton.action. Default is `["add"]`. */
    actions?: string[];
}
/**
 * Returns the titleElement and buttonElement options of a grid that place its title, and the toolbar buttons
 * with the given actions, e.g. the add button, in the header of its page. The header gets the `s-page-header`
 * class, the title goes first in it as the heading of the page, and the buttons into a `div.s-page-actions` after
 * it. The other buttons stay in the toolbar of the grid. When there is no header, the title is not shown.
 * @param opt - The header and the actions of the buttons to place in it.
 * @returns The options to pass to the grid.
 */
export declare function pageHeaderPlacement(opt: PageHeaderPlacementOptions): {
    titleElement: (title: HTMLElement) => void;
    buttonElement: DataGridOptions["buttonElement"];
};
/**
 * Converts {@link PropertyItem} definitions into sleek grid column definitions.
 */
export declare namespace PropertyItemColumnConverter {
    /**
     * Converts an array of property items into column definitions.
     * @param items - The property items to convert.
     * @returns The resulting column definitions.
     */
    function toColumns(items: PropertyItem[]): Column[];
    /**
     * Converts a single property item into a column definition.
     * @param item - The property item to convert.
     * @returns The resulting column definition.
     */
    function toColumn(item: PropertyItem): Column;
}
/**
 * Formatting helpers for sleek grids.
 */
export declare namespace SlickFormatting {
    /**
     * Returns a formatter that renders an edit link for an item.
     * @typeParam TItem - The type of the row item.
     * @param itemType - The type of the item, e.g. "Northwind.Customer".
     * @param idField - The name of the field holding the item id.
     * @param getText - A formatter that produces the link text, or null to use the raw value.
     * @param cssClass - Optional function returning an extra CSS class for the link.
     * @param encode - Whether to HTML-encode the text. Defaults to true.
     * @returns The item link formatter.
     */
    function itemLink<TItem = any>(itemType: string, idField: string, getText: Format<TItem>, cssClass?: (ctx: FormatterContext<TItem>) => string, encode?: boolean): Format<TItem>;
    /**
     * Returns a formatter that renders a tree toggle (expand/collapse) control
     * with indentation based on the item's hierarchy.
     * @param getView - A function that returns the remote view.
     * @param getId - A function that returns the id of an item.
     * @param formatter - The formatter used to render the item content.
     * @returns The tree toggle formatter.
     */
    function treeToggle(getView: () => IRemoteView<any>, getId: (x: any) => any, formatter: Format): Format;
}
/**
 * Helper functions for sleek grids.
 */
export declare namespace SlickHelper {
    /**
     * Applies default values to column definitions, such as sortability, id,
     * and localized names.
     * @param columns - The column definitions to update.
     * @param localTextPrefix - Optional local text prefix used to localize column names.
     * @returns The updated column definitions.
     */
    function setDefaults(columns: Column[], localTextPrefix?: string): any;
}
/**
 * Helper functions for tree-structured data in grids.
 */
export declare namespace SlickTreeHelper {
    /**
     * Returns whether an item should be visible given the collapsed state of its
     * ancestors.
     * @typeParam TItem - The type of the item.
     * @param item - The item to check.
     * @param getParent - A function that returns the parent of an item.
     * @returns True if the item is visible, otherwise false.
     */
    function filterCustom<TItem>(item: TItem, getParent: (x: TItem) => any): boolean;
    /**
     * Returns whether an item should be visible by resolving its parent chain
     * through the view.
     * @typeParam TItem - The type of the item.
     * @param item - The item to check.
     * @param view - The remote view used to resolve parents.
     * @param getParentId - A function that returns the parent id of an item.
     * @returns True if the item is visible, otherwise false.
     */
    function filterById<TItem>(item: TItem, view: IRemoteView<TItem>, getParentId: (x: TItem) => any): boolean;
    /**
     * Sets the collapsed state of all given items.
     * @typeParam TItem - The type of the item.
     * @param items - The items to update.
     * @param collapsed - The collapsed state to set.
     */
    function setCollapsed<TItem>(items: TItem[], collapsed: boolean): void;
    /**
     * Sets the collapsed state of a single item.
     * @typeParam TItem - The type of the item.
     * @param item - The item to update.
     * @param collapsed - The collapsed state to set.
     */
    function setCollapsedFlag<TItem>(item: TItem, collapsed: boolean): void;
    /**
     * Computes and sets the indent level of each item based on its parent chain.
     * @typeParam TItem - The type of the item.
     * @param items - The items to update.
     * @param getId - A function that returns the id of an item.
     * @param getParentId - A function that returns the parent id of an item.
     * @param setCollapsed - Optional collapsed state to set on each item.
     */
    function setIndents<TItem>(items: TItem[], getId: (x: TItem) => any, getParentId: (x: TItem) => any, setCollapsed?: boolean): void;
    /**
     * Handles a click on a tree toggle, expanding or collapsing the item and its
     * descendants when the shift key is held.
     * @typeParam TItem - The type of the item.
     * @param e - The click event.
     * @param row - The row index of the clicked item.
     * @param cell - The cell index of the clicked item.
     * @param view - The remote view.
     * @param getId - A function that returns the id of an item.
     */
    function toggleClick<TItem>(e: Event, row: number, cell: number, view: IRemoteView<TItem>, getId: (x: TItem) => any): void;
}
/**
 * Helper functions for coordinating data changes between dialogs and their
 * owner widgets.
 */
export declare namespace SubDialogHelper {
    /**
     * Binds a data change handler to a dialog so it is invoked when the dialog
     * raises a data change event.
     * @param dialog - The dialog to bind to.
     * @param owner - The owner widget.
     * @param dataChange - The handler invoked on data change.
     * @param useTimeout - Whether to invoke the handler asynchronously via a timeout.
     * @returns The dialog.
     */
    function bindToDataChange(dialog: any, owner: Widget<any>, dataChange: (ev: DataChangeInfo) => void, useTimeout?: boolean): any;
    /**
     * Triggers a data change event on the given dialog.
     * @param dialog - The dialog to trigger the event on.
     * @returns The dialog.
     */
    function triggerDataChange(dialog: Widget<any>): any;
    /**
     * Triggers a data change event on the given element.
     * @param element - The element (or array-like of elements) to trigger the event on.
     */
    function triggerDataChanged(element: HTMLElement | ArrayLike<HTMLElement>): void;
    /**
     * Binds a dialog's data change event so it bubbles up to the owner widget.
     * @param dialog - The dialog to bind to.
     * @param owner - The owner widget to bubble the event to.
     * @param useTimeout - Whether to invoke the handler asynchronously via a timeout.
     * @returns The dialog.
     */
    function bubbleDataChange(dialog: any, owner: Widget<any>, useTimeout?: boolean): any;
    /**
     * Positions a cascaded dialog relative to the element that opened it.
     * @param cascadedDialog - The cascaded dialog to position.
     * @param ofElement - The element (or array-like of elements) the dialog is cascaded from.
     * @returns The cascaded dialog.
     */
    function cascade(cascadedDialog: {
        domNode: HTMLElement;
    }, ofElement: HTMLElement | ArrayLike<HTMLElement>): any;
    /**
     * Returns the jQuery dialog position options used to cascade a dialog from
     * the given element.
     * @param element - The element (or array-like of elements) to cascade from.
     * @returns The dialog position options.
     */
    function cascadedDialogOffset(element: HTMLElement | ArrayLike<HTMLElement>): any;
}
/**
 * Helper functions for working with tab controls, supporting both jQuery UI
 * tabs and Bootstrap-style tabs.
 */
export declare namespace TabsExtensions {
    /**
     * Enables or disables a tab.
     * @param tabs - The tabs element (or array-like of elements).
     * @param tabKey - The tab key or index.
     * @param isDisabled - Whether the tab should be disabled.
     */
    function setDisabled(tabs: ArrayLike<HTMLElement> | HTMLElement, tabKey: string | number, isDisabled: boolean): void;
    /**
     * Shows or hides a tab.
     * @param tabs - The tabs element (or array-like of elements).
     * @param tabKey - The tab key or index.
     * @param visible - Whether the tab should be visible.
     */
    function toggle(tabs: ArrayLike<HTMLElement> | HTMLElement, tabKey: string | number, visible: boolean): void;
    /**
     * Returns the key of the currently active tab.
     * @param tabs - The tabs element (or array-like of elements).
     * @returns The active tab key.
     */
    function activeTabKey(tabs: ArrayLike<HTMLElement> | HTMLElement): string;
    /**
     * Returns a mapping of tab keys to their zero-based index.
     * @param tabs - The tabs element (or array-like of elements).
     * @returns A record mapping tab keys to indexes.
     */
    function indexByKey(tabs: ArrayLike<HTMLElement> | HTMLElement): Record<string, number>;
    /**
     * Selects (activates) the tab with the given key or index.
     * @param tabs - The tabs element (or array-like of elements).
     * @param tabKey - The tab key or index to select.
     */
    function selectTab(tabs: HTMLElement | ArrayLike<HTMLElement>, tabKey: string | number): void;
    /**
     * Initializes a tabs control, using jQuery UI tabs if available, otherwise
     * emulating them with Bootstrap.
     * @param tabs - The tabs element (or array-like of elements).
     * @param activeChange - Optional callback invoked when the active tab changes.
     * @returns A Fluent wrapper around the tabs element, or null if invalid.
     */
    function initialize(tabs: HTMLElement | ArrayLike<HTMLElement>, activeChange: () => void): Fluent<HTMLElement>;
    /**
     * Adds a tab after the others of a tabs control that is initialized, e.g. the tabs in the template of a dialog.
     * @param tabs - The tabs element (or array-like of elements).
     * @param opt - The key of the tab, e.g. "History", its title, and the id of its pane.
     * @returns The pane of the tab to fill, or null when there are no tabs, or they are jQuery UI ones.
     */
    function addTab(tabs: ArrayLike<HTMLElement> | HTMLElement, opt: {
        key: string;
        title: string;
        paneId: string;
    }): HTMLElement | null;
    /**
     * Destroys a tabs control, cleaning up jQuery UI or Bootstrap tab instances.
     * @param tabs - The tabs element (or array-like of elements).
     */
    function destroy(tabs: HTMLElement | ArrayLike<HTMLElement>): void;
}
/** Requires a value between a minimum and a maximum, both included: numbers, or texts like dates in the ISO format. */
export declare class RangeValidationRule extends ValidationRule {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    textKey: string;
    defaultText: string;
    check(value: any, params: any[]): boolean;
}
/** Requires the length of a text, or of a list, to be between a minimum and a maximum, the parameters being `[min, max]`. */
export declare class LengthValidationRule extends ValidationRule {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    textKey: string;
    defaultText: string;
    check(value: any, params: [number, number | null]): boolean;
    getTextKey(params: [number, number | null]): string;
    getDefaultText(params: [number, number | null]): string;
    getMessageArgs(params: [number, number | null]): any[];
}
/** Requires a text to match a regular expression as a whole, as the server checks it. */
export declare class PatternValidationRule extends ValidationRule {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    textKey: string;
    defaultText: string;
    check(value: any, params: string): boolean;
    getMessageArgs(): any[];
}
/** Requires an email address, as the email class of the validator does. */
export declare class EmailValidationRule extends ValidationRule {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    textKey: string;
    defaultText: string;
    check(value: any, _: any, context: ValidationRuleContext): boolean;
}
/** Requires an address, as the url class of the validator does. */
export declare class UrlValidationRule extends ValidationRule {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    textKey: string;
    defaultText: string;
    check(value: any, _: any, context: ValidationRuleContext): boolean;
}
/** Requires the same value as another field, the name of which is the parameter, an empty one being the same as another. */
export declare class CompareValidationRule extends ValidationRule {
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    textKey: string;
    defaultText: string;
    check(value: any, params: string, context: ValidationRuleContext): boolean;
    getMessageArgs(): any[];
}
/**
 * Checks a value by a validation rule registered with {@link registerValidationRule}. It is not called for an empty value,
 * i.e. null, an empty string or an empty list, as being required is a rule of its own.
 * @param value - The value, e.g. a number for a decimal editor, or a text.
 * @param params - The parameters of the rule, as the server sends them.
 * @param context - The element and the other fields.
 * @returns Whether the value is valid.
 */
export type ValidationRuleCheck = (value: any, params: any, context: ValidationRuleContext) => boolean;
/** The options of a validation rule registered with {@link registerValidationRule}. */
export interface ValidationRuleOptions {
    /**
     * The local text key of the message of the rule, e.g. `Validation.Even`, which can have the parameters of the rule as
     * `{0}`, `{1}`, used when the attribute gives no message of its own. It is `Validation.Invalid` when it is not set.
     */
    textKey?: string;
    /** The text of the message for when its key has no text, e.g. the English one. */
    defaultText?: string;
}
/**
 * Registers a validation rule by a function, for the fields whose properties have a validation attribute of the same rule
 * name on the server. A rule class deriving from {@link ValidationRule} is usually better, as it is found by its type key,
 * and can be loaded on demand by the forms that use it, while a rule registered by a function has to be registered by the
 * page before a form uses it, e.g. at the start of the application.
 * @param name - The name of the rule, as the attribute gives it.
 * @param check - Checks a value by the rule.
 * @param options - The message of the rule.
 */
export declare function registerValidationRule(name: string, check: ValidationRuleCheck, options?: ValidationRuleOptions): void;
/**
 * Gets whether a validation rule can be checked now, i.e. it is registered by a function, or its class is loaded.
 * @param name - The name of the rule, or the type key of its class.
 */
export declare function isValidationRuleRegistered(name: string): boolean;
/**
 * Loads the classes of the validation rules that are not loaded yet, which implement LazyLoadInclude, so they can be checked
 * by the time the form is submitted. A form calls it once it is created.
 * @param validationRules - The rules, as the server sends them.
 * @returns A promise that resolves when they are loaded, or nothing when they are all loaded already.
 */
export declare function loadValidationRules(validationRules: ClientValidationRule[] | null | undefined): Promise<void> | void;
/**
 * Gets the message of a validation rule whose check failed: the text of its key, else its message, else the default message
 * of the rule, with the parameters of the rule.
 * @param rule - The rule, as the server sends it.
 */
export declare function getValidationRuleMessage(rule: ClientValidationRule): string;
/**
 * Checks a value by validation rules, in their order, stopping at the first one it is not valid by. An empty value is
 * valid. A rule that is neither registered by a function nor a loaded class is skipped, as the server still checks it,
 * with a warning unless its class is still being loaded, see {@link loadValidationRules}.
 * @param validationRules - The rules, as the server sends them.
 * @param value - The value.
 * @param context - The element and the other fields.
 * @returns The message of the first rule the value is not valid by, or null.
 */
export declare function checkValidationRules(validationRules: ClientValidationRule[] | null | undefined, value: any, context?: ValidationRuleContext): string | null;
/**
 * Base class for panel-style widgets that manage a form, tabs and a toolbar.
 * It wires up validation, tab initialization and toolbar buttons from the
 * panel's DOM, and is the base for {@link PropertyPanel}.
 * @typeParam P - Widget props type.
 */
export declare class BasePanel<P = {}> extends Widget<P> {
    #private;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    /**
     * Creates a panel, initializing the validator, tabs and toolbar.
     * @param props - Widget props forwarded to {@link Widget}.
     */
    constructor(props: WidgetProps<P>);
    /**
     * Initializes a panel that defers its initialization (see Widget.isDeferredInit): its contents, and then what the
     * constructor does for the others.
     */
    protected deferredInit(): void | PromiseLike<void>;
    /**
     * Destroys the tabs, toolbar and validator, then delegates to the base destroy.
     */
    destroy(): void;
    /** The initialized tabs element, if the panel has a `Tabs` div. */
    protected tabs: Fluent;
    /** The initialized toolbar, if the panel has a `Toolbar` div. */
    protected toolbar: Toolbar;
    /** The form validator, if the panel has a `Form` element. */
    protected validator: Validator;
    /** Whether this panel is rendered as a panel. */
    protected isPanel: boolean;
    /** Whether this panel is responsive. */
    protected responsive: boolean;
    /**
     * Triggers a `layout` event on all visible `.require-layout` elements.
     */
    arrange(): void;
    /**
     * Returns the buttons to show in the panel toolbar.
     * @returns Toolbar button definitions.
     */
    protected getToolbarButtons(): ToolButton[];
    /**
     * Returns the options used to configure the form validator.
     * @returns Validator options object.
     */
    protected getValidatorOptions(): any;
    /**
     * Initializes the tabs from the `Tabs` div, if present.
     */
    protected initTabs(): void;
    /**
     * Initializes the toolbar from the `Toolbar` div, if present.
     */
    protected initToolbar(): void;
    /**
     * Initializes the form validator from the `Form` element, if present.
     */
    protected initValidator(): void;
    /**
     * Resets all validation state on the form validator, if present.
     */
    protected resetValidation(): void;
    /**
     * Validates the form, returning whether it is valid.
     * @returns True if there is no validator or the form is valid.
     */
    protected validateForm(): boolean;
}
/** @deprecated use {@link BasePanel} */
export declare const TemplatedPanel: typeof BasePanel;
/**
 * Provides a scoped context for resolving elements and widgets by an id prefix
 * within a given DOM node. Useful for panels and dialogs that need to look up
 * their child elements and widgets by short, prefix-relative ids.
 */
export declare class PrefixedContext {
    /** The id prefix used to resolve child element ids. */
    readonly idPrefix: string;
    /** The DOM node that acts as the scope for lookups. */
    readonly context: HTMLElement;
    /**
     * Creates a new prefixed context.
     * @param prefixOrWidget - Either a string id prefix, or an object exposing
     *   `idPrefix` and `domNode` (such as a widget) from which the prefix and
     *   context are derived.
     * @param context - Optional DOM node to scope lookups to; defaults to the
     *   `domNode` of `prefixOrWidget` when an object is provided.
     */
    constructor(prefixOrWidget: string | {
        idPrefix: string;
        domNode: HTMLElement;
    }, context?: HTMLElement);
    /**
     * Hook for subclasses to perform additional initialization.
     */
    protected initialize(): void;
    /**
     * Resolves an element by its prefix-relative id.
     * @param id - The id relative to the context's id prefix.
     * @returns A {@link Fluent} wrapper for the matching element, or an empty
     *   Fluent object if no element matches.
     */
    byId(id: string): Fluent;
    /**
     * Resolves a widget by its prefix-relative id and expected type.
     * @param id - The id relative to the context's id prefix.
     * @param type - The widget type to look up.
     * @returns The matching widget instance.
     * @throws When there is no such widget; the error tells so if the widget of the context, e.g. a dialog, defers its
     *   initialization and doesn't have its form yet.
     */
    w<TWidget>(id: string, type: {
        new (...args: any[]): TWidget;
    }): TWidget;
}
/**
 * Gets whether a value is one, as a condition without values checks it: it is not null, an empty string, an empty list
 * or false, so a checkbox has a value while it is checked.
 * @param value - The value of a field.
 */
export declare function hasPropertyValue(value: any): boolean;
/**
 * Gets whether the value of a field meets a condition: it has one of the values of the condition, compared as text,
 * or a list value has one of them as an item, or, without values, it has a value at all, see {@link hasPropertyValue}.
 * The result is the opposite for a condition with `isNot`.
 * @param condition - The condition.
 * @param value - The value of the field the condition is on.
 */
export declare function isPropertyConditionMet(condition: PropertyCondition, value: any): boolean;
/**
 * A panel that hosts a {@link PropertyGrid} for editing an entity, providing
 * load/save of the entity and its id, and deriving form options from the
 * panel's type name.
 * @typeParam TItem - The entity type edited by the panel.
 * @typeParam P - Widget props type.
 */
export declare class PropertyPanel<TItem, P> extends BasePanel<P> {
    #private;
    static [Symbol.typeInfo]: ClassTypeInfo<"Serenity.">;
    private _entity;
    private _entityId;
    /**
     * Creates a property panel, initializing the property grid and loading the
     * initial (empty) entity.
     * @param props - Widget props forwarded to {@link BasePanel}.
     */
    constructor(props: WidgetProps<P>);
    /**
     * Initializes a panel that defers its initialization (see Widget.isDeferredInit): what the base panel does, its form
     * loaded asynchronously unless it is loaded already, and then what the constructor does for the others.
     */
    protected deferredInit(): void | PromiseLike<void>;
    /**
     * Destroys the property grid and validator, then delegates to the base destroy.
     */
    destroy(): void;
    /**
     * Initializes the property grid from the `PropertyGrid` div, if present.
     */
    protected initPropertyGrid(): void;
    /**
     * Loads an empty entity into the property grid.
     */
    protected loadInitialEntity(): void;
    /**
     * Returns the form key derived from the panel's type name, used to look up
     * the form definition and local text prefix.
     * @returns The form key (e.g. "MyPanel" for "MyModule.MyPanel").
     */
    protected getFormKey(): string;
    /**
     * Returns the options used to configure the property grid.
     * @returns The property grid options.
     */
    protected getPropertyGridOptions(): PropertyGridOptions;
    /**
     * Returns the property items for the panel's form.
     * @returns The property items to render.
     */
    protected getPropertyItems(): PropertyItem[];
    /**
     * Saves the current editor values into a new entity object.
     * @returns The saved entity.
     */
    protected getSaveEntity(): TItem;
    /**
     * Gets the entity currently loaded in the panel.
     */
    get entity(): TItem;
    /**
     * Gets the id of the entity currently loaded in the panel.
     */
    get entityId(): any;
    /**
     * Sets the entity loaded in the panel.
     * @param value - The entity to set; null is replaced with an empty object.
     */
    protected set entity(value: TItem);
    /**
     * Sets the id of the entity loaded in the panel.
     * @param value - The entity id to set.
     */
    protected set entityId(value: any);
    /**
     * Validates the form before saving.
     * @returns True if the form is valid.
     */
    protected validateBeforeSave(): boolean;
    /** The property grid hosted by this panel. */
    protected propertyGrid: PropertyGrid;
}
/**
 * An item of a {@link Segmented} control.
 */
export interface SegmentedItem {
    /** The value of the item. */
    value: string;
    /** The text of the item. An item without a text should have a {@link hint}, which screen readers read then. */
    text?: any;
    /** An icon before the text. */
    icon?: AnyIconClass;
    /** A number, or a short text, shown in a badge after the text, e.g. how many records the item filters to. */
    count?: number | string;
    /** The color of the badge of the {@link count}, e.g. `danger` or `success`, which is a neutral one by default. */
    countColor?: UtilityColor;
    /** The tooltip of the item. */
    hint?: string;
    /** Whether the item can't be chosen. */
    disabled?: boolean;
}
/**
 * The props of the {@link Segmented} control.
 */
export interface SegmentedProps {
    /** The name of the radio buttons, which also gives their IDs, e.g. "view" gives "view_list". */
    name: string;
    /** The items, which should be a few with short texts, as they are side by side. */
    items: SegmentedItem[];
    /** The value of the item that is on. */
    value?: string;
    /** Called with the value of the item that is chosen. */
    onChange?: (value: string, e: Event) => void;
    /** What it switches, for screen readers. */
    label?: string;
    /** `sm` for a small one, `lg` for a large one. */
    size?: "sm" | "lg";
    /** More classes for the group. */
    class?: string;
}
/**
 * Shows the count of an item of a {@link Segmented} control that is created already, adding or removing its badge.
 * @param label - The label of the item, see {@link SegmentedOption}.
 * @param count - The count, null for none.
 * @param color - The color of the badge.
 */
export declare function setSegmentedCount(label: HTMLElement, count: number | string, color?: UtilityColor): void;
/**
 * Creates one item of a {@link Segmented} control: a radio button that is not seen, and its label, which looks like a
 * button. It is for the ones that build the group themselves, like the RadioButtonEditor.
 * @param name - The name of the radio buttons of the group.
 * @param item - The item.
 * @param checked - Whether it is the one that is on.
 * @param onChange - Called when it is chosen.
 * @returns The radio button and its label.
 */
export declare function SegmentedOption(name: string, item: SegmentedItem, checked?: boolean, onChange?: (value: string, e: Event) => void): [HTMLInputElement, HTMLLabelElement];
/**
 * A segmented control: a row of joined buttons one of which is on, e.g. the switch of the views of a page, or the
 * filter of a list by a status, with the number of the records of each. They are radio buttons, so the arrow keys
 * move between them. A toolbar has it as a button of the `segmented` type, and a form as a RadioButtonEditor with
 * its `segmented` option.
 */
export declare function Segmented(props: SegmentedProps): HTMLElement;
export type Constructor<T> = new (...args: any[]) => T;

export {};
