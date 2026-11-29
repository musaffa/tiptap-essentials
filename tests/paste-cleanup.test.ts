import { describe, expect, test } from 'vitest';
import { TiptapEssentials } from '../src/tiptap-essentials.js';
import { edit } from './support/edit.js';
import './support/stylesheet-rules.js';

function pasted(html: string, editor = edit('<p></p>')) {
  editor.view.pasteHTML(html);
  return editor.getHTML();
}

const LINK = 'target="_blank" rel="noopener noreferrer nofollow"';

describe('PasteCleanup', () => {
  test('reads an emoji sent as a picture as its character', () => {
    const refused: number[] = [];
    const editor = edit(
      '<p></p>',
      TiptapEssentials.configure({
        image: { host: 'https://static.example', onImagesRefused: (count) => refused.push(count) }
      })
    );

    expect(
      pasted(
        '<p>Shipped it <img src="https://slack-edge.com/tada.png" alt="🎉" data-stringify-emoji=":tada:"> and ' +
          '<img src="https://web.whatsapp.com/p.png" alt="" data-plain-text="🙏"></p>',
        editor
      )
    ).toBe('<p>Shipped it 🎉 and 🙏</p>');
    expect(refused).toEqual([]);
  });

  test('writes a pasted link as the editor would, keeping its own classes', () => {
    expect(
      pasted(
        '<style>a:link { color: blue; text-decoration: underline; }</style>' +
          '<p><a href="https://example.com/" target="_top" rel="mw:WikiLink" class="external" ' +
          'style="text-decoration: underline"><u>the site</u></a></p>'
      )
    ).toBe(`<p><a ${LINK} href="https://example.com/">the site</a></p>`);
  });

  test('leaves a copy from an editor as it is', () => {
    expect(
      pasted('<p data-pm-slice="1 1 []">Kept <span style="text-align: start">as</span> it is</p>')
    ).toBe('<p>Kept as it is</p>');
    expect(pasted('<p data-pm-slice="0 0 []"><a href="/x" class="ours">x</a></p>')).toContain(
      'href="/x"'
    );
  });

  test('moves headings down a level where the editor takes no Heading 1', () => {
    const fromSecond = edit(
      '<p></p>',
      TiptapEssentials.configure({ starterKit: { heading: { levels: [2, 3, 4, 5, 6] } } })
    );

    expect(pasted('<h1>Title</h1><h2>Part</h2><p>Text</p>', fromSecond)).toBe(
      '<h2>Title</h2><h3>Part</h3><p>Text</p>'
    );
  });

  test('takes the bold off a heading bold throughout, not one bold in part', () => {
    expect(pasted('<h2><span style="font-weight: 700">All bold</span></h2><p>x</p>')).toBe(
      '<h2>All bold</h2><p>x</p>'
    );
    expect(pasted('<h2>Half <strong>bold</strong></h2><p>x</p>')).toBe(
      '<h2>Half <strong>bold</strong></h2><p>x</p>'
    );
  });

  test('drops the start alignment a browser copies, keeping another', () => {
    expect(
      pasted('<p style="text-align: start">a</p><p style="text-align: center">b</p>')
    ).toBe('<p>a</p><p style="text-align: center;">b</p>');
  });

  test('drops buttons, code labels, citations and maths written twice', () => {
    expect(
      pasted(
        '<p>Run <span class="katex"><span class="katex-mathml"><math><annotation>E = mc^2</annotation></math></span>' +
          '<span class="katex-html">E=mc2</span></span>' +
          '<sup class="reference"><a href="https://en.wikipedia.org/wiki/X#cite_note-1">[1]</a></sup>' +
          ' <button>Share</button></p>' +
          '<pre><div><div>bash</div><button>Copy</button></div><code>npm test</code></pre>'
      )
    ).toBe('<p>Run E=mc2</p><pre><code>npm test</code></pre><p></p>');
  });

  test('reads a table of one cell as the text it holds', () => {
    const editor = edit('<p>Total</p>');
    editor.commands.focus('end');

    expect(pasted('<table><tr><td>42</td></tr></table>', editor)).toBe(
      '<p>Total42</p>'
    );
  });

  test('keeps a page’s or a mail’s blank line as an empty paragraph', () => {
    expect(pasted('<p>One</p><p>&nbsp;</p><p>Two</p>')).toBe('<p>One</p><p></p><p>Two</p>');
    expect(pasted('<div>One</div><div><br></div><div>Two</div>')).toBe(
      '<p>One</p><p></p><p>Two</p>'
    );
  });

  test('reads colours as the palettes’ nearest, black and white dropped', () => {
    // The palettes' colours are the page's, which only an editor on a page
    // can read.
    const editor = edit('<p></p>');
    const page = editor.view.dom.parentElement ?? editor.view.dom;
    document.body.append(page);
    page.style.setProperty('--tiptap-text-red', '#c03937');
    page.style.setProperty('--tiptap-highlight-yellow', '#fef9c3');

    expect(
      pasted(
        '<p><span style="color: #ff0000">red</span> <span style="color: black">black</span> ' +
          '<span style="background-color: #ffff00">marked</span></p>',
        editor
      )
    ).toBe(
      '<p><span style="color: var(--tiptap-text-red);">red</span> black ' +
        '<mark data-color="var(--tiptap-highlight-yellow)" style="background-color: var(--tiptap-highlight-yellow); color: inherit;">marked</mark></p>'
    );
  });

  test('merges a paste’s notes into the body’s, wherever it goes in', () => {
    const editor = edit('<p>Before after</p>');
    editor.commands.setTextSelection(8);

    const html = pasted(
      '<p>Cited<sup><a class="footnote-ref" data-id="n1">1</a></sup></p>' +
        '<ol class="footnotes"><li data-id="n1"><p>The note.</p></li></ol>',
      editor
    );

    expect(html).toBe(
      '<p>Before Cited<sup id="fnref:1"><a class="footnote-ref" data-id="n1" href="#fn:1" data-reference-number="1">1</a></sup>after</p>' +
        '<ol class="footnotes"><li id="fn:1" data-id="n1"><p>The note.</p></li></ol>'
    );
  });
});
