import { Extension } from '@tiptap/core';
import {
  DOMParser as ProseMirrorDOMParser,
  Fragment,
  Slice,
  type Mark,
  type Node,
  type ResolvedPos,
  type Schema
} from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { Marked } from 'marked';
import markedFootnote from 'marked-footnote';

const NO_BREAK_SPACE = '\u{a0}';

// What marks text as Markdown rather than prose that happens to hold an
// asterisk: a heading, a list item, a quote, a fence, a table's divider row
// under a row, or a note cited and given. "*.txt and *.md" is none of them.
const MARKDOWN = [
  /^ {0,3}(?:#{1,6}[ \t]|[-*+][ \t]|\d{1,9}[.)][ \t]|>)/m,
  /^ {0,3}(?:```|~~~)/m,
  /\|.*\n[ \t]*\|?[ \t]*:?-{3,}:?[ \t]*(?:\|[ \t]*:?-{3,}:?[ \t]*)*\|?[ \t]*$/m
];
const NOTE_CITED = /\[\^[^\]\s]+\](?!:)/;
const NOTE_GIVEN = /^ {0,3}\[\^[^\]\s]+\]:/m;

/**
 * Pasted plain text — a Markdown file, an answer taken by ChatGPT's or
 * Claude's Copy, the lines of a PDF — read as the body's own blocks.
 *
 * Text that looks like Markdown becomes headings, lists, quotes, tables,
 * dividers, links and notes, pasted as HTML is, so every rule a pasted page
 * meets applies to it too; its notes join the body's notes. Any other text
 * keeps its paragraphs: a blank line parts them, and a single line ends in a
 * line break. Text pasted as plain text on purpose, with Shift held, is never
 * read as Markdown.
 */
export const PlainTextPaste = Extension.create({
  name: 'plainTextPaste',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('plainTextPaste'),
        props: {
          clipboardTextParser(text, $context, plain, view) {
            return !plain && looksLikeMarkdown(text)
              ? markdown(text, $context, view)
              : paragraphs(text, $context.marks(), view.state.schema);
          }
        }
      })
    ];
  }
});

function looksLikeMarkdown(text: string) {
  return (
    MARKDOWN.some((mark) => mark.test(text)) ||
    (NOTE_CITED.test(text) && NOTE_GIVEN.test(text))
  );
}

function markdown(text: string, $context: ResolvedPos, view: EditorView) {
  // A parser of its own each time: marked-footnote counts a text's notes in
  // the parser it is given.
  const rendered = new Marked({ gfm: true, breaks: false }, markedFootnote())
    .parse(text, { async: false });
  // Read into a document of its own: in one the page's document made, an
  // image the Markdown holds would load, and run its `onerror`.
  const read = new DOMParser().parseFromString(rendered, 'text/html');

  asBodyNotes(read);
  if (view.state.schema.nodes['codeBlock']) {
    // marked ends a block's code with the newline closing its last line,
    // which a code block would draw as an empty line after it.
    for (const code of Array.from(read.querySelectorAll('pre > code'))) {
      code.textContent = (code.textContent ?? '').replace(/\n$/, '');
    }
  } else {
    codeAsLines(read);
  }

  let html = read.body.innerHTML;
  view.someProp('transformPastedHTML', (transform) => {
    html = transform(html, view);
  });

  return ProseMirrorDOMParser.fromSchema(view.state.schema).parseSlice(
    new DOMParser().parseFromString(html, 'text/html').body,
    { context: $context }
  );
}

/**
 * marked-footnote's notes written as the body writes its own — each citation
 * a reference naming its note by an id, the notes in a list at the end — so
 * that they join the body's notes as a copied body's do.
 */
function asBodyNotes(read: Document) {
  const section = read.querySelector('section[data-footnotes]');
  if (!section) {
    return;
  }

  const ids = new Map<string, string>();
  for (const citation of Array.from(
    read.querySelectorAll('a[data-footnote-ref]')
  )) {
    const note = (citation.getAttribute('href') ?? '').slice(1);
    const id = ids.get(note) ?? crypto.randomUUID();
    ids.set(note, id);

    const reference = read.createElement('a');
    reference.className = 'footnote-ref';
    reference.setAttribute('data-id', id);
    reference.textContent = citation.textContent;
    citation.replaceWith(reference);
  }

  const list = read.createElement('ol');
  list.className = 'footnotes';
  for (const [note, id] of ids) {
    const given = read.getElementById(note);
    if (!given) {
      continue;
    }

    given
      .querySelectorAll('a[data-footnote-backref]')
      .forEach((link) => link.remove());

    const item = read.createElement('li');
    item.setAttribute('data-id', id);
    item.append(...Array.from(given.childNodes));
    list.append(item);
  }

  section.remove();
  if (list.childElementCount > 0) {
    read.body.append(list);
  }
}

/**
 * A code block as a paragraph of its lines, where the body holds no code: each
 * line ends in a line break, and its spaces are no-break ones, which a
 * paragraph keeps where it would close up plain ones.
 */
function codeAsLines(read: Document) {
  for (const block of Array.from(read.querySelectorAll('pre'))) {
    const paragraph = read.createElement('p');

    (block.textContent ?? '')
      .replace(/\n$/, '')
      .split('\n')
      .forEach((line, index) => {
        if (index > 0) {
          paragraph.append(read.createElement('br'));
        }
        paragraph.append(
          line.replaceAll('\t', '    ').replaceAll(' ', NO_BREAK_SPACE)
        );
      });

    block.replaceWith(paragraph);
  }
}

function paragraphs(text: string, marks: readonly Mark[], schema: Schema) {
  const { paragraph, hardBreak } = schema.nodes;
  const blocks = text
    .replace(/\r\n?/g, '\n')
    .split(/\n(?:[ \t]*\n)+/)
    .map((block) => block.replace(/^\n+|\n+$/g, ''))
    .filter((block) => block.trim() !== '');

  const content = blocks.map((block) => {
    const inline: Node[] = [];

    block.split('\n').forEach((line, index) => {
      if (index > 0) {
        inline.push(hardBreak ? hardBreak.create() : schema.text(' ', marks));
      }
      if (line) {
        inline.push(schema.text(line, marks));
      }
    });

    return paragraph!.create(null, inline);
  });

  // Open at both ends, as any paste is, so that a line pasted inside a
  // paragraph goes in as its text rather than as a paragraph parting it.
  return Slice.maxOpen(Fragment.from(content));
}
