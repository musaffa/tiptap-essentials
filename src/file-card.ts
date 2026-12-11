import { Node, type CommandProps } from '@tiptap/core';
import {
  DOMSerializer,
  type DOMOutputSpec,
  type Node as ProseMirrorNode
} from '@tiptap/pm/model';
import {
  NodeSelection,
  Plugin,
  PluginKey,
  TextSelection,
  type Selection
} from '@tiptap/pm/state';
import { placeAfter } from './figure.js';
import {
  attributesAtWidth,
  CARD_LAYOUTS,
  cardLayoutOf,
  placementInSchema,
  shareOf,
  widthAtLayout,
  type CardLayout
} from './layouts.js';
import { sizedBlockView } from './sized-block.js';

/** The program a file is drawn as by its card's icon. */
export type FileKind = 'pdf' | 'word' | 'excel' | 'powerpoint';

const KINDS: readonly FileKind[] = ['pdf', 'word', 'excel', 'powerpoint'];

/** A file of the site's, as a card copies it. */
export interface FileAttributes {
  /** Its URL, on the host the card's `host` names. */
  href: string;
  name: string;
  /** Its type and size in words, as `PDF · 1.2 MB`. */
  details: string;
  /** None for a file no program's icon draws. */
  kind: FileKind | null;
}

export interface FileCardOptions {
  /**
   * Where the site's files are served from, as the image's `host`: a card
   * linking anywhere else is read as a plain link.
   */
  host: string | null;

  /**
   * The widths a card may take, in percent of its column, as a figure's: one
   * at 100 writes no width, taking its column's, and stands at its centre.
   */
  widths: number[];

  /** Where a card put in stands. */
  initialLayout: CardLayout;

  /**
   * The share of its column a card put in takes, in percent, held to the
   * nearest of the `widths`.
   */
  initialWidth: number;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    fileCard: {
      /**
       * Puts a card of the file in at the cursor, as a figure goes in: after
       * a block or cells selected, and after the table, list or quote holding
       * the cursor. It stands at the `initialLayout` and `initialWidth`.
       */
      insertFileCard: (file: FileAttributes) => ReturnType;
      /**
       * Turns the link holding the cursor, alone on its line whatever its
       * words, into the card of the file it links.
       */
      setFileCard: (file: FileAttributes) => ReturnType;
      /**
       * Turns the card selected into a line holding the link of its name,
       * opening in a new tab as the card did.
       */
      unsetFileCard: () => ReturnType;
      /**
       * Sets the layout of the card selected. One as wide as its column set
       * to one side, or outset, is narrowed to half of it.
       */
      setFileCardLayout: (layout: CardLayout) => ReturnType;
      /**
       * Sizes the card selected at the step of its `widths` nearest `width`.
       * One at one side sized to its column's whole width moves to its
       * centre.
       */
      setFileCardWidth: (width: number) => ReturnType;
      /**
       * Copies the file of the card selected again, its URL among it, the
       * card keeping its place: a file put in its record in place of the
       * card's takes its place on the card too.
       */
      refreshFileCard: (file: FileAttributes) => ReturnType;
      deleteFileCard: () => ReturnType;
    };
  }
}

// What a screen reader is told after a card's name and its type and size; the
// page's stylesheet hides it, and draws an arrow out of a box in its place.
const NEW_TAB = '(opens in a new tab)';

/**
 * A card for one of the site's files: one link, opening the file in a new
 * tab, whose text is the file's name, its type and size, and words saying it
 * opens a new tab. The page's stylesheet draws its kind's icon by the class
 * naming it, `tiptap-file-card-pdf`, none for a file of any other kind. It
 * copies its file as it goes in, so it stands at the body's level alone, in
 * the `topLevel` group the document names, and takes a link card's layouts
 * and widths, as classes and `--tiptap-width: 50%`.
 */
export const FileCard = Node.create<FileCardOptions>({
  name: 'fileCard',

  group: 'topLevel',

  atom: true,

  // A card is read as its name, as a reader reads it: its direction is taken
  // from it (AutoDirection), and its text copied.
  renderText({ node }) {
    return String(node.attrs['name'] ?? '');
  },

  addOptions() {
    return {
      host: null,
      widths: [25, 33, 50, 66, 75, 100],
      initialLayout: 'center',
      initialWidth: 50
    };
  },

  placement() {
    return {
      layouts: CARD_LAYOUTS,
      sizedLayouts: CARD_LAYOUTS,
      widths: this.options.widths
    };
  },

  extendNodeSchema: placementInSchema,

  addAttributes() {
    const { widths } = this.options;

    return {
      href: {
        default: '',
        parseHTML: (element) => element.getAttribute('href') ?? '',
        rendered: false
      },
      name: {
        default: '',
        parseHTML: (element) => partOf(element, 'name'),
        rendered: false
      },
      details: {
        default: '',
        parseHTML: (element) => partOf(element, 'details'),
        rendered: false
      },
      kind: {
        default: null,
        parseHTML: (element) => kindOf(element),
        rendered: false
      },
      layout: {
        default: 'center',
        parseHTML: (element) => cardLayoutOf(element),
        rendered: false
      },
      width: {
        default: null,
        parseHTML: (element) => shareOf(element, widths),
        rendered: false
      }
    };
  },

  parseHTML() {
    return [
      {
        tag: 'a.tiptap-file-card',
        // Ahead of the link's own rule, which reads any `a`: a card linking
        // anywhere but the host is left to it.
        priority: 60,
        getAttrs: (element) =>
          isOnHost(element.getAttribute('href'), this.options.host) &&
          partOf(element, 'name')
            ? null
            : false
      }
    ];
  },

  renderHTML({ node }) {
    return cardSpec(node);
  },

  // The card as the page draws it, inside a box its layout, its width and its
  // handles are drawn on: out of the editor's tab order, which would otherwise
  // reach its link before the menu beside the text, and opening nothing on a
  // click, which would open the file over the editor.
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const element = document.createElement('div');
      const drawCard = (shown: ProseMirrorNode) => {
        const card = DOMSerializer.renderSpec(
          document,
          cardSpec(shown, { placed: false })
        ).dom as HTMLElement;
        card.tabIndex = -1;
        card.draggable = false;
        card.addEventListener('click', (event) => event.preventDefault());
        card.addEventListener('dragstart', (event) => event.preventDefault());
        element.replaceChildren(card);
      };
      drawCard(node);

      return sizedBlockView({
        node,
        editor,
        getPos,
        className: 'tiptap-file-card',
        element,
        redraw: drawCard
      });
    };
  },

  addCommands() {
    const { options } = this;
    const { host, widths } = options;
    const change =
      (attributes: (card: ProseMirrorNode) => Record<string, unknown> | null) =>
      ({ tr, dispatch }: CommandProps) => {
        const card = fileCardAt(tr.selection);
        const changed = card && attributes(card.node);

        if (!card || !changed) {
          return false;
        }

        if (dispatch) {
          tr.setNodeMarkup(card.pos, undefined, {
            ...card.node.attrs,
            ...changed
          });
        }

        return true;
      };

    return {
      insertFileCard:
        (file) =>
        ({ tr, commands }) => {
          if (!isOnHost(file.href, host)) {
            return false;
          }

          const card = { type: this.name, attrs: cardAttributes(file, options) };
          const at = placeAfter(tr.selection);

          return at === null
            ? commands.insertContent(card)
            : commands.insertContentAt(at, card);
        },

      setFileCard:
        (file) =>
        ({ tr, dispatch }) => {
          const link = linkAloneAt(tr.selection);

          if (!link || link.href !== file.href || !isOnHost(file.href, host)) {
            return false;
          }

          if (dispatch) {
            tr.replaceWith(
              link.pos,
              link.pos + link.node.nodeSize,
              this.type.create(cardAttributes(file, options))
            );
            tr.setSelection(NodeSelection.create(tr.doc, link.pos));
          }

          return true;
        },

      unsetFileCard:
        () =>
        ({ tr, dispatch }) => {
          const card = fileCardAt(tr.selection);
          const { schema } = tr.doc.type;
          const paragraph = schema.nodes['paragraph'];
          const link = schema.marks['link'];
          const name = String(card?.node.attrs['name'] ?? '');

          if (!card || !paragraph || !link || !name) {
            return false;
          }

          if (dispatch) {
            const text = schema.text(name, [
              link.create({ href: card.node.attrs['href'], target: '_blank' })
            ]);

            tr.replaceWith(
              card.pos,
              card.pos + card.node.nodeSize,
              paragraph.create(null, text)
            );
            tr.setSelection(
              TextSelection.create(tr.doc, card.pos + 1 + name.length)
            );
          }

          return true;
        },

      setFileCardLayout: (layout) =>
        change((card) =>
          CARD_LAYOUTS.includes(layout)
            ? {
                layout,
                width: widthAtLayout(
                  layout,
                  card.attrs['width'] as number | null,
                  widths
                )
              }
            : null
        ),

      setFileCardWidth: (width) =>
        change((card) =>
          attributesAtWidth(card.attrs['layout'] as CardLayout, width, widths)
        ),

      refreshFileCard: (file) =>
        change(() => (isOnHost(file.href, host) ? fileAttributes(file) : null)),

      deleteFileCard:
        () =>
        ({ tr, dispatch }) => {
          const card = fileCardAt(tr.selection);

          if (!card) {
            return false;
          }

          if (dispatch) {
            tr.delete(card.pos, card.pos + card.node.nodeSize);
            tr.scrollIntoView();
          }

          return true;
        }
    };
  },

  addProseMirrorPlugins() {
    const { host } = this.options;

    // A card of a file on another host is pasted as the plain link of its
    // name: its classes, its layout among them, its width, and its type and
    // size go. The pasted HTML is read into a document of its own, in which a
    // pasted image neither loads nor runs its `onerror`.
    return [
      new Plugin({
        key: new PluginKey('fileCardRefused'),
        props: {
          transformPastedHTML(html) {
            if (!html.includes('tiptap-file-card')) {
              return html;
            }

            const pasted = new DOMParser().parseFromString(html, 'text/html');
            const refused = Array.from(
              pasted.querySelectorAll<HTMLElement>('a.tiptap-file-card')
            ).filter((card) => !isOnHost(card.getAttribute('href'), host));

            if (refused.length === 0) {
              return html;
            }

            for (const card of refused) {
              card.removeAttribute('class');
              card.removeAttribute('style');
              card
                .querySelectorAll(
                  ':scope > .tiptap-file-card-details, :scope > .tiptap-file-card-new-tab'
                )
                .forEach((part) => part.remove());
              card
                .querySelectorAll('[class^="tiptap-file-card"]')
                .forEach((part) => part.removeAttribute('class'));
            }

            return pasted.body.innerHTML;
          }
        }
      })
    ];
  }
});

// Whether a URL is one of the host's, as an image's is held to it, or with no
// host named any a browser fetches: never one it runs, as `javascript:` is.
function isOnHost(url: string | null, host: string | null) {
  return (
    url !== null &&
    isWebAddress(url) &&
    (host === null || url.startsWith(`${host}/`))
  );
}

// Whether a URL is one a browser fetches over the web, a path among them,
// rather than one it runs or reads in place, as `javascript:` and `data:`.
function isWebAddress(url: string) {
  try {
    return ['http:', 'https:'].includes(
      new URL(url, 'https://site.invalid').protocol
    );
  } catch {
    return false;
  }
}

function fileCardAt(selection: Selection) {
  return selection instanceof NodeSelection &&
    selection.node.type.name === 'fileCard'
    ? { pos: selection.from, node: selection.node }
    : null;
}

// The URL of the one link a line holds alone, whatever its words: none for a
// line holding anything beside it.
function soleLinkIn(line: ProseMirrorNode) {
  if (line.type.name !== 'paragraph' || line.childCount === 0) {
    return null;
  }

  const hrefs = new Set<unknown>();
  line.forEach((child) => {
    hrefs.add(
      child.marks.find((mark) => mark.type.name === 'link')?.attrs['href'] ??
        null
    );
  });

  const [href] = hrefs;
  return hrefs.size === 1 && typeof href === 'string' ? href : null;
}

// The line holding the cursor at the body's level, where it holds a link
// alone.
function linkAloneAt(selection: Selection) {
  const { $from, empty } = selection;

  if (!empty || $from.depth !== 1) {
    return null;
  }

  const line = $from.parent;
  const href = soleLinkIn(line);

  return href === null ? null : { pos: $from.before(1), node: line, href };
}

// A card of a file as it goes in, at the initial layout and width.
function cardAttributes(file: FileAttributes, options: FileCardOptions) {
  const { initialLayout, initialWidth, widths } = options;

  return {
    ...fileAttributes(file),
    ...attributesAtWidth(initialLayout, initialWidth, widths)
  };
}

function fileAttributes({ href, name, details, kind }: FileAttributes) {
  return {
    href,
    name,
    details,
    kind: kind && KINDS.includes(kind) ? kind : null
  };
}

function partOf(card: HTMLElement, part: 'name' | 'details') {
  return (
    card.querySelector(`:scope > .tiptap-file-card-${part}`)?.textContent ?? ''
  );
}

function kindOf(card: HTMLElement): FileKind | null {
  return (
    KINDS.find((kind) => card.classList.contains(`tiptap-file-card-${kind}`)) ??
    null
  );
}

// The card as a body writes it, or, not `placed`, without its layout and
// width, which the editor draws on the box holding it.
function cardSpec(
  node: ProseMirrorNode,
  { placed = true } = {}
): DOMOutputSpec {
  const { href, name, details, kind, layout, width } = node.attrs as {
    href: string;
    name: string;
    details: string;
    kind: FileKind | null;
    layout: CardLayout;
    width: number | null;
  };
  const classes = [
    'tiptap-file-card',
    ...(kind ? [`tiptap-file-card-${kind}`] : []),
    ...(placed ? [`tiptap-align-${layout}`] : [])
  ];

  // `rel` last, where the API puts the `noopener` it gives a link opening a
  // new tab, so a card comes back from it as it went in.
  return [
    'a',
    {
      class: classes.join(' '),
      // A card given attributes directly, as content in JSON, is held to the
      // same addresses as one read from a body.
      href: isWebAddress(href) ? href : null,
      target: '_blank',
      style: placed && width ? `--tiptap-width: ${width}%;` : null,
      rel: 'noopener'
    },
    ['span', { class: 'tiptap-file-card-name' }, name],
    ['span', { class: 'tiptap-file-card-details' }, details],
    ['span', { class: 'tiptap-file-card-new-tab' }, NEW_TAB]
  ];
}
