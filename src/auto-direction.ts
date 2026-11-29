import { Extension } from '@tiptap/core';
import { DOMSerializer, type Fragment, type Node } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

const LETTER = /\p{L}/u;

// Unicode's blocks for the right-to-left scripts: Hebrew through Arabic
// Extended-A, their presentation forms, and the supplementary planes' ranges
// for the rest, Adlam and the old Semitic scripts among them.
const RIGHT_TO_LEFT =
  /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/u;

/**
 * A block written right to left in a body read left to right: a paragraph,
 * a list, a table, a figure's caption whose text starts in Arabic, Hebrew or
 * another right-to-left script. Such a block standing directly in the body is
 * written with `dir="auto"`, and what it holds inherits it, so an Arabic
 * list puts its bullets on the right and an Arabic table its first column.
 * Every other block is written with no `dir`, reading as the page does.
 *
 * Only the block standing in the body carries it: an element with
 * `dir="auto"` reads no text inside a child carrying its own `dir`, so a list
 * whose items carried one too would keep its bullets on the left. A `dir` a
 * paste brings is not read; the block's text decides it.
 *
 * The direction is written as the body is turned into HTML, and drawn in the
 * editor beside the text rather than kept in it.
 */
export const AutoDirection = Extension.create({
  name: 'autoDirection',

  onBeforeCreate() {
    const { schema } = this.editor;
    // Where ProseMirror, and Tiptap's getHTML through it, takes the schema's
    // serializer from.
    schema.cached['domSerializer'] = new AutoDirectionSerializer(
      DOMSerializer.nodesFromSchema(schema),
      DOMSerializer.marksFromSchema(schema)
    );
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: new PluginKey('autoDirection'),
        state: {
          init: (_config, state) => directions(state.doc),
          apply: (tr, decorations) =>
            tr.docChanged ? directions(tr.doc) : decorations
        },
        props: {
          decorations(state) {
            return this.getState(state);
          }
        }
      })
    ];
  }
});

class AutoDirectionSerializer extends DOMSerializer {
  override serializeFragment(
    fragment: Fragment,
    options: { document?: Document } = {},
    target?: HTMLElement | DocumentFragment
  ) {
    // A fragment serialized into a target is a node's content, not the body.
    if (target) {
      return super.serializeFragment(fragment, options, target);
    }

    const serialized = super.serializeFragment(fragment, options);
    const { childNodes } = serialized;

    // A block carries no marks, so each stands for one element at the top.
    if (childNodes.length === fragment.childCount) {
      fragment.forEach((node, _offset, index) => {
        const element = childNodes[index] as Element;

        if (element.nodeType === 1 && startsRightToLeft(node)) {
          element.setAttribute('dir', 'auto');
        }
      });
    }

    return serialized;
  }
}

function directions(doc: Node) {
  const decorations: Decoration[] = [];

  doc.forEach((node, offset) => {
    if (startsRightToLeft(node)) {
      decorations.push(
        Decoration.node(offset, offset + node.nodeSize, { dir: 'auto' })
      );
    }
  });

  return DecorationSet.create(doc, decorations);
}

/**
 * Whether a block's text starts in a right-to-left script, as a browser
 * judges an element whose `dir` is `auto`: by its first letter, digits and
 * punctuation passed over.
 */
function startsRightToLeft(node: Node) {
  const letter = firstLetter(node);
  return letter !== undefined && RIGHT_TO_LEFT.test(letter);
}

function firstLetter(node: Node): string | undefined {
  if (node.isLeaf) {
    const text = node.isText
      ? node.text
      : (node.type.spec.leafText?.(node) ?? '');
    return text?.match(LETTER)?.[0];
  }

  for (let index = 0; index < node.childCount; index++) {
    const letter = firstLetter(node.child(index));
    if (letter !== undefined) {
      return letter;
    }
  }

  return undefined;
}
