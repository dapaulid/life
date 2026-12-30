// Shows everything that goes to the console, and all errors, on the page. Has to
// be the first import of main.ts to log the errors of all others.

import { log } from "./log";

const CONSOLE_ID = "console";

type Verb = "error" | "warn" | "info" | "log";

const PREFIXES: Record<Verb, string> = {
    error: '[E] ',
    warn : '[!] ',
    info : '[i] ',
    log  : '[.] ',
};
const VERBS: Verb[] = ["error", "warn", "info", "log"];

interface Entry {
    verb: Verb;
    message: string;
}

let domConsole: HTMLElement | null = null;
let bufferedEntries: Entry[] = [];

for (const verb of VERBS) {
    const wrapped = console[verb];
    console[verb] = (...args: unknown[]) => {
        wrapped.apply(null, args);
        output(verb, args);
    };
}

// redirect unhandled exception traces
window.addEventListener('error', e => {
    output("error", [removeCommonPrefix(e.filename, window.location.href)+':'+e.lineno+': '+e.message]);
});

// assign console when DOM loaded
window.addEventListener('load', findDomConsole);

function output(verb: Verb, args: unknown[]): void {
    const values = args.map(arg => {
        if (typeof arg === 'object') {
            try {
                return JSON.stringify(arg, null, 2);
            } catch (e) {
                return "<" + arg + ": " + e + ">";
            }
        }
        return arg;
    });
    const message = values.join(' ');
    log(verb, message);
    outputEntry({ verb, message });
}

function outputEntry(entry: Entry): void {
    const target = findDomConsole();
    if (!target) {
        bufferedEntries.push(entry);
        return;
    }
    const line = document.createElement('code');
    line.classList.add('console-' + entry.verb);
    line.textContent = PREFIXES[entry.verb] + entry.message;
    target.appendChild(line);
    target.hidden = false;
}

// null as long as the page has not been read so far
function findDomConsole(): HTMLElement | null {
    if (!domConsole) {
        domConsole = document.getElementById(CONSOLE_ID);
        if (domConsole) {
            const entries = bufferedEntries;
            bufferedEntries = [];
            entries.forEach(outputEntry);
        }
    }
    return domConsole;
}

function removeCommonPrefix(str: string, other: string): string {
    let l = 0;
    while ((l < str.length) && (l < other.length) && (str[l] === other[l])) {
        l++;
    }
    return str.substring(l);
}
