// Nothing the library exports names tiptap-footnotes' types, so the commands
// they add to Tiptap's reach a project typing its editor only through this.
/// <reference types="tiptap-footnotes" preserve="true" />
import { Extension, type AnyExtension } from '@tiptap/core';
import type { SubscriptExtensionOptions } from '@tiptap/extension-subscript';
import type { SuperscriptExtensionOptions } from '@tiptap/extension-superscript';
import { TableKit, type TableKitOptions } from '@tiptap/extension-table';
import TextAlign, { type TextAlignOptions } from '@tiptap/extension-text-align';
import {
  TextStyleKit,
  type TextStyleKitOptions
} from '@tiptap/extension-text-style';
import {
  CharacterCount,
  Placeholder,
  type CharacterCountOptions,
  type PlaceholderOptions
} from '@tiptap/extensions';
import StarterKit, { type StarterKitOptions } from '@tiptap/starter-kit';
import { FootnoteReference, Footnotes } from 'tiptap-footnotes';
import { AutoDirection } from './auto-direction.js';
import { BlockSpacing, type BlockSpacingOptions } from './block-spacing.js';
import { Color, type ColorOptions } from './color.js';
import { Document } from './document.js';
import { DragToPlace } from './drag-to-place.js';
import { FileCard, type FileCardOptions } from './file-card.js';
import { FileDrop, type FileDropOptions } from './file-drop.js';
import { Figure, type FigureOptions } from './figure.js';
import { FontSize, type FontSizeOptions } from './font-size.js';
import { Footnote } from './footnote.js';
import { Gallery, type GalleryOptions } from './gallery.js';
import { Highlight, type HighlightOptions } from './highlight.js';
import { Image, type ImageOptions } from './image.js';
import { LineHeight, type LineHeightOptions } from './line-height.js';
import { LinkCard, type LinkCardOptions } from './link-card.js';
import { MediaCard, type MediaCardOptions } from './media-card.js';
import { OfficePaste } from './office-paste/index.js';
import { PasteCleanup } from './paste-cleanup/index.js';
import { PlainSpaces } from './plain-spaces.js';
import { PlainTextPaste } from './plain-text-paste.js';
import { Subscript } from './subscript.js';
import { Superscript } from './superscript.js';
import { Table, type TableOptions } from './table.js';
import { TableCell, TableHeader } from './table-cell.js';
import { TextStyle } from './text-style.js';

type Part<Options> = Partial<Options> | false;

export interface TiptapEssentialsOptions {
  starterKit: Part<StarterKitOptions>;
  /** TableKit's options, its table, cell and header being the library's. */
  tableKit:
    | (Partial<Omit<TableKitOptions, 'table'>> & { table?: Part<TableOptions> })
    | false;
  /**
   * TextStyleKit's options, its text style, font size, colour and line height
   * being the library's.
   */
  textStyleKit:
    | (Partial<
        Omit<TextStyleKitOptions, 'fontSize' | 'color' | 'lineHeight'>
      > & {
        fontSize?: Part<FontSizeOptions>;
        color?: Part<ColorOptions>;
        lineHeight?: Part<LineHeightOptions>;
      })
    | false;
  highlight: Part<HighlightOptions>;
  blockSpacing: Part<BlockSpacingOptions>;
  textAlign: Part<TextAlignOptions>;
  superscript: Part<SuperscriptExtensionOptions>;
  subscript: Part<SubscriptExtensionOptions>;
  image: Part<ImageOptions>;
  /** The figure's options, its `host` the image's unless given. */
  figure: Part<FigureOptions>;
  /**
   * The gallery's options, its `host` the image's unless given. A gallery
   * goes only with the figure, which one left with a single image becomes.
   */
  gallery: Part<GalleryOptions>;
  /**
   * The link card's options, its `widths` the figure's and its `host` the
   * image's unless given.
   */
  linkCard: Part<LinkCardOptions>;
  /**
   * The file card's options, its `widths` the figure's and its `host` the
   * image's unless given.
   */
  fileCard: Part<FileCardOptions>;
  /** The media card's options, its `widths` the figure's unless given. */
  mediaCard: Part<MediaCardOptions>;
  /**
   * Figures, galleries and cards dragged into place, and moved up and down
   * from their menus and the keyboard: taken in only where any of them is.
   */
  dragToPlace: Record<string, never> | false;
  /**
   * tiptap-footnotes' notes, numbered and gathered at the document's end, each
   * linked to its reference where it is cited: the list, a note and a
   * reference go only together. A document of the site's own, StarterKit's
   * left out, has to end with the list, `footnotes?`, for them to stand.
   */
  footnotes: Record<string, never> | false;
  plainSpaces: Record<string, never> | false;
  /** The words an empty body shows. */
  placeholder: Part<PlaceholderOptions>;
  /**
   * The body's characters and words, its words counted as a reader sees
   * them, punctuation left out.
   */
  characterCount: Part<CharacterCountOptions>;
  autoDirection: Record<string, never> | false;
  officePaste: Record<string, never> | false;
  pasteCleanup: Record<string, never> | false;
  plainTextPaste: Record<string, never> | false;
  /**
   * Files dropped or pasted, handed to `onFiles`, its `host` the image's
   * unless given; nothing is taken until `onFiles` is.
   */
  fileDrop: Part<FileDropOptions>;
}

/**
 * Tiptap's kits and the library's own parts as one extension, each part
 * configured, or left out by `false`, through the option of its name.
 */
export const TiptapEssentials = Extension.create<TiptapEssentialsOptions>({
  name: 'tiptapEssentials',

  addOptions() {
    return {
      starterKit: {},
      tableKit: {},
      textStyleKit: {},
      textAlign: {
        types: ['heading', 'paragraph', 'figcaption', 'horizontalRule'],
        alignments: ['start', 'end', 'left', 'center', 'right', 'justify']
      },
      highlight: {},
      blockSpacing: {},
      superscript: {},
      subscript: {},
      image: {},
      figure: {},
      gallery: {},
      linkCard: {},
      fileCard: {},
      mediaCard: {},
      dragToPlace: {},
      footnotes: {},
      plainSpaces: {},
      placeholder: {},
      characterCount: {},
      autoDirection: {},
      officePaste: {},
      pasteCleanup: {},
      plainTextPaste: {},
      fileDrop: {}
    };
  },

  addExtensions() {
    const {
      starterKit,
      tableKit,
      textStyleKit,
      highlight,
      blockSpacing,
      textAlign,
      superscript,
      subscript,
      image,
      figure,
      gallery,
      linkCard,
      fileCard,
      mediaCard,
      dragToPlace,
      footnotes,
      plainSpaces,
      placeholder,
      characterCount,
      autoDirection,
      officePaste,
      pasteCleanup,
      plainTextPaste,
      fileDrop
    } = this.options;
    const extensions: AnyExtension[] = [];
    const holdsFigures =
      figure !== false ||
      linkCard !== false ||
      fileCard !== false ||
      mediaCard !== false;
    const holdsNotes = footnotes !== false;
    // A figure, a card or the notes need a document that holds them, which
    // StarterKit's does not.
    const ownsDocument =
      (holdsFigures || holdsNotes) &&
      starterKit !== false &&
      starterKit.document !== false;

    if (starterKit !== false) {
      extensions.push(
        StarterKit.configure(
          ownsDocument ? { ...starterKit, document: false } : starterKit
        )
      );
    }

    if (ownsDocument) {
      extensions.push(
        Document.configure({ topLevel: holdsFigures, footnotes: holdsNotes })
      );
    }

    if (tableKit !== false) {
      const {
        table = {},
        tableCell = {},
        tableHeader = {},
        ...rest
      } = tableKit;
      extensions.push(
        TableKit.configure({
          ...rest,
          table: false,
          tableCell: false,
          tableHeader: false
        })
      );
      if (table !== false) {
        extensions.push(Table.configure(table));
      }
      if (tableCell !== false) {
        extensions.push(TableCell.configure(tableCell));
      }
      if (tableHeader !== false) {
        extensions.push(TableHeader.configure(tableHeader));
      }
    }

    if (textStyleKit !== false) {
      const {
        fontSize = {},
        color = {},
        lineHeight = {},
        textStyle = {},
        ...rest
      } = textStyleKit;
      extensions.push(
        TextStyleKit.configure({
          ...rest,
          fontSize: false,
          color: false,
          lineHeight: false,
          textStyle: false
        })
      );
      if (textStyle !== false) {
        extensions.push(TextStyle.configure(textStyle));
      }
      if (fontSize !== false) {
        extensions.push(FontSize.configure(fontSize));
      }
      if (color !== false) {
        extensions.push(Color.configure(color));
      }
      if (lineHeight !== false) {
        extensions.push(LineHeight.configure(lineHeight));
      }
    }

    if (highlight !== false) {
      extensions.push(Highlight.configure(highlight));
    }

    if (blockSpacing !== false) {
      extensions.push(BlockSpacing.configure(blockSpacing));
    }

    if (textAlign !== false) {
      extensions.push(TextAlign.configure(textAlign));
    }

    if (superscript !== false) {
      extensions.push(Superscript.configure(superscript));
    }

    if (subscript !== false) {
      extensions.push(Subscript.configure(subscript));
    }

    if (image !== false) {
      extensions.push(Image.configure(image));
    }

    if (figure !== false) {
      extensions.push(
        Figure.configure({
          host: image === false ? null : (image.host ?? null),
          ...figure
        })
      );
    }

    if (figure !== false && gallery !== false) {
      extensions.push(
        Gallery.configure({
          host: image === false ? null : (image.host ?? null),
          ...gallery
        })
      );
    }

    if (linkCard !== false) {
      extensions.push(
        LinkCard.configure({
          host: image === false ? null : (image.host ?? null),
          ...(figure !== false && figure.widths && { widths: figure.widths }),
          ...linkCard
        })
      );
    }

    if (fileCard !== false) {
      extensions.push(
        FileCard.configure({
          host: image === false ? null : (image.host ?? null),
          ...(figure !== false && figure.widths && { widths: figure.widths }),
          ...fileCard
        })
      );
    }

    if (mediaCard !== false) {
      extensions.push(
        MediaCard.configure({
          ...(figure !== false && figure.widths && { widths: figure.widths }),
          ...mediaCard
        })
      );
    }

    if (holdsFigures && dragToPlace !== false) {
      extensions.push(DragToPlace);
    }

    if (holdsNotes) {
      extensions.push(Footnotes, Footnote, FootnoteReference);
    }

    if (plainSpaces !== false) {
      extensions.push(PlainSpaces);
    }

    if (placeholder !== false) {
      extensions.push(Placeholder.configure(placeholder));
    }

    if (characterCount !== false) {
      extensions.push(
        CharacterCount.configure({ wordCounter: countWords, ...characterCount })
      );
    }

    if (autoDirection !== false) {
      extensions.push(AutoDirection);
    }

    if (officePaste !== false) {
      extensions.push(OfficePaste);
    }

    if (pasteCleanup !== false) {
      extensions.push(PasteCleanup);
    }

    if (plainTextPaste !== false) {
      extensions.push(PlainTextPaste);
    }

    if (fileDrop !== false) {
      extensions.push(
        FileDrop.configure({
          host: image === false ? null : (image.host ?? null),
          ...fileDrop
        })
      );
    }

    return extensions;
  }
});

const words = new Intl.Segmenter(undefined, { granularity: 'word' });

// Words as a reader counts them, in any script: a dash or a stop standing
// alone is none, where CharacterCount's own counts whatever a space parts.
function countWords(text: string) {
  let count = 0;
  for (const segment of words.segment(text)) {
    if (segment.isWordLike) {
      count++;
    }
  }
  return count;
}
