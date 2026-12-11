import { Node, type CommandProps } from '@tiptap/core';
import {
  DOMSerializer,
  type DOMOutputSpec,
  type Node as ProseMirrorNode,
  type NodeType
} from '@tiptap/pm/model';
import {
  NodeSelection,
  Plugin,
  PluginKey,
  TextSelection,
  type Selection
} from '@tiptap/pm/state';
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
import {
  isFromHost,
  sourcesOf,
  type ImageAttributes,
  type PictureSource
} from './image.js';

/** The words a card's stylesheet draws at its foot, telling it is a link. */
export type LinkCardLabel = 'related' | 'read-more' | 'also-read';

const LABELS: readonly LinkCardLabel[] = ['related', 'read-more', 'also-read'];

// The class of a card leaving its page's picture out, which tells it apart
// from a card of a page without one.
const WITHOUT_IMAGE = 'tiptap-link-card-without-image';

/** A page of the site, as a card copies it. */
export interface SitePage {
  /** Its path from the site's root, `/articles/slug`, which the card links. */
  href: string;
  title: string;
  /** Its picture, at every width it is stored at, or none. */
  image: ImageAttributes | null;
  /** The moment its date names, as `<time datetime>` holds one, or none. */
  datetime: string | null;
  /** That day in words, as the page writes it. */
  date: string | null;
}

export interface LinkCardOptions {
  /**
   * Whether a URL names a page of the site's own that a card may link: a card
   * linking any other is read as a plain link.
   */
  isSitePage: (url: string) => boolean;

  /**
   * The page a URL names, as a card copies it, or none where no visitor can
   * read it. Given, a link pasted alone on its line, its text its own URL,
   * becomes a card once its page is read.
   */
  sitePage: ((url: string) => Promise<SitePage | null>) | null;

  /**
   * The widths a card may take, in percent of its column, as a figure's: one
   * at 100 writes no width, taking its column's, and stands at its centre.
   */
  widths: number[];

  /** Where a card made of a link stands. */
  initialLayout: CardLayout;

  /**
   * The share of its column a card made of a link takes, in percent, held to
   * the nearest of the `widths`.
   */
  initialWidth: number;

  /** Where the site's images are served from, as the image's `host`. */
  host: string | null;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    linkCard: {
      /**
       * Turns the link holding the cursor into a card of the page it names:
       * one alone on its line, its text its own URL, a page `isSitePage`
       * takes. The card stands at the `initialLayout` and `initialWidth`.
       */
      setLinkCard: (page: SitePage) => ReturnType;
      /** Turns the card selected back into a link, `url` its text and its URL. */
      unsetLinkCard: (url: string) => ReturnType;
      /**
       * Sets the layout of the card selected. One as wide as its column set
       * to one side, or outset, is narrowed to half of it.
       */
      setLinkCardLayout: (layout: CardLayout) => ReturnType;
      /**
       * Sizes the card selected at the step of its `widths` nearest
       * `width`. One at one side sized to its column's whole width moves to
       * its centre.
       */
      setLinkCardWidth: (width: number) => ReturnType;
      setLinkCardLabel: (label: LinkCardLabel) => ReturnType;
      /**
       * Copies the card's page again, its title, picture and date, a
       * picture the card leaves out staying out.
       */
      refreshLinkCard: (page: SitePage) => ReturnType;
      /** Leaves the picture of the card selected out. */
      hideLinkCardImage: () => ReturnType;
      /**
       * Copies the card's page again, its picture shown, where the card
       * selected leaves it out: a page without one any more leaves the card
       * without one.
       */
      showLinkCardImage: (page: SitePage) => ReturnType;
      deleteLinkCard: () => ReturnType;
    };
  }
}

// What the paste plugin waits on: the line a pasted link stands alone on, and
// the URL whose page is being read, numbered so that a read answering after
// another paste is told apart.
interface PastedLink {
  id: number;
  pos: number;
  href: string;
}

const pastedLinkKey = new PluginKey<PastedLink | null>('linkCardFromPaste');

/**
 * A card for a link to one of the site's own pages: one link whose text is
 * the page's title and its date, its picture beside or above them, which the
 * page's stylesheet labels at its foot. It copies its page as it goes in,
 * rather than reading it as the body is drawn, so it stands at the body's
 * level alone, in the `topLevel` group the document names, as a figure does.
 *
 * Its layout is a class, `tiptap-align-outset-right`, as a figure's is, its
 * width a share of its column, `--tiptap-width: 33%`, and its label a class
 * of its own, `tiptap-link-card-label-read-more`, Related writing none. A
 * card can leave its page's picture out, written without it under a class
 * saying so, `tiptap-link-card-without-image`.
 */
export const LinkCard = Node.create<LinkCardOptions>({
  name: 'linkCard',

  group: 'topLevel',

  atom: true,

  // A card is read as its title, as a reader reads it: its direction is
  // taken from it (AutoDirection), and its text copied.
  renderText({ node }) {
    return String(node.attrs['title'] ?? '');
  },

  addOptions() {
    return {
      isSitePage: () => false,
      sitePage: null,
      widths: [25, 33, 50, 66, 75, 100],
      initialLayout: 'wide-left',
      initialWidth: 33,
      host: null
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
    const { widths, host } = this.options;

    return {
      href: {
        default: '',
        parseHTML: (element) => element.getAttribute('href') ?? '',
        rendered: false
      },
      title: {
        default: '',
        parseHTML: (element) => titleOf(element),
        rendered: false
      },
      image: {
        default: null,
        parseHTML: (element) =>
          element.classList.contains(WITHOUT_IMAGE)
            ? null
            : imageOf(element, host),
        rendered: false
      },
      showsImage: {
        default: true,
        parseHTML: (element) => !element.classList.contains(WITHOUT_IMAGE),
        rendered: false
      },
      datetime: {
        default: null,
        parseHTML: (element) =>
          element.querySelector(':scope > time')?.getAttribute('datetime') ??
          null,
        rendered: false
      },
      date: {
        default: null,
        parseHTML: (element) =>
          element.querySelector(':scope > time')?.textContent ?? null,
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
      },
      label: {
        default: 'related',
        parseHTML: (element) => labelOf(element),
        rendered: false
      }
    };
  },

  parseHTML() {
    return [
      {
        tag: 'a.tiptap-link-card',
        // Ahead of the link's own rule, which reads any `a`: a card linking
        // anything but a page of the site's is left to it.
        priority: 60,
        getAttrs: (element) => {
          const href = element.getAttribute('href');

          return href && this.options.isSitePage(href) && titleOf(element)
            ? null
            : false;
        }
      }
    ];
  },

  renderHTML({ node }) {
    return cardSpec(node);
  },

  // The card as the page draws it, inside a box its layout, its width and its
  // handles are drawn on: out of the editor's tab order, which would otherwise
  // reach its link before the menu beside the text, and opening nothing on a
  // click, which would leave the editor for the page.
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
        className: 'tiptap-link-card',
        element,
        redraw: drawCard
      });
    };
  },

  addCommands() {
    const { options } = this;
    const { widths } = options;
    const change =
      (attributes: (card: ProseMirrorNode) => Record<string, unknown> | null) =>
      ({ tr, dispatch }: CommandProps) => {
        const card = linkCardAt(tr.selection);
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
      setLinkCard:
        (page) =>
        ({ tr, dispatch }) => {
          const link = linkAloneAt(tr.selection);

          if (
            !link ||
            !this.options.isSitePage(link.href) ||
            !samePath(link.href, page.href)
          ) {
            return false;
          }

          if (dispatch) {
            tr.replaceWith(
              link.pos,
              link.pos + link.node.nodeSize,
              cardOf(this.type, page, options)
            );
            tr.setSelection(NodeSelection.create(tr.doc, link.pos));
          }

          return true;
        },

      unsetLinkCard:
        (url) =>
        ({ tr, dispatch }) => {
          const card = linkCardAt(tr.selection);
          const { schema } = tr.doc.type;
          const paragraph = schema.nodes['paragraph'];
          const link = schema.marks['link'];

          if (!card || !paragraph || !url) {
            return false;
          }

          if (dispatch) {
            const text = schema.text(
              url,
              link ? [link.create({ href: url })] : []
            );

            tr.replaceWith(
              card.pos,
              card.pos + card.node.nodeSize,
              paragraph.create(null, text)
            );
            tr.setSelection(
              TextSelection.create(tr.doc, card.pos + 1 + url.length)
            );
          }

          return true;
        },

      setLinkCardLayout: (layout) =>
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

      setLinkCardWidth: (width) =>
        change((card) =>
          attributesAtWidth(card.attrs['layout'] as CardLayout, width, widths)
        ),

      setLinkCardLabel: (label) =>
        change(() => (LABELS.includes(label) ? { label } : null)),

      refreshLinkCard: (page) =>
        change((card) =>
          samePath(card.attrs['href'] as string, page.href)
            ? copiedPage(card, page)
            : null
        ),

      hideLinkCardImage: () =>
        change((card) =>
          card.attrs['image'] ? { image: null, showsImage: false } : null
        ),

      showLinkCardImage: (page) =>
        change((card) =>
          !card.attrs['showsImage'] &&
          samePath(card.attrs['href'] as string, page.href)
            ? { ...pageAttributes(page), showsImage: true }
            : null
        ),

      deleteLinkCard:
        () =>
        ({ tr, dispatch }) => {
          const card = linkCardAt(tr.selection);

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
    const { options, type } = this;
    const { isSitePage, sitePage } = options;

    // A card of another site's page is pasted as a plain link: its classes,
    // its layout among them, and its width go, which the link would keep.
    // The pasted HTML is read into a document of its own, in which a pasted
    // image neither loads nor runs its `onerror`.
    const refusedCards = new Plugin({
      key: new PluginKey('linkCardRefused'),
      props: {
        transformPastedHTML(html) {
          if (!html.includes('tiptap-link-card')) {
            return html;
          }

          const pasted = new DOMParser().parseFromString(html, 'text/html');
          const refused = Array.from(
            pasted.querySelectorAll<HTMLElement>('a.tiptap-link-card')
          ).filter((card) => !isSitePage(card.getAttribute('href') ?? ''));

          if (refused.length === 0) {
            return html;
          }

          for (const card of refused) {
            card.removeAttribute('class');
            card.removeAttribute('style');
            card
              .querySelectorAll('[class^="tiptap-link-card"]')
              .forEach((part) => part.removeAttribute('class'));
          }

          return pasted.body.innerHTML;
        }
      }
    });

    if (sitePage === null) {
      return [refusedCards];
    }

    let pastes = 0;

    return [
      refusedCards,
      new Plugin<PastedLink | null>({
        key: pastedLinkKey,

        state: {
          init: () => null,
          apply: (tr, pasted) => {
            const meta = tr.getMeta(pastedLinkKey) as
              | PastedLink
              | 'done'
              | undefined;

            if (meta !== undefined) {
              return meta === 'done' ? null : meta;
            }

            if (!pasted || !tr.docChanged) {
              return pasted;
            }

            const mapped = tr.mapping.mapResult(pasted.pos, 1);
            return mapped.deleted ? null : { ...pasted, pos: mapped.pos };
          }
        },

        // The link is made from the pasted text after the paste itself, by
        // the link's paste rule, so the line is read once both are in.
        appendTransaction: (transactions, _old, state) => {
          if (!transactions.some((tr) => tr.getMeta('uiEvent') === 'paste')) {
            return null;
          }

          const link = linkAloneAt(state.selection);

          if (!link || !isSitePage(link.href)) {
            return null;
          }

          pastes += 1;
          return state.tr.setMeta(pastedLinkKey, {
            id: pastes,
            pos: link.pos,
            href: link.href
          });
        },

        view: () => {
          let asked = 0;

          return {
            update: (view) => {
              const pasted = pastedLinkKey.getState(view.state);

              if (!pasted || pasted.id === asked) {
                return;
              }

              asked = pasted.id;
              void sitePage(pasted.href).then((page) => {
                if (view.isDestroyed) {
                  return;
                }

                const now = pastedLinkKey.getState(view.state);
                const line = now && view.state.doc.nodeAt(now.pos);
                const tr = view.state.tr.setMeta(pastedLinkKey, 'done');

                // The line as it was pasted, its page one a visitor reads.
                if (
                  page &&
                  now?.id === pasted.id &&
                  line &&
                  bareLinkIn(line) === pasted.href &&
                  samePath(pasted.href, page.href)
                ) {
                  tr.replaceWith(
                    now.pos,
                    now.pos + line.nodeSize,
                    cardOf(type, page, options)
                  );
                  tr.setSelection(NodeSelection.create(tr.doc, now.pos));
                }

                view.dispatch(tr);
              });
            }
          };
        }
      })
    ];
  }
});

// The card selected.
function linkCardAt(selection: Selection) {
  return selection instanceof NodeSelection &&
    selection.node.type.name === 'linkCard'
    ? { pos: selection.from, node: selection.node }
    : null;
}

// The URL of the link a line holds alone, its text its own URL, as a pasted
// one is: the one link a card can be made of. None for a line of anything
// else, a link wrapping words among them.
function bareLinkIn(line: ProseMirrorNode) {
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
  return hrefs.size === 1 && typeof href === 'string' && line.textContent === href
    ? href
    : null;
}

// The line holding the cursor at the body's level, where it holds a link
// alone, its text its own URL.
function linkAloneAt(selection: Selection) {
  const { $from, empty } = selection;

  if (!empty || $from.depth !== 1) {
    return null;
  }

  const line = $from.parent;
  const href = bareLinkIn(line);

  return href === null ? null : { pos: $from.before(1), node: line, href };
}

// The path a URL names, read as a browser reads it whatever its origin: none
// for one that will not parse.
function pathOf(url: string) {
  try {
    return new URL(url, 'https://site.invalid').pathname;
  } catch {
    return null;
  }
}

// Whether two URLs name one page of the site, the one a path from its root.
function samePath(url: string, path: string) {
  const named = pathOf(url);

  return named !== null && named === pathOf(path);
}

// A card of a page as it goes in: at the initial layout and width, its label
// Related.
function cardOf(type: NodeType, page: SitePage, options: LinkCardOptions) {
  const { initialLayout, initialWidth, widths } = options;

  return type.create({
    ...pageAttributes(page),
    ...attributesAtWidth(initialLayout, initialWidth, widths),
    label: 'related'
  });
}

// A card's page copied again, its picture staying out where the card leaves
// it out, and shown once the page has none to leave out.
function copiedPage(card: ProseMirrorNode, page: SitePage) {
  const copied = pageAttributes(page);

  return card.attrs['showsImage'] || !copied.image
    ? { ...copied, showsImage: true }
    : { ...copied, image: null };
}

function pageAttributes({ href, title, image, datetime, date }: SitePage) {
  return {
    href: pathOf(href) ?? href,
    title,
    image: image && { ...image, alt: '' },
    datetime,
    date: datetime ? date : null
  };
}

function titleOf(element: HTMLElement) {
  return (
    element.querySelector(':scope > .tiptap-link-card-title')?.textContent ?? ''
  );
}

function labelOf(element: HTMLElement): LinkCardLabel {
  return (
    LABELS.find((label) =>
      element.classList.contains(`tiptap-link-card-label-${label}`)
    ) ?? 'related'
  );
}

// The card's picture, read only from the host: one from anywhere else is
// left out, the card drawn without it.
function imageOf(card: HTMLElement, host: string | null): ImageAttributes | null {
  const picture = card.querySelector<HTMLElement>(':scope > picture');
  const img = picture
    ? picture.querySelector<HTMLElement>('img')
    : card.querySelector<HTMLElement>(':scope > img');
  const src = img?.getAttribute('src');

  if (!img || !src || !isFromHost(picture ?? img, host)) {
    return null;
  }

  const size = (name: string) => {
    const value = Number(img.getAttribute(name));
    return Number.isInteger(value) && value > 0 ? value : null;
  };

  return {
    src,
    alt: '',
    width: size('width'),
    height: size('height'),
    srcset: img.getAttribute('srcset'),
    sizes: img.getAttribute('sizes'),
    loading: img.getAttribute('loading'),
    sources: picture ? sourcesOf(picture) : []
  };
}

// The card as a body writes it, or, not `placed`, without its layout and
// width, which the editor draws on the box holding it.
function cardSpec(
  node: ProseMirrorNode,
  { placed = true } = {}
): DOMOutputSpec {
  const {
    href,
    title,
    image,
    showsImage,
    datetime,
    date,
    layout,
    width,
    label
  } = node.attrs as {
    href: string;
    title: string;
    image: ImageAttributes | null;
    showsImage: boolean;
    datetime: string | null;
    date: string | null;
    layout: CardLayout;
    width: number | null;
    label: LinkCardLabel;
  };
  const classes = [
    'tiptap-link-card',
    ...(placed ? [`tiptap-align-${layout}`] : []),
    ...(label === 'related' ? [] : [`tiptap-link-card-label-${label}`]),
    ...(showsImage ? [] : [WITHOUT_IMAGE])
  ];

  return [
    'a',
    {
      class: classes.join(' '),
      href,
      style: placed && width ? `--tiptap-width: ${width}%;` : null
    },
    ...(image ? [pictureSpec(image)] : []),
    ['span', { class: 'tiptap-link-card-title' }, title],
    ...(datetime ? [['time', { datetime }, date ?? ''] as DOMOutputSpec] : [])
  ];
}

function pictureSpec(image: ImageAttributes): DOMOutputSpec {
  const { src, width, height, srcset, sizes, loading } = image;
  const sources: PictureSource[] = image.sources ?? [];

  return [
    'picture',
    {},
    ...sources.map(
      ({ type, srcset: offered }): DOMOutputSpec => [
        'source',
        { type, srcset: offered, sizes }
      ]
    ),
    ['img', { src, alt: '', width, height, srcset, sizes, loading }]
  ];
}
