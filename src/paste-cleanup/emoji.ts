const EMOJI =
  /^(?:[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Component}\u200d\ufe0f])+$/u;
const PICTOGRAPHIC = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;

/**
 * Emoji sent as pictures — Slack's, Gmail's, X's, WordPress's and WhatsApp's
 * — as the characters they draw, which a body keeps where it refuses another
 * site's pictures. The character is in the picture's alt text, or in an
 * attribute of the app's own.
 */
export function emojiAsText(doc: Document) {
  for (const image of Array.from(doc.querySelectorAll('img'))) {
    const text = [
      image.getAttribute('alt'),
      image.getAttribute('data-plain-text'),
      image.getAttribute('data-emoji')
    ].find((value) => value && isEmoji(value.trim()));

    if (text) {
      image.replaceWith(doc.createTextNode(text.trim()));
    }
  }
}

function isEmoji(text: string) {
  return text.length <= 16 && EMOJI.test(text) && PICTOGRAPHIC.test(text);
}
