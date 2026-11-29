import { describe, expect, test } from 'vitest';
import {
  bijoyToUnicode,
  convertBijoyText
} from '../src/office-paste/bijoy.js';

// Compared in the canonical form the converter writes, য় as য and its dot.
const bangla = (text: string) => text.normalize('NFC');

describe('bijoyToUnicode', () => {
  test('converts a sentence', () => {
    expect(bijoyToUnicode('Avgvi †mvbvi evsjv, Avwg †Zvgvq fv‡jvevwm|')).toBe(
      bangla('আমার সোনার বাংলা, আমি তোমায় ভালোবাসি।')
    );
  });

  test('joins a conjunct typed as one glyph, or as its parts', () => {
    expect(bijoyToUnicode('e¨vcK')).toBe(bangla('ব্যাপক'));
    expect(bijoyToUnicode('¯^vaxb')).toBe(bangla('স্বাধীন'));
    expect(bijoyToUnicode('wkÿv')).toBe(bangla('শিক্ষা'));
  });

  test('puts a vowel sign typed before its cluster after it', () => {
    expect(bijoyToUnicode('‰bwZK')).toBe(bangla('নৈতিক'));
    expect(bijoyToUnicode('†¯œn')).toBe(bangla('স্নেহ'));
  });

  test('makes ো and ৌ of ে typed before a cluster and া or ৗ after it', () => {
    expect(bijoyToUnicode('‡Kvb')).toBe(bangla('কোন'));
    expect(bijoyToUnicode('†gŠwjK')).toBe(bangla('মৌলিক'));
  });

  test('puts a reph typed after its cluster before it', () => {
    expect(bijoyToUnicode('Kg©')).toBe(bangla('কর্ম'));
    expect(bijoyToUnicode('Kg©Pvix')).toBe(bangla('কর্মচারী'));
    expect(bijoyToUnicode('Kgx©')).toBe(bangla('কর্মী'));
    expect(bijoyToUnicode('k‡Z©')).toBe(bangla('শর্তে'));
  });

  test('puts a candrabindu after its vowel sign', () => {
    expect(bijoyToUnicode('Puv`')).toBe(bangla('চাঁদ'));
    expect(bijoyToUnicode('cuvP')).toBe(bangla('পাঁচ'));
    expect(bijoyToUnicode('‡cu‡c')).toBe(bangla('পেঁপে'));
  });

  test('converts digits', () => {
    expect(bijoyToUnicode('2026 mvj')).toBe(bangla('২০২৬ সাল'));
  });
});

describe('convertBijoyText', () => {
  const read = (html: string) =>
    new DOMParser().parseFromString(html, 'text/html');

  test('converts text set in a Bijoy font, and no other', () => {
    const doc = read(
      '<p><span style="font-family:&quot;SutonnyMJ&quot;">Avgvi</span> ' +
        '<span style="font-family:Calibri,sans-serif">Avgvi</span></p>'
    );
    convertBijoyText(doc);

    const [bijoy, calibri] = Array.from(doc.querySelectorAll('span'));
    expect(bijoy?.textContent).toBe(bangla('আমার'));
    expect(calibri?.textContent).toBe('Avgvi');
  });

  test("converts text in a class Word's stylesheet sets in a Bijoy font", () => {
    const doc = read(
      '<style><!-- p.MsoNormal, li.MsoNormal {margin:0in; font-family:SutonnyMJ;} --></style>' +
        '<p class="MsoNormal">Avgvi <span style="font-family:Calibri">Avgvi</span></p>'
    );
    convertBijoyText(doc);

    const paragraph = doc.querySelector('p');
    expect(paragraph?.firstChild?.textContent).toBe(bangla('আমার '));
    expect(paragraph?.querySelector('span')?.textContent).toBe('Avgvi');
  });
});
