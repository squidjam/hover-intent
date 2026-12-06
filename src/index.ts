export type HoverIntentHandler = (this: Element, event: Event) => void;

export interface HoverIntentOptions {
    over: HoverIntentHandler;
    out?: HoverIntentHandler;
    selector?: string;
    interval?: number;
    sensitivity?: number;
    timeout?: number;
    ignoreScroll?: boolean;
}

interface HoverState {
    element: Element;
    pointerId: number;
    x: number;
    y: number;
    previousX: number;
    previousY: number;
    timer: ReturnType<typeof setTimeout> | null;
    intent: boolean;
    listeningForMove: boolean;
    entryEvent: PointerEvent;
    trackPointer: EventListener;
}

interface RootListeners {
    pointerover: EventListener;
    pointerout: EventListener;
    touchend: EventListener;
}

const defaults = {
    interval: 100,
    sensitivity: 6,
    timeout: 0,
    ignoreScroll: false
};

function isElement(value: unknown): value is Element {
    return typeof value === 'object' && value !== null &&
        'nodeType' in value && value.nodeType === 1 &&
        'addEventListener' in value && typeof value.addEventListener === 'function' &&
        'removeEventListener' in value && typeof value.removeEventListener === 'function' &&
        'contains' in value && typeof value.contains === 'function';
}

function isElementTarget(value: EventTarget | null): value is Element {
    return isElement(value);
}

function isPointerEvent(event: Event): event is PointerEvent {
    return 'pointerId' in event &&
        'pointerType' in event &&
        'clientX' in event &&
        'clientY' in event;
}

/**
 * Attach intent-aware pointer handlers to elements.
 * The returned function removes listeners and cancels pending timers.
 */
export default function hoverIntent(
    targets: Element | Iterable<Element>,
    options: HoverIntentOptions
): () => void {
    if (!options || typeof options !== 'object') {
        throw new TypeError('hoverIntent options must be an object.');
    }

    const {
        over,
        out = over,
        selector = null,
        interval = defaults.interval,
        sensitivity = defaults.sensitivity,
        timeout = defaults.timeout,
        ignoreScroll = defaults.ignoreScroll
    } = options;

    if (typeof over !== 'function') {
        throw new TypeError('hoverIntent requires an "over" callback.');
    }
    if (typeof out !== 'function') {
        throw new TypeError('"out" must be a function when provided.');
    }
    if (selector !== null && typeof selector !== 'string') {
        throw new TypeError('"selector" must be a string when provided.');
    }
    if (typeof ignoreScroll !== 'boolean') {
        throw new TypeError('"ignoreScroll" must be a boolean.');
    }
    if (!Number.isFinite(interval) || interval <= 0 ||
        !Number.isFinite(sensitivity) || sensitivity <= 0 ||
        !Number.isFinite(timeout) || timeout < 0) {
        throw new RangeError(
            'interval and sensitivity must be positive finite numbers; timeout must be a non-negative finite number.'
        );
    }

    const roots = isElement(targets) ? [targets] : Array.from(targets ?? []);
    if (roots.length === 0 || roots.some(root => !isElement(root))) {
        throw new TypeError('targets must be an Element or a non-empty iterable of Elements.');
    }

    const uniqueRoots = [...new Set(roots)];
    const states = new WeakMap<Element, HoverState>();
    const activeStates = new Set<HoverState>();
    const rootListeners = new Map<Element, RootListeners>();
    const windows = new Set(
        uniqueRoots.flatMap(root => root.ownerDocument.defaultView ? [root.ownerDocument.defaultView] : [])
    );
    let scrolling = false;
    let disposed = false;

    const resolveTarget = (root: Element, eventTarget: EventTarget | null): Element | null => {
        if (!isElementTarget(eventTarget)) {
            return null;
        }
        if (selector === null) {
            return root;
        }

        const match = eventTarget.closest(selector);
        return match && match !== root && root.contains(match) ? match : null;
    };

    const removeMoveListener = (state: HoverState): void => {
        if (state.listeningForMove) {
            state.element.removeEventListener('pointermove', state.trackPointer);
            state.listeningForMove = false;
        }
    };

    const clearState = (state: HoverState): void => {
        if (state.timer !== null) {
            clearTimeout(state.timer);
        }
        removeMoveListener(state);
        states.delete(state.element);
        activeStates.delete(state);
    };

    const beginTracking = (state: HoverState): void => {
        if (!state.listeningForMove) {
            state.element.addEventListener('pointermove', state.trackPointer, { passive: true });
            state.listeningForMove = true;
        }
    };

    const comparePosition = (state: HoverState): void => {
        if (states.get(state.element) !== state) {
            return;
        }

        const deltaX = state.previousX - state.x;
        const deltaY = state.previousY - state.y;
        if (Math.hypot(deltaX, deltaY) < sensitivity) {
            removeMoveListener(state);
            state.intent = true;
            state.timer = null;
            over.call(state.element, state.entryEvent);
            return;
        }

        state.previousX = state.x;
        state.previousY = state.y;
        state.timer = setTimeout(() => comparePosition(state), interval);
    };

    const onPointerOver = (root: Element, event: PointerEvent): void => {
        if (event.pointerType === 'touch' || scrolling) {
            return;
        }

        const element = resolveTarget(root, event.target);
        if (!element || (isElementTarget(event.relatedTarget) && element.contains(event.relatedTarget))) {
            return;
        }

        const existing = states.get(element);
        if (existing) {
            if (existing.timer !== null) {
                clearTimeout(existing.timer);
                existing.timer = null;
            }
            if (!existing.intent) {
                beginTracking(existing);
                existing.timer = setTimeout(() => comparePosition(existing), interval);
            }
            return;
        }

        const state: HoverState = {
            element,
            pointerId: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            previousX: event.clientX,
            previousY: event.clientY,
            timer: null,
            intent: false,
            listeningForMove: false,
            entryEvent: event,
            trackPointer: moveEvent => {
                if (isPointerEvent(moveEvent) && moveEvent.pointerId === state.pointerId) {
                    state.x = moveEvent.clientX;
                    state.y = moveEvent.clientY;
                }
            }
        };

        states.set(element, state);
        activeStates.add(state);
        beginTracking(state);
        state.timer = setTimeout(() => comparePosition(state), interval);
    };

    const onPointerOut = (root: Element, event: PointerEvent): void => {
        if (event.pointerType === 'touch') {
            return;
        }

        const element = resolveTarget(root, event.target);
        if (!element || (isElementTarget(event.relatedTarget) && element.contains(event.relatedTarget))) {
            return;
        }

        const state = states.get(element);
        if (!state) {
            return;
        }

        if (state.timer !== null) {
            clearTimeout(state.timer);
            state.timer = null;
        }
        removeMoveListener(state);

        if (!state.intent) {
            clearState(state);
            return;
        }

        state.timer = setTimeout(() => {
            if (states.get(element) !== state) {
                return;
            }
            clearState(state);
            out.call(element, event);
        }, timeout);
    };

    const onTouchEnd = (root: Element, event: Event): void => {
        const element = resolveTarget(root, event.target);
        if (element) {
            over.call(element, event);
        }
    };

    const onScroll = (): void => {
        scrolling = true;
    };
    const onWindowPointerMove = (): void => {
        scrolling = false;
    };

    if (selector !== null) {
        for (const root of uniqueRoots) {
            root.matches(selector);
        }
    }

    for (const root of uniqueRoots) {
        const listeners: RootListeners = {
            pointerover: event => {
                if (isPointerEvent(event)) {
                    onPointerOver(root, event);
                }
            },
            pointerout: event => {
                if (isPointerEvent(event)) {
                    onPointerOut(root, event);
                }
            },
            touchend: event => onTouchEnd(root, event)
        };
        rootListeners.set(root, listeners);
        root.addEventListener('pointerover', listeners.pointerover);
        root.addEventListener('pointerout', listeners.pointerout);
        root.addEventListener('touchend', listeners.touchend, { passive: true });
    }

    if (ignoreScroll) {
        for (const view of windows) {
            view.addEventListener('scroll', onScroll, { passive: true, capture: true });
            view.addEventListener('pointermove', onWindowPointerMove, { passive: true });
        }
    }

    return () => {
        if (disposed) {
            return;
        }
        disposed = true;

        for (const root of uniqueRoots) {
            const listeners = rootListeners.get(root);
            if (!listeners) {
                continue;
            }
            root.removeEventListener('pointerover', listeners.pointerover);
            root.removeEventListener('pointerout', listeners.pointerout);
            root.removeEventListener('touchend', listeners.touchend);
        }
        for (const view of windows) {
            view.removeEventListener('scroll', onScroll, true);
            view.removeEventListener('pointermove', onWindowPointerMove);
        }
        for (const state of activeStates) {
            clearState(state);
        }
        rootListeners.clear();
        windows.clear();
        uniqueRoots.length = 0;
    };
}
