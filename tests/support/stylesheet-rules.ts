// happy-dom gives a stylesheet's rules as cssRules alone, where ProseMirror,
// copying a paste's stylesheet onto what it matches, asks for rules, as
// browsers answer: a paste from Word or LibreOffice carries a stylesheet.
if (!('rules' in CSSStyleSheet.prototype)) {
  Object.defineProperty(CSSStyleSheet.prototype, 'rules', {
    get(this: CSSStyleSheet) {
      return this.cssRules;
    }
  });
}
