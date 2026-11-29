import { removeWrittenProperty, writtenStyle } from './dom.js';

/**
 * Bijoy is how Bangla was typed before Unicode, and still is in much of
 * Bangladesh: a Bijoy font, SutonnyMJ or another whose name ends in MJ,
 * draws Bangla over the codes of Latin letters and Windows' symbols, so
 * "Avgvi" is drawn as আমার. Its order is the order the glyphs are drawn
 * in, not the order Bangla is read in: a vowel sign drawn before its
 * consonant, ি, ে or ৈ, is typed before it, and a reph, drawn above the
 * consonant it precedes, is typed after it. Pasted from Word, the font is
 * dropped and the codes are left as Latin text, so they are converted to
 * the Unicode Bangla they stood for.
 */

// The markers a vowel sign typed before its consonant, and a reph typed
// after its, stand as until they are moved to where Unicode writes them.
const REPH = '\ue000';
const PRE_I = '\ue001';
const PRE_E = '\ue002';
const PRE_AI = '\ue003';

const I = '\u09bf';
const E = '\u09c7';
const AI = '\u09c8';
const AA = '\u09be';
const O = '\u09cb';
const AU = '\u09cc';
const AU_LENGTH = '\u09d7';
const CANDRABINDU = '\u0981';
const HASANTA = '\u09cd';
const ZWNJ = '\u200c';

const PRE_SIGNS: Record<string, string> = {
  [PRE_I]: I,
  [PRE_E]: E,
  [PRE_AI]: AI
};

const BIJOY: Record<string, string> = {
  // Vowels.
  A: 'অ',
  B: 'ই',
  C: 'ঈ',
  D: 'উ',
  E: 'ঊ',
  F: 'ঋ',
  G: 'এ',
  H: 'ঐ',
  I: 'ও',
  J: 'ঔ',

  // Consonants and signs.
  K: 'ক',
  L: 'খ',
  M: 'গ',
  N: 'ঘ',
  O: 'ঙ',
  P: 'চ',
  Q: 'ছ',
  R: 'জ',
  S: 'ঝ',
  T: 'ঞ',
  U: 'ট',
  V: 'ঠ',
  W: 'ড',
  X: 'ঢ',
  Y: 'ণ',
  Z: 'ত',
  _: 'থ',
  '`': 'দ',
  a: 'ধ',
  b: 'ন',
  c: 'প',
  d: 'ফ',
  e: 'ব',
  f: 'ভ',
  g: 'ম',
  h: 'য',
  i: 'র',
  j: 'ল',
  k: 'শ',
  l: 'ষ',
  m: 'স',
  n: 'হ',
  o: 'ড়',
  p: 'ঢ়',
  q: 'য়',
  r: 'ৎ',
  s: 'ং',
  t: 'ঃ',
  u: CANDRABINDU,

  // Vowel signs, those drawn before their consonant as markers.
  v: AA,
  w: PRE_I,
  x: 'ী',
  y: 'ু',
  z: 'ু',
  '“': 'ু',
  '–': 'ু',
  æ: 'ু',
  '~': 'ূ',
  ƒ: 'ূ',
  '‚': 'ূ',
  '„': 'ৃ',
  '…': 'ৃ',
  '†': PRE_E,
  '‡': PRE_E,
  ˆ: PRE_AI,
  '‰': PRE_AI,
  Š: AU_LENGTH,

  // The reph, typed after the consonant it stands above.
  '©': REPH,

  // A consonant written with the hasanta that joins it to the next.
  '®': 'ষ্',
  '¯': 'স্',
  '”': 'চ্',
  '˜': 'দ্',
  '™': 'দ্',
  š: 'ন্',
  '›': 'ন্',
  '¤': 'ম্',
  '•': 'ঙ্',

  // A consonant joined to the one before it, and a hasanta shown as one.
  '&': HASANTA + ZWNJ,
  ú: '্প',
  è: '্ন',
  œ: '্ন',
  '^': '্ব',
  Ÿ: '্ব',
  '¡': '্ব',
  '¦': '্ব',
  '‘': '্তু',
  '’': '্থ',
  '‹': '্ক',
  Œ: '্ক্র',
  '—': '্ত',
  Í: '্ত',
  '¿': '্ত্র',
  '¢': '্ভ',
  '£': '্ভ্র',
  '¥': '্ম',
  '§': '্ম',
  '¨': '্য',
  ª: '্র',
  '«': '্র',
  Ö: '্র',
  '¬': '্ল',
  // The soft hyphen's code.
  '\u00ad': '্ল',

  // Conjuncts drawn as one glyph.
  '°': 'ক্ক',
  '±': 'ক্ট',
  '²': 'ক্ষ্ণ',
  '³': 'ক্ত',
  '´': 'ক্ম',
  µ: 'ক্র',
  '¶': 'ক্ষ',
  ÿ: 'ক্ষ',
  '·': 'ক্স',
  '¸': 'গু',
  '¹': 'জ্ঞ',
  Á: 'জ্ঞ',
  º: 'গ্দ',
  '»': 'গ্ধ',
  '¼': 'ঙ্ক',
  '½': 'ঙ্গ',
  '¾': 'জ্জ',
  À: 'জ্ঝ',
  Â: 'ঞ্চ',
  Ã: 'ঞ্ছ',
  Ä: 'ঞ্জ',
  Å: 'ঞ্ঝ',
  Æ: 'ট্ট',
  Ç: 'ড্ড',
  È: 'ণ্ট',
  É: 'ণ্ঠ',
  Ê: 'ণ্ড',
  Ð: 'ণ্ড',
  Ë: 'ত্ত',
  Ì: 'ত্থ',
  Î: 'ত্র',
  Ï: 'দ্দ',
  '×': 'দ্ধ',
  Ø: 'দ্ব',
  Ù: 'দ্ম',
  Ú: 'ন্ঠ',
  Û: 'ন্ড',
  Ü: 'ন্ধ',
  Ý: 'ন্স',
  Þ: 'প্ট',
  ß: 'প্ত',
  à: 'প্প',
  á: 'প্স',
  â: 'ব্জ',
  ã: 'ব্দ',
  ä: 'ব্ধ',
  å: 'ভ্র',
  ç: 'ম্ফ',
  é: 'ল্ক',
  ê: 'ল্গ',
  ë: 'ল্ট',
  ì: 'ল্ড',
  í: 'ল্প',
  î: 'ল্ফ',
  ï: 'শু',
  ð: 'শ্চ',
  ñ: 'শ্ছ',
  ò: 'ষ্ণ',
  ó: 'ষ্ট',
  ô: 'ষ্ঠ',
  õ: 'ষ্ফ',
  ö: 'স্খ',
  '÷': 'স্ট',
  ø: 'স্ন',
  ù: 'স্ফ',
  û: 'হু',
  ü: 'হৃ',
  ý: 'হ্ন',
  þ: 'হ্ম',

  // Digits and punctuation.
  '0': '০',
  '1': '১',
  '2': '২',
  '3': '৩',
  '4': '৪',
  '5': '৫',
  '6': '৬',
  '7': '৭',
  '8': '৮',
  '9': '৯',
  '|': '।',
  Ñ: '-',
  Ò: '“',
  Ó: '”',
  Ô: '‘',
  Õ: '’'
};

// ক to হ, and ড়, ঢ় and য়.
const CONSONANT = /[\u0995-\u09b9\u09dc\u09dd\u09df]/;

// What follows a consonant cluster in its syllable: a vowel sign, the length
// mark of ৌ, the candrabindu, anusvara or visarga.
const AFTER_CLUSTER = /[\u09be-\u09cc\u09d7\u0981-\u0983]/;

/** Bijoy-encoded text as the Unicode Bangla its font drew. */
export function bijoyToUnicode(text: string): string {
  const unicode = Array.from(text, (code) => BIJOY[code] ?? code)
    .join('')
    // A conjunct typed as a consonant with its hasanta, then a sign joining
    // the next consonant to it — স্ and ্ব for স্ব — holds one hasanta.
    .replace(/\u09cd+/g, HASANTA)
    .replace(/(?:\u09cd\u200c)+/g, HASANTA + ZWNJ)
    // A vowel sign typed twice is one, and takes no hasanta after it.
    .replace(/([\u09be-\u09cc\u09d7])\1+/g, '$1')
    .replace(/([\u09be-\u09cc\u09d7])\u09cd\u200c?/g, '$1');

  return (
    placePreSigns(placeRephs(unicode))
      // A candrabindu typed before its vowel sign stands after it.
      .replace(/\u0981([\u09be-\u09cc\u09d7])/g, `$1${CANDRABINDU}`)
      // অ with আ's sign, as Bijoy types আ.
      .replace(/অ\u09be/g, 'আ')
      .normalize('NFC')
  );
}

/**
 * Converts the text a Bijoy font draws, in a paste read into a document of
 * its own: each text whose nearest font — written on an element, or by a
 * class Word's stylesheet sets one for — has a name ending in MJ. Text in
 * any other font, English in Calibri beside it, is left as it is.
 */
export function convertBijoyText(doc: Document) {
  const classFonts = fontsByClass(doc);
  const walker = doc.createTreeWalker(doc.body, 4 /* text */);
  const texts: Text[] = [];

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    texts.push(node as Text);
  }

  for (const text of texts) {
    if (isBijoyFont(fontOf(text, classFonts))) {
      text.data = bijoyToUnicode(text.data);
    }
  }

  // Unicode drawn in a Bijoy font, where a reader has one, is gibberish again.
  for (const element of Array.from(doc.body.querySelectorAll('[style]'))) {
    if (isBijoyFont(writtenStyle(element).get('font-family') ?? '')) {
      removeWrittenProperty(element, 'font-family');
    }
  }
}

function fontOf(text: Text, classFonts: Map<string, string>) {
  for (
    let element = text.parentElement;
    element && element !== element.ownerDocument.body;
    element = element.parentElement
  ) {
    const written = writtenStyle(element).get('font-family');
    if (written !== undefined) {
      return written;
    }

    for (const name of Array.from(element.classList)) {
      const font = classFonts.get(name.toLowerCase());
      if (font !== undefined) {
        return font;
      }
    }
  }

  return '';
}

function isBijoyFont(fontFamily: string) {
  return fontFamily
    .split(',')
    .some((family) => /MJ\b/i.test(family.trim().replace(/^["']|["']$/g, '')));
}

/**
 * The font Word's stylesheet sets for each class, which is where a document
 * whose Normal style is in SutonnyMJ writes it, rather than on its text:
 * `p.MsoNormal, li.MsoNormal {font-family: SutonnyMJ}`.
 */
function fontsByClass(doc: Document) {
  const fonts = new Map<string, string>();

  for (const style of Array.from(doc.querySelectorAll('style'))) {
    const rules = (style.textContent ?? '').matchAll(/([^{}]+)\{([^{}]*)\}/g);

    for (const [, selectors = '', declarations = ''] of rules) {
      const font = /(?:^|;)\s*font-family\s*:\s*([^;]+)/i.exec(
        declarations
      )?.[1];
      if (font === undefined) {
        continue;
      }

      for (const selector of selectors.split(',')) {
        const name = /\.([\w-]+)\s*$/.exec(selector.trim())?.[1];
        if (name !== undefined) {
          fonts.set(name.toLowerCase(), font.trim());
        }
      }
    }
  }

  return fonts;
}

// A reph typed after its consonant cluster, and after any vowel sign typed
// with it, goes before the cluster, where Unicode writes it: Kg© is কম with a
// reph, কর্ম.
function placeRephs(text: string) {
  const chars = Array.from(text);

  for (let at = chars.indexOf(REPH); at !== -1; at = chars.indexOf(REPH)) {
    let start = at;

    while (start > 0 && AFTER_CLUSTER.test(chars[start - 1] ?? '')) {
      start--;
    }

    if (start > 0 && CONSONANT.test(chars[start - 1] ?? '')) {
      start--;
      while (
        start >= 2 &&
        chars[start - 1] === HASANTA &&
        CONSONANT.test(chars[start - 2] ?? '')
      ) {
        start -= 2;
      }
      chars.splice(at, 1);
      chars.splice(start, 0, 'র', HASANTA);
    } else {
      chars.splice(at, 1, 'র', HASANTA);
    }
  }

  return chars.join('');
}

// A vowel sign typed before its consonant cluster goes after it, where
// Unicode writes it; ে typed before a cluster with া after it is ো, and with
// ৗ after it, ৌ.
function placePreSigns(text: string) {
  const chars = Array.from(text);
  const placed: string[] = [];

  for (let index = 0; index < chars.length; index++) {
    const char = chars[index] ?? '';
    const sign = PRE_SIGNS[char];

    if (sign === undefined) {
      placed.push(char);
      continue;
    }

    // A candrabindu typed between the sign and its consonant.
    const candrabindu = chars[index + 1] === CANDRABINDU;
    const start = candrabindu ? index + 2 : index + 1;
    let end = start;

    if (!CONSONANT.test(chars[start] ?? '')) {
      placed.push(sign);
      continue;
    }

    while (
      chars[end + 1] === HASANTA &&
      CONSONANT.test(chars[end + 2] ?? '')
    ) {
      end += 2;
    }

    placed.push(...chars.slice(start, end + 1));

    const next = chars[end + 1];
    if (sign === E && (next === AA || next === AU_LENGTH)) {
      placed.push(next === AA ? O : AU);
      end++;
    } else {
      placed.push(sign);
    }

    if (candrabindu) {
      placed.push(CANDRABINDU);
    }

    index = end;
  }

  return placed.join('');
}
