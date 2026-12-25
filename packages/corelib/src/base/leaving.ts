/**
 * Some browsers cancel the requests when the user leaves the page, which is not an error to show. If the user stayed after
 * all, the ones that fail later are.
 */
export function watchLeaving(): { isLeaving: () => boolean, stop: () => void } {
    let leavingTime: number;
    const leaving = () => { leavingTime = Date.now(); };
    const events = typeof window !== "undefined" && window.addEventListener ? ["beforeunload", "pagehide"] : [];
    events.forEach(x => window.addEventListener(x, leaving));
    return {
        isLeaving: () => leavingTime != null && Date.now() - leavingTime < 5000,
        stop: () => events.forEach(x => window.removeEventListener(x, leaving))
    };
}

let lastShown: number;

/** Whether to tell the user that the connection failed, once for all the scripts and types that are loaded together. */
export function shouldTellConnectionError(isLeaving?: () => boolean): boolean {
    if (isLeaving?.() || (lastShown != null && Date.now() - lastShown < 3000))
        return false;
    lastShown = Date.now();
    return true;
}
