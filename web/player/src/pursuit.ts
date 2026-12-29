import type { Track } from "./kinds";
import type { ThingFollower } from "./things";

// Goes with a single thing through its life, for the view and for the user. When it
// becomes part of a larger thing, it goes on with that one.

// The view follows smoothly, although a thing that changes its shape jerks around.
// It learns how fast the thing is, otherwise it would stay behind it.
const POSITION_GAIN = 0.12; // share of the distance it catches up with each tick
const BODY_POSITION_GAIN = 0.06; // a large body jerks the most, and hardly gets out of sight
const GLIDE_MS = 250; // time constant of the way to a new place
const GLIDE_END_CELLS = 0.05;

const DIRECTIONS = ["right", "up right", "up", "up left", "left", "down left", "down", "down right"];

type Point = [x: number, y: number]; // in cells, from the lower left corner of the world

export interface Box { // around a thing
    x: number; // of its middle
    y: number;
    width: number;
    height: number;
}

// what the user should know about it; empty where there is nothing to say
export interface ThingText {
    doing: string;
    cells: string;
    age: string;
    event: string; // the last one in its life
    isAlive: boolean;
}

export class Pursuit {
    private readonly follower: ThingFollower;
    private readonly size: number; // of the world
    private id: number;
    private joinedTick: number | null = null; // when it became part of a larger one
    private place: Point; // where the view should be
    private speed: Point = [0, 0]; // cells per tick
    private detour: Point; // from there to where the view still is
    private lastTime = performance.now();

    // from: the middle of the view
    constructor(follower: ThingFollower, size: number, id: number, from: Point) {
        this.follower = follower;
        this.size = size;
        this.id = follower.keptId = id;
        this.place = from;
        this.detour = [0, 0];
        this.jump();
    }

    // to be called after every tick
    advance(): void {
        if (this.changeToHeir()) {
            this.jump();
            return;
        }
        const box = this.box;
        if (!box) {
            return; // the view stays where it ended
        }
        const isBody = this.follower.lookAt(this.id)?.track?.isBody;
        const gain = isBody ? BODY_POSITION_GAIN : POSITION_GAIN;
        const speedGain = gain ** 2 / (2 - gain); // the usual choice for this filter
        this.place = this.place.map((place, i) => {
            const expected = place + this.speed[i];
            const error = this.distance(expected, [box.x, box.y][i]);
            this.speed[i] += speedGain * error;
            return this.wrap(expected + gain * error);
        }) as Point;
    }

    // to be called when the world went to another tick
    jump(): void {
        this.changeToHeir();
        const box = this.box;
        this.speed = [0, 0];
        this.lastTime = performance.now(); // the way there begins now
        if (box) {
            const target: Point = [box.x, box.y];
            this.detour = this.detour.map((detour, i) =>
                detour + this.distance(target[i], this.place[i])) as Point;
            this.place = target;
        }
    }

    // null if it is not alive at this tick
    get box(): Box | null {
        const track = this.follower.lookAt(this.id)?.track;
        if (!track) {
            return null;
        }
        const { width, height, visits: [{ x, y }] } = track;
        return { x: this.wrap(x + width / 2), y: this.wrap(y + height / 2), width, height };
    }

    // where the middle of the view should be at this moment
    moveView(time: number): Point {
        const rest = Math.exp((this.lastTime - time) / GLIDE_MS);
        this.lastTime = time;
        this.detour = this.isGliding ? [this.detour[0] * rest, this.detour[1] * rest] : [0, 0];
        return [this.wrap(this.place[0] + this.detour[0]), this.wrap(this.place[1] + this.detour[1])];
    }

    // the view has to move even if the world stands still
    get isGliding(): boolean {
        return Math.hypot(...this.detour) > GLIDE_END_CELLS;
    }

    describe(tick: number): ThingText | null {
        const state = this.follower.lookAt(this.id);
        if (!state) {
            return null;
        }
        const { born, isOlder, track, end } = state;
        const age = (end?.tick ?? tick) - born;
        const ageText = `${isOlder ? "over " : ""}${age} ticks old`;
        if (track) {
            const isJoined = this.joinedTick != null && this.joinedTick <= tick;
            return {
                doing: activity(track),
                cells: track.cells + (track.cells == 1 ? " cell" : " cells"),
                age: ageText,
                event: isJoined ? `joined at tick ${this.joinedTick}` : "",
                isAlive: true,
            };
        }
        const gone = { cells: "", isAlive: false };
        if (!end) {
            return { ...gone, doing: "not born yet", age: "", event: `born at tick ${born}` };
        }
        return end.heir ?
            { ...gone, doing: "in the full area", age: ageText, event: `vanished at tick ${end.tick}` } :
            { ...gone, doing: "dead", age: ageText, event: `died at tick ${end.tick}` };
    }

    // returns whether it goes on in another thing
    private changeToHeir(): boolean {
        const before = this.id;
        for (;;) {
            const end = this.follower.lookAt(this.id)?.end;
            // nobody can follow the full area
            if (!end?.heir || this.follower.lookAt(end.heir)?.track?.isFull) {
                return this.id != before;
            }
            this.id = this.follower.keptId = end.heir;
            this.joinedTick = end.tick;
        }
    }

    // the short way around the world, which has no edge
    private distance(from: number, to: number): number {
        const way = this.wrap(to - from);
        return way > this.size / 2 ? way - this.size : way;
    }

    private wrap(x: number): number {
        return x - this.size * Math.floor(x / this.size);
    }
}

function activity({ motion }: Track): string {
    if (!motion) {
        return "changing";
    }
    const [dx, dy] = motion;
    if (dx == 0 && dy == 0) {
        return "resting";
    }
    return "moving " + DIRECTIONS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
}
