// Tells where the time goes, for computers and phones we cannot look into, see page/measurements.ts.

// Step: everything that is done at once by the timer; it contains the next five. Read: all
// cells from the GPU, not at every tick.
export type Task = "step" | "tick" | "alive" | "follow" | "paint" | "read" | "draw";

interface Lap {
    count: number;
    ms: number;
}

class Stopwatch {
    isOn = false; // off, it only costs a function call
    private laps = new Map<Task, Lap>();

    time<Result>(task: Task, run: () => Result): Result {
        if (!this.isOn) {
            return run();
        }
        const start = performance.now();
        const result = run();
        const lap = this.laps.get(task) ?? { count: 0, ms: 0 };
        this.laps.set(task, { count: lap.count + 1, ms: lap.ms + performance.now() - start });
        return result;
    }

    // since the last call
    takeLaps(): (task: Task) => Lap {
        const { laps } = this;
        this.laps = new Map();
        return task => laps.get(task) ?? { count: 0, ms: 0 };
    }
}

export const stopwatch = new Stopwatch();
