/** How hard a password is to guess, see estimatePasswordStrength. */
export const enum PasswordStrengthLevel {
    None = 0,
    Weak = 1,
    Fair = 2,
    Good = 3,
    Strong = 4
}

/** Words that the lists of the most used passwords are made of. The longer ones come first, as "password" has "pass" in it. */
const commonWords = ["administrator", "chocolate", "liverpool", "princess", "football", "baseball", "sunshine", "superman", "password",
    "passwort", "starwars", "computer", "internet", "whatever", "serenity", "startsharp", "northwind", "charlie", "michael", "jessica",
    "jordan", "monkey", "dragon", "master", "shadow", "killer", "hunter", "summer", "winter", "spring", "autumn", "secret", "changeme",
    "welcome", "letmein", "freedom", "batman", "pokemon", "soccer", "hockey", "cheese", "silver", "orange", "banana", "flower", "google",
    "admin", "login", "hello", "love", "user", "test", "pass", "root", "guest", "demo", "abc", "god"].sort((a, b) => b.length - a.length);

/** The rows of a keyboard, and what follows one another in the alphabet and the digits. */
const sequences = ["abcdefghijklmnopqrstuvwxyz", "01234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm", "qwertzuiop", "azertyuiop", "1qaz2wsx3edc"];

const lookAlikes: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i" };

/**
 * Estimates how hard a password is to guess, from what somebody who guesses would try first: words that many passwords
 * have, also with look-alikes such as "p4ssw0rd", what the user typed in the other fields, years, keyboard rows, repeated
 * characters, and letters that read like a word. It is an estimate to nudge people to a better password, and not a rule.
 * @param password - The password.
 * @param userInputs - What is easy to find out about the user, e.g. the username and the email address.
 */
export function estimatePasswordStrength(password: string, userInputs?: (string | null | undefined)[]): PasswordStrengthLevel {
    if (!password)
        return PasswordStrengthLevel.None;

    const bits = estimateBits(password, userInputs);
    return bits < 36 ? PasswordStrengthLevel.Weak : bits < 50 ? PasswordStrengthLevel.Fair :
        bits < 66 ? PasswordStrengthLevel.Good : PasswordStrengthLevel.Strong;
}

/** The number of guesses, as a power of two. */
function estimateBits(password: string, userInputs?: (string | null | undefined)[]): number {
    const lower = password.toLowerCase();
    const plain = Array.from(lower, c => lookAlikes[c] ?? c).join("");
    // the parts of an email address and a full name too, e.g. "nancy" of nancy.davolio@example.com
    const own = (userInputs ?? []).flatMap(x => (x ?? "").toLowerCase().split(/[^\p{L}\p{N}]+/u)).filter(x => x.length > 2)
        .sort((a, b) => b.length - a.length);

    const used = new Array<boolean>(password.length).fill(false);
    let bits = 0;

    const take = (start: number, length: number, cost: number) => {
        if (used.slice(start, start + length).some(Boolean))
            return;
        used.fill(true, start, start + length);
        bits += cost;
    };

    const words: [string[], number][] = [[own, 2], [commonWords, 6]];
    for (const [list, cost] of words) {
        for (const word of list) {
            for (const text of plain.length === lower.length ? [lower, plain] : [lower]) {
                for (let i = text.indexOf(word); i >= 0; i = text.indexOf(word, i + word.length)) {
                    const written = password.slice(i, i + word.length);
                    // a bit more for capitals or look-alikes in it
                    take(i, word.length, cost + (written !== word ? 1 : 0));
                }
            }
        }
    }

    for (const match of password.matchAll(/(19|20)\d\d/g))
        take(match.index, 4, 6);

    // three or more of the same, or in the order of the keyboard or the alphabet, forwards or backwards
    for (const match of lower.matchAll(/(.)\1{2,}/gu))
        take(match.index, match[0].length, 5);
    for (const sequence of sequences) {
        for (const text of [sequence, Array.from(sequence).reverse().join("")]) {
            for (let i = 0; i + 3 <= lower.length; i++) {
                let length = 0;
                const start = text.indexOf(lower.slice(i, i + 3));
                if (start >= 0)
                    while (i + length < lower.length && start + length < text.length && lower[i + length] === text[start + length])
                        length++;
                if (length)
                    take(i, length, 5);
            }
        }
    }

    // what is left, in runs of its kind
    const rest = Array.from(password, (c, i) => used[i] ? "\0" : c).join("").split("\0").filter(Boolean);
    const pool = (/\p{Ll}/u.test(password) ? 26 : 0) + (/\p{Lu}/u.test(password) ? 26 : 0) + (/\d/.test(password) ? 10 : 0) +
        (/[^\p{L}\d]/u.test(password) ? 33 : 0) || 26;
    for (const part of rest) {
        for (const run of part.match(/\p{L}{4,}|\d{3,}|./gsu) ?? []) {
            const length = Array.from(run).length;
            if (length === 1)
                bits += Math.log2(pool);
            else if (/^\d/.test(run))
                bits += length * Math.log2(10);
            else {
                // letters with vowels among them read like a word, which has far fewer choices than random letters
                const vowels = (run.match(/[aeiouyıöüäéèà]/giu) ?? []).length / length;
                const mixed = /\p{Lu}/u.test(run.slice(1)) && /\p{Ll}/u.test(run);
                bits += length * (vowels >= 0.2 && vowels <= 0.7 && !mixed ? 3 : mixed ? Math.log2(52) : Math.log2(26));
            }
        }
    }
    return bits;
}
