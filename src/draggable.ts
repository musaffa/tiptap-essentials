// How far a mouse or pen moves while pressed before the press becomes a drag.
const DRAG_DISTANCE_PX = 5;

// How long a touch rests on an item before it picks the item up. A touch
// moving sooner is a swipe, which scrolls the page as it would anywhere.
const TOUCH_HOLD_MS = 250;

/** How long an element glides into place from where it was seen. */
export const GLIDE_MS = 200;

// Within this of the window's top or bottom, a drag scrolls the page by up to
// a step a frame, the step growing as the pointer nears the edge.
const SCROLL_EDGE_PX = 48;
const SCROLL_STEP_PX = 16;

/** The class of the item picked up, which the page draws as held. */
export const HELD_CLASS = 'tiptap-dragged';

// Presses on an item of one drag, which a drag of an element holding that
// item leaves to it, whether or not it picks the item up: a gallery's image
// pressed is its gallery's to move, never the body's.
const claimedPresses = new WeakSet<Event>();

/** A pointer's place in the window. */
export interface Point {
  x: number;
  y: number;
}

/** Where an element is laid out or drawn, from a corner of the caller's. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** What a px of an element's own measures on the screen. */
export interface Scale {
  scaleX: number;
  scaleY: number;
}

export interface DraggableOptions {
  /**
   * The item a press on `target` picks up, none where it picks up none;
   * `isTouch` where a finger presses.
   */
  itemAt: (target: Element, isTouch: boolean) => HTMLElement | null;

  /** Whether the items can be picked up now. */
  canDrag: () => boolean;

  /**
   * An item picked up, the press having begun at `pressedAt`: whether it is
   * held. It is drawn as held from then until it is let go or put back.
   */
  onPickUp: (item: HTMLElement, pressedAt: Point) => boolean;

  /** The pointer moved, or the page under it scrolled, while it is held. */
  onFollow: (pointer: Point) => void;

  /** The item let go. */
  onDrop: () => void;

  /**
   * The item to be put back where it was picked up: by Escape, by the window
   * losing the focus, or by the browser taking the pointer for itself.
   */
  onCancel: () => void;

  /** A press on an item let go without dragging it: a click, or a tap. */
  onClick: (item: HTMLElement) => void;
}

export interface Draggable {
  /**
   * Takes a press begun outside the element on what stands for one of its
   * items, as a grip, as a press on the item.
   */
  take: (event: PointerEvent, item: HTMLElement) => void;

  /** Puts the item held back, as Escape does. */
  cancel: () => void;

  /** Ends the drag where it stands, nothing put back. */
  abandon: () => void;

  /** Stops the element's items being dragged. */
  destroy: () => void;
}

interface Press {
  pointerId: number;
  item: HTMLElement;
  isTouch: boolean;
  startX: number;
  startY: number;
  x: number;
  y: number;
}

/**
 * The drag of an element's items by a pointer, which the editor's drags are
 * built on: a gallery's images moved among themselves, and the body's blocks
 * moved into place. An item is picked up by a mouse or pen moving while
 * pressed on it, or by a touch resting on it a moment; followed as the pointer
 * moves, the window scrolling as it nears the window's top or bottom; let go,
 * or put back by Escape. Which item a press picks up, how room is made for it
 * and where it lands are the drag's built on it.
 *
 * A press on an item is the drag's own, a mouse's or pen's kept from the
 * browser, which would select text from it as it moves or drag the picture
 * under it away, and from everything else on the page, ProseMirror among
 * them, which leaves to the page a press whose default is prevented. Let go
 * without dragging, it is `onClick`'s, a tap's too: the editor ignores the
 * mouse's events a touch sends, and the browser selects no picture of itself.
 */
export function makeDraggable(
  element: HTMLElement,
  {
    itemAt,
    canDrag,
    onPickUp,
    onFollow,
    onDrop,
    onCancel,
    onClick
  }: DraggableOptions
): Draggable {
  const document = element.ownerDocument;
  const window = document.defaultView!;
  let press: Press | undefined;
  let isHeld = false;
  let holdTimer: number | undefined;
  let scrollFrame: number | undefined;
  // The page's own `overflow-anchor`, put back once nothing is held.
  let anchoringToRestore: string | undefined;

  const takeHold = (event: PointerEvent) => {
    if (claimedPresses.has(event) || !(event.target instanceof Element)) {
      return;
    }

    const item = itemAt(event.target, event.pointerType === 'touch');

    if (item) {
      claimedPresses.add(event);
      take(event, item);
    }
  };

  // What scrolls the page, the window's scrollbars.
  const pageStyle = () =>
    ((document.scrollingElement ?? document.documentElement) as HTMLElement)
      .style;

  const take = (event: PointerEvent, item: HTMLElement) => {
    const isModified =
      event.shiftKey || event.ctrlKey || event.metaKey || event.altKey;

    if (
      press ||
      !event.isPrimary ||
      event.button !== 0 ||
      isModified ||
      !canDrag()
    ) {
      return;
    }

    press = {
      pointerId: event.pointerId,
      item,
      isTouch: event.pointerType === 'touch',
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY
    };

    // Held, an item is neither selected nor offered for copying.
    item.style.setProperty('user-select', 'none');
    item.style.setProperty('-webkit-user-select', 'none');
    item.style.setProperty('-webkit-touch-callout', 'none');

    window.addEventListener('pointermove', movePointer);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('blur', cancel);
    document.addEventListener('keydown', cancelOnEscape, true);
    document.addEventListener('mousedown', keepPressFromBrowser, true);
    document.addEventListener('dragstart', keepPictureInPlace, true);

    if (press.isTouch) {
      window.addEventListener('touchmove', keepPageStill, { passive: false });
      window.addEventListener('contextmenu', keepMenuShut);
      holdTimer = window.setTimeout(pickUp, TOUCH_HOLD_MS);
    }
  };

  // The mouse's press that follows the pointer's, which a touch sends only
  // once it is lifted.
  const keepPressFromBrowser = (event: MouseEvent) => {
    if (press && !press.isTouch) {
      event.preventDefault();
    }
  };

  // A picture inside the item pressed is never the browser's to drag away.
  const keepPictureInPlace = (event: DragEvent) => {
    if (
      press &&
      event.target instanceof Node &&
      press.item.contains(event.target)
    ) {
      event.preventDefault();
    }
  };

  const movePointer = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.pointerId) return;

    press.x = event.clientX;
    press.y = event.clientY;

    if (isHeld) {
      follow();
    } else if (
      Math.hypot(press.x - press.startX, press.y - press.startY) >=
      DRAG_DISTANCE_PX
    ) {
      if (press.isTouch) {
        letGo();
      } else {
        pickUp();
      }
    }
  };

  const pickUp = () => {
    if (!press) return;

    const { item, startX, startY } = press;
    item.classList.add(HELD_CLASS);

    if (!onPickUp(item, { x: startX, y: startY })) {
      letGo();
      return;
    }

    isHeld = true;
    // The browser's scroll anchoring keeps what it anchors on still as room
    // is made above it, moving the page, and the room with it, from under the
    // pointer: off while an item is held, the drag scrolling the window
    // itself.
    anchoringToRestore = pageStyle().getPropertyValue('overflow-anchor');
    pageStyle().setProperty('overflow-anchor', 'none');
    window.addEventListener('scroll', follow, { capture: true, passive: true });
    scrollFrame = window.requestAnimationFrame(scrollNearEdge);
    follow();
  };

  const follow = () => {
    if (press && isHeld) {
      onFollow({ x: press.x, y: press.y });
    }
  };

  const scrollNearEdge = () => {
    if (!press) return;

    const { y } = press;
    const bottomEdge = window.innerHeight - SCROLL_EDGE_PX;
    const into =
      y < SCROLL_EDGE_PX ? y - SCROLL_EDGE_PX : Math.max(0, y - bottomEdge);

    if (into !== 0) {
      const speed = Math.max(-1, Math.min(1, into / SCROLL_EDGE_PX));

      window.scrollBy({ top: speed * SCROLL_STEP_PX, behavior: 'instant' });
    }

    scrollFrame = window.requestAnimationFrame(scrollNearEdge);
  };

  const release = (event: PointerEvent) => {
    if (!press || event.pointerId !== press.pointerId) return;

    const { item } = press;
    const wasHeld = isHeld;
    letGo();

    if (wasHeld) {
      onDrop();
    } else {
      onClick(item);
    }
  };

  const cancel = () => {
    const wasHeld = isHeld;
    letGo();

    if (wasHeld) {
      onCancel();
    }
  };

  const cancelOnEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !isHeld) return;

    event.preventDefault();
    event.stopPropagation();
    cancel();
  };

  // A touch that has picked an item up drags it rather than scroll the page.
  const keepPageStill = (event: TouchEvent) => {
    if (isHeld) event.preventDefault();
  };

  // A touch resting long enough to pick an item up can be long enough for
  // the browser to open its own menu.
  const keepMenuShut = (event: Event) => {
    event.preventDefault();
  };

  const letGo = () => {
    if (press) {
      press.item.classList.remove(HELD_CLASS);
      press.item.style.removeProperty('user-select');
      press.item.style.removeProperty('-webkit-user-select');
      press.item.style.removeProperty('-webkit-touch-callout');
    }

    window.clearTimeout(holdTimer);

    if (anchoringToRestore !== undefined) {
      if (anchoringToRestore) {
        pageStyle().setProperty('overflow-anchor', anchoringToRestore);
      } else {
        pageStyle().removeProperty('overflow-anchor');
      }

      anchoringToRestore = undefined;
    }

    if (scrollFrame !== undefined) {
      window.cancelAnimationFrame(scrollFrame);
    }

    window.removeEventListener('pointermove', movePointer);
    window.removeEventListener('pointerup', release);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('blur', cancel);
    window.removeEventListener('scroll', follow, { capture: true });
    window.removeEventListener('touchmove', keepPageStill);
    window.removeEventListener('contextmenu', keepMenuShut);
    document.removeEventListener('keydown', cancelOnEscape, true);
    document.removeEventListener('mousedown', keepPressFromBrowser, true);
    document.removeEventListener('dragstart', keepPictureInPlace, true);

    press = undefined;
    isHeld = false;
  };

  element.addEventListener('pointerdown', takeHold);

  return {
    take,
    cancel,
    abandon: letGo,
    destroy: () => {
      element.removeEventListener('pointerdown', takeHold);
      letGo();
    }
  };
}

/** An element's box from the top left corner of `origin`, or the window's. */
export function boxOf(
  element: Element,
  origin: { left: number; top: number } = { left: 0, top: 0 }
): Box {
  const { left, top, width, height } = element.getBoundingClientRect();

  return { left: left - origin.left, top: top - origin.top, width, height };
}

/**
 * The transform that draws an element laid out in `box` at `drawnAt`
 * instead, about its top left corner.
 */
export function transformFor(
  drawnAt: Box,
  box: Box,
  { scaleX, scaleY }: Scale = { scaleX: 1, scaleY: 1 }
) {
  const x = (drawnAt.left - box.left) / scaleX;
  const y = (drawnAt.top - box.top) / scaleY;
  const width = box.width ? drawnAt.width / box.width : 1;
  const height = box.height ? drawnAt.height / box.height : 1;

  return `translate(${x}px, ${y}px) scale(${width}, ${height})`;
}

/**
 * An element drawn where it was seen, gliding to where it is laid out: an
 * animation of its own rather than a transition, which would take the place
 * of any the page gives it. None where the two are alike.
 */
export function glide(
  element: HTMLElement,
  seenAt: Box,
  laidOutAt: Box,
  scale: Scale = { scaleX: 1, scaleY: 1 }
) {
  if (isAlike(seenAt, laidOutAt)) {
    return null;
  }

  return element.animate(
    [
      {
        transformOrigin: '0 0',
        transform: transformFor(seenAt, laidOutAt, scale)
      },
      { transformOrigin: '0 0', transform: 'none' }
    ],
    { duration: GLIDE_MS, easing: 'ease' }
  );
}

/**
 * Whether two boxes are within half a pixel of each other, which no one
 * would see.
 */
export function isAlike(one: Box, other: Box) {
  return (
    Math.abs(one.left - other.left) < 0.5 &&
    Math.abs(one.top - other.top) < 0.5 &&
    Math.abs(one.width - other.width) < 0.5 &&
    Math.abs(one.height - other.height) < 0.5
  );
}

/** The candidate nearest by `distanceOf`, the first of those as near. */
export function nearest<T>(
  candidates: T[],
  distanceOf: (candidate: T) => number
) {
  return candidates.reduce((best, each) =>
    distanceOf(each) < distanceOf(best) ? each : best
  );
}

/** How far `at` lies outside the span from `start` to `end`: 0 inside it. */
export function distanceFromSpan(at: number, start: number, end: number) {
  return Math.max(start - at, 0, at - end);
}
