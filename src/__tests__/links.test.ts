import { Linking } from 'react-native';
import { openExternalLink, shouldLoadInWidget } from '../utils/links';

const widgetUrl =
  'https://acme.nuedesk.com/sdk/v1/3f9f9b7f-1a5d-4a8d-9e0a-0ecb8a3f3a54';

describe('shouldLoadInWidget', () => {
  it('keeps the widget page and its internal loads in the WebView', () => {
    expect(shouldLoadInWidget({ url: widgetUrl }, widgetUrl)).toBe(true);
    expect(shouldLoadInWidget({ url: `${widgetUrl}?v=2` }, widgetUrl)).toBe(
      true
    );
    expect(shouldLoadInWidget({ url: `${widgetUrl}#home` }, widgetUrl)).toBe(
      true
    );
    expect(shouldLoadInWidget({ url: 'about:blank' }, widgetUrl)).toBe(true);
    expect(shouldLoadInWidget({ url: 'data:text/html,hi' }, widgetUrl)).toBe(
      true
    );
  });

  it('keeps sub-frame loads such as embedded videos', () => {
    expect(
      shouldLoadInWidget(
        { url: 'https://www.youtube.com/embed/abc', isTopFrame: false },
        widgetUrl
      )
    ).toBe(true);
  });

  it('sends clicked links out of the widget', () => {
    expect(
      shouldLoadInWidget(
        { url: 'https://example.com/page', isTopFrame: true },
        widgetUrl
      )
    ).toBe(false);
    expect(
      shouldLoadInWidget(
        { url: 'https://acme.nuedesk.com/kb/articles/setup' },
        widgetUrl
      )
    ).toBe(false);
    expect(
      shouldLoadInWidget({ url: 'mailto:help@example.com' }, widgetUrl)
    ).toBe(false);
    expect(shouldLoadInWidget({ url: 'tel:+2348000000000' }, widgetUrl)).toBe(
      false
    );
  });

  it('does not treat a longer app key sharing the prefix as the widget page', () => {
    expect(shouldLoadInWidget({ url: `${widgetUrl}-other` }, widgetUrl)).toBe(
      false
    );
  });
});

describe('openExternalLink', () => {
  afterEach(() => jest.restoreAllMocks());

  it('uses the host onLinkPress handler when provided', () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const onLinkPress = jest.fn();

    openExternalLink('https://example.com', onLinkPress);

    expect(onLinkPress).toHaveBeenCalledWith('https://example.com');
    expect(openURL).not.toHaveBeenCalled();
  });

  it('falls back to the system handler', () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);

    openExternalLink('https://example.com');

    expect(openURL).toHaveBeenCalledWith('https://example.com');
  });

  it('warns instead of throwing when the link cannot be opened', async () => {
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no handler'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    openExternalLink('custom-scheme://x');
    await new Promise((resolve) => setImmediate(resolve));

    expect(warn).toHaveBeenCalled();
  });
});
