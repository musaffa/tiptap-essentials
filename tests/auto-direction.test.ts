import { describe, expect, test } from 'vitest';
import { direction, divider } from '../src/samples.js';
import { edit } from './support/edit.js';
import { pasteText } from './support/paste.js';

const ARABIC = 'مرحبا بالعالم';
const BANGLA = 'আমার সোনার বাংলা';

describe('AutoDirection', () => {
  test('writes dir on a block written right to left, none on what it holds', () => {
    expect(edit(direction).getHTML()).toBe(direction);
  });

  test('writes none on a block written left to right, or holding no text', () => {
    expect(edit(`<p>${BANGLA}</p><p>Hello</p><p></p>${divider}`).getHTML()).toBe(
      `<p>${BANGLA}</p><p>Hello</p><p></p>${divider}`
    );
  });

  test('takes a block’s direction from its first letter, past digits and stops', () => {
    expect(edit(`<p>12. ${ARABIC} and English</p>`).getHTML()).toBe(
      `<p dir="auto">12. ${ARABIC} and English</p>`
    );
    expect(edit(`<p>"English" then ${ARABIC}</p>`).getHTML()).toBe(
      `<p>"English" then ${ARABIC}</p>`
    );
  });

  test('follows a block as it is rewritten', () => {
    const editor = edit(`<p>${ARABIC}</p>`);
    editor.chain().selectAll().insertContent('Hello').run();

    expect(editor.getHTML()).toBe('<p>Hello</p>');
  });

  test('draws it in the editor', () => {
    const editor = edit(`<p>${ARABIC}</p><p>Hello</p>`);
    const [arabic, english] = editor.view.dom.querySelectorAll('p');

    expect(arabic?.getAttribute('dir')).toBe('auto');
    expect(english?.hasAttribute('dir')).toBe(false);
  });

  test('reads no direction a paste brings', () => {
    const editor = edit('<p></p>');
    editor.view.pasteHTML(
      `<p dir="ltr">${ARABIC}</p><p dir="rtl">Hello</p><p dir="rtl">${BANGLA}</p>`
    );

    expect(editor.getHTML()).toBe(
      `<p dir="auto">${ARABIC}</p><p>Hello</p><p>${BANGLA}</p>`
    );
  });

  describe('pasted text', () => {
    test('in Arabic alone', () => {
      expect(pasteText(edit('<p></p>'), `${ARABIC}\n\nسطر ثان`).getHTML()).toBe(
        `<p dir="auto">${ARABIC}</p><p dir="auto">سطر ثان</p>`
      );
    });

    test('in Arabic and English, each paragraph by its first words', () => {
      expect(
        pasteText(
          edit('<p></p>'),
          `${ARABIC} and some English\n\nEnglish first, then ${ARABIC}`
        ).getHTML()
      ).toBe(
        `<p dir="auto">${ARABIC} and some English</p><p>English first, then ${ARABIC}</p>`
      );
    });

    test('in Bangla, its joiners kept', () => {
      // র‍্যাব is written with a zero-width joiner, and ক্‌ষ with a non-joiner.
      const bangla = `${BANGLA}, র‍্যাব, ক্‌ষ`;

      expect(pasteText(edit('<p></p>'), bangla).getHTML()).toBe(
        `<p>${bangla}</p>`
      );
    });
  });
});
