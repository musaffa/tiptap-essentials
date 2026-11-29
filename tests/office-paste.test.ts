import { describe, expect, test } from 'vitest';
import { TiptapEssentials } from '../src/tiptap-essentials.js';
import { edit } from './support/edit.js';
import './support/stylesheet-rules.js';

const word = (body: string, style = '') =>
  '<html xmlns:o="urn:schemas-microsoft-com:office:office" ' +
  'xmlns:w="urn:schemas-microsoft-com:office:word">' +
  `<head><style>${style}</style></head><body>${body}</body></html>`;

const item = (marker: string, text: string, level = 1, list = 'l0 ', override = 'lfo1') =>
  `<p class=MsoListParagraph style='mso-list:${list}level${level} ${override}'>` +
  `<![if !supportLists]><span style='mso-list:Ignore'>${marker}` +
  '<span style=\'font:7.0pt "Times New Roman"\'>&nbsp;&nbsp;&nbsp; </span></span>' +
  `<![endif]>${text}<o:p></o:p></p>`;

const docs = (body: string) =>
  `<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1">${body}</b>`;

function pasted(html: string, editor = edit('<p></p>')) {
  editor.view.pasteHTML(html);
  return editor.getHTML();
}

describe('OfficePaste', () => {
  describe('from Word', () => {
    test('reads its lists as lists, deeper levels inside the items before them', () => {
      expect(
        pasted(word(item('1.', 'One') + item('a.', 'Sub', 2) + item('2.', 'Two')))
      ).toBe(
        '<ol><li><p>One</p><ol type="a"><li><p>Sub</p></li></ol></li><li><p>Two</p></li></ol><p></p>'
      );
      expect(pasted(word(item('·', 'Dot') + item('·', 'Dot')))).toBe(
        '<ul><li><p>Dot</p></li><li><p>Dot</p></li></ul><p></p>'
      );
    });

    test('starts an ordered list from its first number, in its numerals', () => {
      expect(pasted(word(item('iii.', 'Third')))).toBe(
        '<ol start="3" type="i"><li><p>Third</p></li></ol><p></p>'
      );
      expect(pasted(word(item('c)', 'Third')))).toBe(
        '<ol start="3" type="a"><li><p>Third</p></li></ol><p></p>'
      );
    });

    test('keeps a numbered heading’s number, one space before its words', () => {
      expect(
        pasted(
          word(
            "<h2 style='mso-list:l1 level1 lfo2'><![if !supportLists]>" +
              "<span style='mso-list:Ignore'>1.1<span>&nbsp;&nbsp;&nbsp;&nbsp; </span></span>" +
              '<![endif]>Scope</h2>'
          )
        )
      ).toBe('<h2>1.1 Scope</h2><p></p>');
    });

    test('writes its footnotes as the body’s notes', () => {
      const html = pasted(
        word(
          "<p class=MsoNormal>Cited<a style='mso-footnote-id:ftn1' href=\"#_ftn1\" name=\"_ftnref1\">" +
            "<span class=MsoFootnoteReference>[1]</span></a>.</p>" +
            "<div style='mso-element:footnote-list'><![if !supportFootnotes]><br clear=all><hr align=left size=1 width=\"33%\"><![endif]>" +
            "<div style='mso-element:footnote' id=ftn1><p class=MsoFootnoteText>" +
            '<a href="#_ftnref1" name="_ftn1"><span class=MsoFootnoteReference>[1]</span></a> The note.</p></div></div>'
        )
      );

      expect(html.replace(/data-id="[^"]+"/g, 'data-id="n"')).toBe(
        '<p>Cited<sup id="fnref:1"><a class="footnote-ref" data-id="n" href="#fn:1" data-reference-number="1">1</a></sup>.</p>' +
          '<ol class="footnotes"><li id="fn:1" data-id="n"><p>The note.</p></li></ol>'
      );
    });

    test('drops what it hides, comments, deletions and page breaks', () => {
      expect(
        pasted(
          word(
            "<p class=MsoNormal>Kept <span style='display:none;mso-hide:screen'>hidden </span>" +
              '<span class=msoDel><del>removed </del></span><ins>added</ins>' +
              "<span style='mso-special-character:comment'>&nbsp;<a class=msocomanchor href=\"#_msocom_1\">[AM1]</a></span>.</p>" +
              "<p class=MsoNormal><br clear=all style='page-break-before:always'></p>" +
              '<p class=MsoNormal>Next</p>'
          )
        )
      ).toBe('<p>Kept added.</p><p>Next</p>');
    });

    test('keeps a blank line as an empty paragraph, and a closing break once', () => {
      expect(
        pasted(
          word(
            '<p class=MsoNormal>One<o:p></o:p></p><p class=MsoNormal><o:p>&nbsp;</o:p></p><p class=MsoNormal>Two</p>'
          )
        )
      ).toBe('<p>One</p><p></p><p>Two</p>');
      expect(
        pasted(
          word(
            '<p class=MsoNormal>One<o:p></o:p></p><p class=MsoNormal><o:p>&nbsp;</o:p></p>' +
              "<p class=MsoNormal>Line<br style='mso-special-character:line-break'>" +
              "<![if !supportLineBreakNewLine]><br style='mso-special-character:line-break'><![endif]></p>"
          )
        )
      ).not.toContain('<br><br>');
    });

    test('writes a tab or a run of spaces as one space', () => {
      expect(
        pasted(
          word(
            "<p class=MsoNormal>Two<span style='mso-spacerun:yes'>&nbsp;&nbsp; </span>words" +
              "<span style='mso-tab-count:1'>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; </span>tab</p>"
          )
        )
      ).toBe('<p>Two words tab</p>');
    });

    test('unlinks a link to a place only the document had, and its links’ underline', () => {
      expect(
        pasted(
          word(
            '<p class=MsoNormal><a href="#_Toc1">Contents</a> and ' +
              '<a href="https://example.com/">the site</a></p>',
            'a:link, span.MsoHyperlink {color:#0563C1; text-decoration:underline;}'
          )
        )
      ).toBe(
        '<p>Contents and <a target="_blank" rel="noopener noreferrer nofollow" href="https://example.com/">the site</a></p>'
      );
    });

    test('converts Bijoy text to Unicode, leaving other fonts alone', () => {
      expect(
        pasted(
          word(
            "<p class=MsoNormal><span style='font-family:SutonnyMJ'>Avgvi †mvbvi evsjv</span>" +
              " <span style='font-family:Calibri'>Avgvi</span></p>"
          )
        )
      ).toBe(
        '<p>আমার সোনার বাংলা <span style="font-family: Calibri;">Avgvi</span></p>'
      );
    });
  });

  test('joins Word Online’s lists of one item', () => {
    const one = (text: string, at: number) =>
      '<div class="ListContainerWrapper"><ol class="NumberListStyle1" start="' +
      at +
      '"><li data-listid="1" data-aria-level="1" class="OutlineElement">' +
      `<p class="Paragraph"><span class="TextRun"><span class="NormalTextRun">${text}</span></span>` +
      '<span class="EOP">&nbsp;</span></p></li></ol></div>';

    expect(pasted(one('One', 1) + one('Two', 2))).toBe(
      '<ol><li><p>One</p></li><li><p>Two</p></li></ol><p></p>'
    );
  });

  describe('from Google Docs', () => {
    const line = (text: string) =>
      `<p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;"><span>${text}</span></p>`;

    test('drops the first blank line between blocks, the page’s gap standing for it', () => {
      expect(
        pasted(docs(line('One') + '<br>' + line('Two') + '<br><br>' + line('Three')))
      ).toBe('<p>One</p><p>Two</p><p></p><p>Three</p>');
    });

    test('drops a page break', () => {
      expect(
        pasted(docs(line('Before') + '<hr style="page-break-before:always;display:none;">' + line('After')))
      ).toBe('<p>Before</p><p>After</p>');
    });
  });

  test('moves headings down a level only where the editor takes no Heading 1', () => {
    const fromSecond = () =>
      edit(
        '<p></p>',
        TiptapEssentials.configure({ starterKit: { heading: { levels: [2, 3, 4, 5, 6] } } })
      );
    const headings = docs('<h1>Title</h1><h2>Part</h2>');

    expect(pasted(headings, fromSecond())).toBe('<h2>Title</h2><h3>Part</h3><p></p>');
    expect(pasted(headings)).toBe('<h1>Title</h1><h2>Part</h2><p></p>');
  });
});
