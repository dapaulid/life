// Finds the elements of the page and checks what they are.

type Listener<E extends Event = Event> = (event: E) => void;

// the element with this id, which must be of this type
export function findElement<E extends HTMLElement>(id: string, type: new () => E): E {
    const element = document.getElementById(id);
    if (!element) {
        throw Error("DOM element with id '" + id + "' does not exist");
    }
    if (!(element instanceof type)) {
        throw Error("DOM element with id '" + id + "' is no " + type.name);
    }
    return element;
}

export function findButton(id: string, onClick: Listener<MouseEvent>): HTMLButtonElement {
    const button = findElement(id, HTMLButtonElement);
    button.addEventListener("click", onClick);
    return button;
}

export function findInput(id: string, onInput?: Listener): HTMLInputElement {
    const input = findElement(id, HTMLInputElement);
    if (onInput) {
        input.addEventListener("input", onInput);
    }
    return input;
}

// a slider that also follows the mouse wheel
export function findSlider(id: string, onInput: Listener): HTMLInputElement {
    const slider = findInput(id, onInput);
    slider.addEventListener("wheel", e => {
        if (e.deltaY == 0) {
            return;
        }
        slider.value = String(Number(slider.value) + (e.deltaY < 0 ? 1 : -1));
        slider.dispatchEvent(new Event("input", { bubbles: true, cancelable: true }));
    }, { passive: true });
    return slider;
}
