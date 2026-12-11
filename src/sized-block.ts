import { ResizableNodeView, type Editor } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { NodeView } from '@tiptap/pm/view';
import { attributesAtWidth } from './layouts.js';

export interface SizedBlockViewOptions {
  node: ProseMirrorNode;
  editor: Editor;
  getPos: () => number | undefined;

  /** The block's class, which its box carries. */
  className: string;

  /** Each layout the block takes, drawn on its box as `tiptap-align-…`. */
  layouts: readonly string[];

  /** The layouts it is sized in by a share of its column. */
  sizedLayouts: readonly string[];

  /** The widths it may take, in percent of its column. */
  widths: number[];

  /** What the block draws, which its box holds. */
  element: HTMLElement;

  /** Where ProseMirror draws the block's content: none for a block of none. */
  contentElement?: HTMLElement;

  /**
   * Draws what the block draws again as its node changes, for a block whose
   * content ProseMirror does not draw.
   */
  redraw?: (node: ProseMirrorNode) => void;
}

/**
 * The node view of a block sized by a share of its column, a figure or a card:
 * what the block draws, inside a box that stands for the block in the editor,
 * carrying its class, its layout and its width as the page's block does, with
 * a handle on either side, Tiptap's `ResizableNodeView`'s. A drag is held
 * between the narrowest and the widest of the block's widths, and committed
 * at the nearest of them, one at a side sized to its column's whole width
 * moving to its centre (`attributesAtWidth`).
 */
export function sizedBlockView({
  node,
  editor,
  getPos,
  className,
  layouts,
  sizedLayouts,
  widths,
  element,
  contentElement,
  redraw
}: SizedBlockViewOptions): NodeView & {
  dom: HTMLElement;
  destroy: () => void;
} {
  let drawn = node;

  // Its classes are added and taken off one by one: ProseMirror draws the
  // block's selection and decorations as classes on its box too.
  const draw = (shown: ProseMirrorNode) => {
    const layout = shown.attrs['layout'] as string;
    const width = shown.attrs['width'] as number | null;
    const { classList, style } = resizable.container;
    classList.add(className);
    for (const each of layouts) {
      classList.toggle(`tiptap-align-${each}`, each === layout);
    }
    style.removeProperty('width');
    if (width && sizedLayouts.includes(layout)) {
      style.setProperty('--tiptap-width', `${width}%`);
    } else {
      style.removeProperty('--tiptap-width');
    }
  };

  // The width of the column the block stands in, which its share is of: none
  // where it stands in none, or in one drawn without a width.
  const columnWidth = () => {
    const column = resizable.container.parentElement;

    if (!column) {
      return null;
    }

    const style = getComputedStyle(column);
    const width =
      column.clientWidth -
      parseFloat(style.paddingLeft) -
      parseFloat(style.paddingRight);

    return width > 0 ? width : null;
  };
  const narrowest = Math.min(...widths);
  const widest = Math.max(...widths);

  const resizable = new ResizableNodeView({
    element,
    contentElement,
    node,
    editor,
    getPos,
    // Drawn on the box, which the text wraps, rather than on what it holds,
    // and held between the narrowest and the widest of the steps it is
    // committed at.
    onResize: (width) => {
      const column = columnWidth();
      const held =
        column === null
          ? width
          : Math.min(
              Math.max(width, (column * narrowest) / 100),
              (column * widest) / 100
            );

      element.style.removeProperty('width');
      element.style.removeProperty('height');
      resizable.container.style.width = `${held}px`;
    },
    onCommit: (width) => {
      const pos = getPos();
      const column = columnWidth();
      const layout = drawn.attrs['layout'] as string;

      if (
        pos === undefined ||
        column === null ||
        !sizedLayouts.includes(layout)
      ) {
        draw(drawn);
        return;
      }

      editor.view.dispatch(
        editor.state.tr.setNodeMarkup(pos, undefined, {
          ...drawn.attrs,
          ...attributesAtWidth(layout, (100 * width) / column, widths)
        })
      );
      draw(drawn);
    },
    onUpdate: (updated) => {
      drawn = updated;
      redraw?.(updated);
      draw(updated);
      return true;
    },
    options: { directions: ['left', 'right'] }
  });
  // Tiptap follows a finger dragging a handle but never hears it lift, so the
  // drag would run on until the next mouseup, which a phone sends only after
  // another tap. The finger lifting ends it as a mouseup does.
  const endFingerDrag = () => {
    document.removeEventListener('touchend', endFingerDrag);
    document.removeEventListener('touchcancel', endFingerDrag);
    document.dispatchEvent(new MouseEvent('mouseup'));
  };
  resizable.dom.addEventListener(
    'touchstart',
    (event) => {
      if (
        event.target instanceof Element &&
        event.target.closest('[data-resize-handle]')
      ) {
        document.addEventListener('touchend', endFingerDrag);
        document.addEventListener('touchcancel', endFingerDrag);
      }
    },
    { capture: true }
  );

  // It sizes what it is handed by a `width` attribute in pixels, which a
  // block holds as a share of its column.
  element.style.removeProperty('width');
  draw(node);

  return {
    dom: resizable.dom,
    contentDOM: resizable.contentDOM,
    update: (updated, decorations, innerDecorations) =>
      resizable.update(updated, decorations, innerDecorations),
    destroy: () => {
      document.removeEventListener('touchend', endFingerDrag);
      document.removeEventListener('touchcancel', endFingerDrag);
      resizable.destroy();
    },
    // A drag redraws the block's size and its handles' state as it goes,
    // which are none of the text's: taken as a change to the document, they
    // would redraw the block and end the drag.
    ignoreMutation: (mutation) =>
      mutation.type !== 'selection' &&
      (mutation.type === 'attributes' ||
        !contentElement?.contains(mutation.target))
  };
}
