import { toPlainText } from '../utils/text';

describe('toPlainText', () => {
  it('drops tags from rich text', () => {
    expect(toPlainText('<p>Hello, are you still there?</p>')).toBe(
      'Hello, are you still there?'
    );
  });

  it('keeps breaks between paragraphs and lines', () => {
    expect(
      toPlainText(
        '<p>Hi <strong>John</strong>,</p><p>Line one<br/>Line two</p>'
      )
    ).toBe('Hi John,\nLine one\nLine two');
  });

  it('decodes entities', () => {
    expect(
      toPlainText('Tom &amp; Jerry &lt;3 &#39;hi&#39; &#x1F600;&nbsp;ok')
    ).toBe("Tom & Jerry <3 'hi' 😀 ok");
  });

  it('leaves plain text alone', () => {
    expect(toPlainText('Just text')).toBe('Just text');
  });
});
