// Runs in a thread of its own, see dice.ts: for each message it looks for one world that
// is worth a look, and answers with its rule.

import { hasBands } from "./world/bands";
import { judge } from "./world/judge";
import { rollRule } from "./world/random-rule";

export interface Roll {
    rule: string;
    tried: number; // how many rules it took
}

addEventListener("message", () => {
    for (let tried = 1; ; tried++) {
        const rule = rollRule();
        if (judge(rule).outcome == "find" && !hasBands(rule)) {
            const roll: Roll = { rule: rule.encode(), tried };
            postMessage(roll);
            return;
        }
    }
});
