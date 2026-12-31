// The rule of a world: for each of the possible neighborhoods, what the cell in
// the middle becomes. As text in base 64, it is part of a link.

/**
 * the base64 alphabet used for rule encoding.
 * it is chosen to be URL friendly and maintain 0 for zero bits.
 */
const B64_CHARS = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-";
const B64_IDX = new Map([...B64_CHARS].map((char, i) => [char, i]));

// constants for BigInt operations
const B64_MASK = BigInt(0x3F);
const B64_SHIFT = BigInt(6);

const NEIGH_SIZE = 9; // size of a 3x3 Moore neighborhood including center

// From the bit in the index of a rule to the neighbor, y pointing up. For two states,
// see also Simulation.setRule().
export const NEIGHBORS: readonly (readonly [dx: number, dy: number])[] =
    [[0, 0], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

// the entry of a rule for two states, if only these neighbors live
export function findIndex(alive: readonly (readonly [dx: number, dy: number])[]): number {
    return NEIGHBORS.reduce((index, [dx, dy], bit) =>
        index | Number(alive.some(([x, y]) => x == dx && y == dy)) << bit, 0);
}

export class Rule {
    readonly array: number[];
    readonly states: number;

    constructor(array: number[]) {
        this.array = array;
        this.states = Math.pow(this.array.length, 1/NEIGH_SIZE);
    }

    static decode(str: string): Rule {
        // a double click does not select beyond '.' and '-', so parts of rules are common
        const digits = [...str].map(char => {
            const digit = B64_IDX.get(char);
            if (digit === undefined) {
                throw Error("This rule contains '" + char + "', allowed are letters, digits, '.' and '-'");
            }
            return digit;
        });
        // determine number of states
        let states: number | null = null;
        for (let i = 2; i < 256; i++) {
            if (getRuleSize(i) == str.length) {
                states = i;
                break;
            }
        }
        if (states == null) {
            throw Error("This rule has " + str.length + " characters, it must have " + getRuleSize(2));
        }
        const array: number[] = [];
        if (states == 2) {
            // easy, needs no BigInt
            for (const digit of digits) {
                for (let j = 0; (j < 6) && (array.length < 512); j++) {
                    array.push((digit >> j) & 1);
                }
            }
        } else {
            let num = digits.reduceRight((acc, digit) => (acc << B64_SHIFT) + BigInt(digit), BigInt(0));
            const radix = BigInt(states);
            const n = Math.pow(states, NEIGH_SIZE);
            for (let i = 0; i < n; i++) {
                array[i] = Number(num % radix);
                num /= radix;
            }
        }
        return new Rule(array);
    }

    // density in percent, by chance without it
    static random(states: number, density: number | null): Rule {
        if (states != 2) {
            throw Error("Only 2 states supported so far");
        }
        const n = Math.pow(states, NEIGH_SIZE);
        const t = density != null ? 1.0 - (density / 100) : Math.random();
        const array: number[] = [];
        for (let i = 0; i < n; i++) {
            array[i] = Math.random() <= t ? 0 : 1;
        }
        // filter out "flicker" worlds
        array[0] = 0;
        return new Rule(array);
    }

    mutate(): void {
        const i = Math.floor(Math.random() * this.array.length);
        this.array[i] = (this.array[i] + 1) % this.states;
    }

    inverted(): Rule {
        const array = this.array.map(state => this.states - state - 1);
        array.reverse();
        return new Rule(array);
    }

    encode(): string {
        let encoded = "";
        if (this.states == 2) {
            // easy, needs no BigInt
            let i = 0;
            while (i < this.array.length) {
                let digit = 0;
                for (let j = 0; j < 6; j++) {
                    digit |= this.array[i] << j;
                    i++;
                }
                encoded += B64_CHARS[digit];
            }
        } else {
            const radix = BigInt(this.states);
            let num = this.array.reduceRight((acc, x) => acc * radix + BigInt(x), BigInt(0));
            const len = getRuleSize(this.states);
            for (let i = 0; i < len; i++) {
                encoded += B64_CHARS[Number(num & B64_MASK)];
                num >>= B64_SHIFT;
            }
        }
        return encoded;
    }

    get length(): number {
        return this.array.length;
    }
}

function getRuleSize(states: number): number {
    return Math.ceil(Math.pow(states, 9) * Math.log(states)/Math.log(64));
}
