import assert from 'node:assert/strict';
import test from 'node:test';
import hoverIntent from '../src/index.js';

type Listener = EventListenerOrEventListenerObject;

class FakeElement {
    readonly nodeType = 1;
    readonly ownerDocument = { defaultView: null };
    readonly listeners = new Map<string, Set<Listener>>();
    parentElement: FakeElement | null;
    matchesSelector: boolean;

    constructor(parent: FakeElement | null = null, matchesSelector = false) {
        this.parentElement = parent;
        this.matchesSelector = matchesSelector;
    }

    addEventListener(type: string, listener: Listener): void {
        const listeners = this.listeners.get(type) ?? new Set<Listener>();
        listeners.add(listener);
        this.listeners.set(type, listeners);
    }

    removeEventListener(type: string, listener: Listener): void {
        this.listeners.get(type)?.delete(listener);
    }

    contains(node: Node): boolean {
        for (let current: FakeElement | null = node as unknown as FakeElement; current; current = current.parentElement) {
            if (current === this) {
                return true;
            }
        }
        return false;
    }

    closest(selector: string): Element | null {
        for (let current: FakeElement | null = this; current; current = current.parentElement) {
            if (selector === '.item' && current.matchesSelector) {
                return current as unknown as Element;
            }
        }
        return null;
    }

    matches(): boolean {
        return true;
    }

    emit(type: string, properties: Record<string, unknown> = {}): void {
        const event = new Event(type);
        Object.defineProperties(event, {
            target: { value: properties.target ?? this },
            relatedTarget: { value: properties.relatedTarget ?? null },
            pointerType: { value: properties.pointerType ?? 'mouse' },
            pointerId: { value: properties.pointerId ?? 1 },
            clientX: { value: properties.clientX ?? 0 },
            clientY: { value: properties.clientY ?? 0 }
        });
        for (const listener of [...(this.listeners.get(type) ?? [])]) {
            if (typeof listener === 'function') {
                listener.call(this, event);
            } else {
                listener.handleEvent(event);
            }
        }
    }

    asElement(): Element {
        return this as unknown as Element;
    }
}

const wait = (milliseconds: number): Promise<void> =>
    new Promise(resolve => setTimeout(resolve, milliseconds));

const attachToNodeList = (targets: NodeListOf<Element>): (() => void) =>
    hoverIntent(targets, { over() {} });
void attachToNodeList;

test('calls over after movement slows and delays out until the timeout expires', async () => {
    const root = new FakeElement();
    const item = new FakeElement(root, true);
    const calls: Array<{ kind: string; element: Element }> = [];
    const dispose = hoverIntent(root.asElement(), {
        selector: '.item',
        interval: 5,
        sensitivity: 6,
        timeout: 15,
        over() {
            calls.push({ kind: 'over', element: this });
        },
        out() {
            calls.push({ kind: 'out', element: this });
        }
    });

    root.emit('pointerover', { target: item, clientX: 0 });
    item.emit('pointermove', { clientX: 10 });
    await wait(8);
    assert.equal(calls.length, 0, 'fast movement should not count as intent');

    item.emit('pointermove', { clientX: 10 });
    await wait(8);
    assert.deepEqual(calls, [{ kind: 'over', element: item.asElement() }]);

    root.emit('pointerout', { target: item });
    await wait(5);
    root.emit('pointerover', { target: item, clientX: 10 });
    await wait(15);
    assert.equal(calls.length, 1, 're-entry should cancel the pending out callback');

    root.emit('pointerout', { target: item });
    await wait(20);
    assert.deepEqual(calls.map(call => call.kind), ['over', 'out']);
    assert.ok(calls.every(call => call.element === item.asElement()));
    dispose();
});

test('does not call unmatched callbacks when leaving before intent is established', async () => {
    const root = new FakeElement();
    const calls: string[] = [];
    const dispose = hoverIntent(root.asElement(), {
        interval: 5,
        over() {
            calls.push('over');
        },
        out() {
            calls.push('out');
        }
    });

    root.emit('pointerover');
    root.emit('pointerout');
    await wait(10);

    assert.deepEqual(calls, []);
    dispose();
});

test('touch-end calls over immediately and disposal removes listeners idempotently', () => {
    const root = new FakeElement();
    let calls = 0;
    const dispose = hoverIntent(root.asElement(), {
        over() {
            calls += 1;
        }
    });

    root.emit('touchend');
    assert.equal(calls, 1);
    dispose();
    dispose();
    assert.equal(root.listeners.get('pointerover')?.size, 0);
    assert.equal(root.listeners.get('pointerout')?.size, 0);
    assert.equal(root.listeners.get('touchend')?.size, 0);
});

test('rejects invalid options and targets', () => {
    const root = new FakeElement().asElement();

    assert.throws(() => hoverIntent(root, {} as { over: () => void }), TypeError);
    assert.throws(() => hoverIntent(root, { over() {}, interval: 0 }), RangeError);
    assert.throws(() => hoverIntent(root, { over() {}, sensitivity: 0 }), RangeError);
    assert.throws(() => hoverIntent([] as unknown as Element[], { over() {} }), TypeError);
});
