import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  makeDraggable,
  type Draggable,
  type DraggableOptions
} from '../src/draggable.js';

const drags: Draggable[] = [];

afterEach(() => {
  for (const drag of drags.splice(0)) {
    drag.destroy();
  }
  vi.useRealTimers();
});

// Two items, each a picture's box, in a list drawn into the page.
function drawList() {
  const list = document.createElement('div');

  for (const name of ['first', 'second']) {
    const item = document.createElement('div');
    item.className = 'item';
    item.dataset['name'] = name;
    item.append(document.createElement('img'));
    list.append(item);
  }

  document.body.replaceChildren(list);
  return list;
}

// What a drag of a list's items tells its caller, in order.
function dragItems(list: HTMLElement, options: Partial<DraggableOptions> = {}) {
  const told: string[] = [];
  const name = (item: HTMLElement) => item.dataset['name'];

  drags.push(
    makeDraggable(list, {
      itemAt: (target) => target.closest<HTMLElement>('.item'),
      canDrag: () => true,
      onPickUp: (item) => {
        told.push(`picked up ${name(item)}`);
        return true;
      },
      onFollow: ({ x }) => told.push(`followed to ${x}`),
      onDrop: () => told.push('dropped'),
      onCancel: () => told.push('put back'),
      onClick: (item) => told.push(`clicked ${name(item)}`),
      ...options
    })
  );

  return told;
}

// A pointer's event at the window's middle, away from the edges a drag
// scrolls the window at.
function send(type: string, target: EventTarget, init: PointerEventInit = {}) {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    isPrimary: true,
    pointerType: 'mouse',
    button: 0,
    clientX: 0,
    clientY: 300,
    ...init
  });
  target.dispatchEvent(event);
  return event;
}

function firstItem(list: HTMLElement) {
  return list.children[0]!;
}

describe('makeDraggable', () => {
  test('picks an item up once a mouse pressed on it moves 5px, and not 4px', () => {
    const list = drawList();
    const told = dragItems(list);

    send('pointerdown', firstItem(list));
    send('pointermove', firstItem(list), { clientX: 4 });

    expect(told).toEqual([]);

    send('pointermove', firstItem(list), { clientX: 5 });

    expect(told).toEqual(['picked up first', 'followed to 5']);
  });

  test('picks an item up once a touch rests on it 250ms, and not by one moving sooner', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const list = drawList();
    const told = dragItems(list);
    const touch = { pointerType: 'touch' };

    send('pointerdown', firstItem(list), touch);
    vi.advanceTimersByTime(249);

    expect(told).toEqual([]);

    vi.advanceTimersByTime(1);

    expect(told).toEqual(['picked up first', 'followed to 0']);

    const swiped = drawList();
    const toldOfSwipe = dragItems(swiped);
    const swipe = { pointerType: 'touch', pointerId: 2 };

    send('pointerdown', firstItem(swiped), swipe);
    vi.advanceTimersByTime(100);
    send('pointermove', firstItem(swiped), { ...swipe, clientY: 310 });
    vi.advanceTimersByTime(300);

    expect(toldOfSwipe).toEqual([]);
  });

  test('picks nothing up by a press with a modifier key, by a second pointer, or while dragging is off', () => {
    const presses: [PointerEventInit, Partial<DraggableOptions>][] = [
      [{ shiftKey: true }, {}],
      [{ isPrimary: false }, {}],
      [{}, { canDrag: () => false }]
    ];

    for (const [press, options] of presses) {
      const list = drawList();
      const told = dragItems(list, options);

      send('pointerdown', firstItem(list), press);
      send('pointermove', firstItem(list), { ...press, clientX: 20 });
      send('pointerup', firstItem(list), press);

      expect(told).toEqual([]);
    }
  });

  test('hands a press let go unmoved on as a click', () => {
    const list = drawList();
    const told = dragItems(list);

    send('pointerdown', firstItem(list));
    send('pointerup', firstItem(list));

    expect(told).toEqual(['clicked first']);
  });

  test("keeps a mouse's press from the rest of the page, and leaves a touch's to it", () => {
    const list = drawList();
    dragItems(list);
    const mouseDown = () => {
      const event = new MouseEvent('mousedown', {
        bubbles: true,
        cancelable: true
      });
      firstItem(list).dispatchEvent(event);
      return event.defaultPrevented;
    };

    send('pointerdown', firstItem(list));

    expect(mouseDown()).toBe(true);

    send('pointerup', firstItem(list));
    send('pointerdown', firstItem(list), { pointerType: 'touch' });

    expect(mouseDown()).toBe(false);
  });

  test('puts the item held back on Escape, a lost focus, or a cancelled pointer', () => {
    const endings = [
      () =>
        document.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true
          })
        ),
      () => window.dispatchEvent(new Event('blur')),
      (list: HTMLElement) => send('pointercancel', firstItem(list))
    ];

    for (const end of endings) {
      const list = drawList();
      const told = dragItems(list);

      send('pointerdown', firstItem(list));
      send('pointermove', firstItem(list), { clientX: 10 });
      end(list);

      expect(told).toEqual(['picked up first', 'followed to 10', 'put back']);
    }
  });

  test("turns the page's scroll anchoring off while an item is held, back as it was once it is let go or put back", () => {
    const page = (document.scrollingElement ??
      document.documentElement) as HTMLElement;
    const anchoring = () => page.style.getPropertyValue('overflow-anchor');
    const endings = [
      (list: HTMLElement) =>
        send('pointerup', firstItem(list), { clientX: 10 }),
      () => window.dispatchEvent(new Event('blur'))
    ];
    page.style.setProperty('overflow-anchor', 'auto');

    for (const end of endings) {
      const list = drawList();
      dragItems(list);

      send('pointerdown', firstItem(list));
      expect(anchoring()).toBe('auto');
      send('pointermove', firstItem(list), { clientX: 10 });
      expect(anchoring()).toBe('none');
      end(list);
      expect(anchoring()).toBe('auto');
    }

    page.style.removeProperty('overflow-anchor');
  });

  test("keeps the browser's own drag off within the item pressed, and nowhere else", () => {
    const list = drawList();
    dragItems(list);
    const [pressed, other] = [...list.querySelectorAll('img')];
    const isKeptOff = (picture: Element) => {
      const event = new Event('dragstart', { bubbles: true, cancelable: true });
      picture.dispatchEvent(event);
      return event.defaultPrevented;
    };

    expect(isKeptOff(pressed!)).toBe(false);

    send('pointerdown', firstItem(list));

    expect(isKeptOff(pressed!)).toBe(true);
    expect(isKeptOff(other!)).toBe(false);
  });

  test('leaves a press on an item of a drag inside it to that drag', () => {
    const list = drawList();
    const outer = document.createElement('div');
    outer.append(list);
    document.body.replaceChildren(outer);
    const toldInside = dragItems(list);
    const toldOutside = dragItems(outer);

    send('pointerdown', firstItem(list));
    send('pointermove', firstItem(list), { clientX: 10 });

    expect(toldInside).toEqual(['picked up first', 'followed to 10']);
    expect(toldOutside).toEqual([]);
  });
});
