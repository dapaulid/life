// Numbers in ascending order.
export class SortedArray {
    private array: number[] = [];

    clear(): void {
        this.array = [];
    }

    add(value: number): void {
        if ((this.array.length == 0) || (value >= this.last)) {
            // optimize for frequent case (append in order)
            this.array.push(value);
        } else {
            // insert in order
            this.array.splice(this.lowerBound(value), 0, value);
        }
    }

    remove(value: number): boolean {
        const index = this.lowerBound(value);
        if (this.array[index] !== value) {
            return false;
        }
        this.array.splice(index, 1);
        return true;
    }

    get(index: number): number {
        return this.array[index];
    }

    lowerBound(value: number): number {
        let l = 0;
        let u = this.array.length;
        while (l < u) {
            const m = (l + u) >> 1;
            if (value <= this.array[m]) {
                u = m;
            } else {
                l = m+1;
            }
        }
        return l;
    }

    get first(): number {
        return this.array[0];
    }

    get last(): number {
        return this.array[this.array.length-1];
    }
}
