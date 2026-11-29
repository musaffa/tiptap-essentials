import { Editor } from '@tiptap/core';
import { describe, expect, test } from 'vitest';
import { TiptapEssentials } from '../src/tiptap-essentials.js';

// Paste rules off, so that what is read is the parser's alone.
function edit() {
  return new Editor({
    element: document.createElement('div'),
    enablePasteRules: false,
    extensions: [
      TiptapEssentials.configure({ image: { host: 'https://static.example' } })
    ],
    content: '<p></p>'
  });
}

// A paste whose clipboard holds text alone, as a Copy button or a text
// editor leaves it; the view's own pasteText pastes as Shift+Ctrl+V does.
function paste(editor: Editor, text: string) {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', {
    value: {
      types: ['text/plain'],
      getData: (type: string) => (type === 'text/plain' ? text : '')
    }
  });
  editor.view.dom.dispatchEvent(event);
  return editor;
}

describe('PlainTextPaste', () => {
  test('reads Markdown as the body’s heading, list, link, table and note', () => {
    const html = paste(
      edit(),
      [
        '# Title',
        '',
        'Some *text* with a [link](https://example.com/) and a note.[^1]',
        '',
        '- one',
        '- two',
        '',
        '| A | B |',
        '| --- | --- |',
        '| 1 | 2 |',
        '',
        "[^1]: The note's text."
      ].join('\n')
    ).getHTML();

    expect(html).toContain('<h1>Title</h1>');
    expect(html).toContain('<em>text</em>');
    expect(html).toMatch(/<a [^>]*href="https:\/\/example.com\/"[^>]*>link<\/a>/);
    expect(html).toContain(
      '<ul><li><p>one</p></li><li><p>two</p></li></ul>'
    );
    expect(html).toMatch(/<th[^>]*><p>A<\/p><\/th>/);
    expect(html).toMatch(/<td[^>]*><p>2<\/p><\/td>/);
    expect(html).toMatch(
      /and a note\.<sup id="fnref:1"><a class="footnote-ref" data-id="([^"]+)"[^>]*>1<\/a><\/sup>/
    );
    expect(html).toMatch(
      /<ol class="footnotes"><li id="fn:1" data-id="[^"]+"><p>The note's text\.<\/p><\/li><\/ol>$/
    );
    expect(html).not.toContain('Footnotes');
  });

  test('leaves text that is not Markdown as typed', () => {
    expect(paste(edit(), 'Keep *.txt and *.md files.').getHTML()).toBe(
      '<p>Keep *.txt and *.md files.</p>'
    );
  });

  test('parts plain text’s paragraphs at a blank line, a single line a line break', () => {
    expect(
      paste(edit(), 'First line\nsecond line.\n\nNext paragraph.\n').getHTML()
    ).toBe('<p>First line<br>second line.</p><p>Next paragraph.</p>');
  });

  test('keeps a code block’s lines and spaces, as a paragraph where the editor holds no code', () => {
    const fence = '# Code\n\n```\nif (a) {\n  go();\n}\n```';
    const withoutCode = new Editor({
      element: document.createElement('div'),
      enablePasteRules: false,
      extensions: [
        TiptapEssentials.configure({
          starterKit: { code: false, codeBlock: false },
          image: { host: 'https://static.example' }
        })
      ],
      content: '<p></p>'
    });

    expect(paste(withoutCode, fence).getHTML()).toContain(
      '<p>if (a) {<br>  go();<br>}</p>'
    );
    expect(paste(edit(), fence).getHTML()).toContain(
      '<pre><code>if (a) {\n  go();\n}</code></pre>'
    );
  });

  test('reads no Markdown pasted as plain text with Shift held', () => {
    const editor = edit();
    editor.view.pasteText('# Title');

    expect(editor.getHTML()).toBe('<p># Title</p>');
  });

  test('drops a javascript: link, its text kept', () => {
    expect(
      paste(edit(), '# Links\n\n[click](javascript:alert(1))').getHTML()
    ).toBe('<h1>Links</h1><p>click</p>');
  });

  test('runs nothing an image in the Markdown holds', () => {
    const pasted = (window as { pasted?: boolean }).pasted;
    const html = paste(
      edit(),
      '# Title\n\nText <img src="x" onerror="window.pasted = true">'
    ).getHTML();

    expect(html).not.toContain('<img');
    expect((window as { pasted?: boolean }).pasted).toBe(pasted);
  });

  test('puts a line pasted inside a paragraph in as its text', () => {
    const editor = edit();
    editor.commands.setContent('<p>ab</p>');
    editor.commands.setTextSelection(2);

    expect(paste(editor, 'word').getHTML()).toBe('<p>awordb</p>');
  });
});
