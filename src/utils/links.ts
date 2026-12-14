import { Linking } from 'react-native';

// Schemes the WebView handles itself while rendering the widget.
const INTERNAL_SCHEMES = ['about:', 'data:', 'blob:', 'javascript:'];

/**
 * Decides whether a WebView navigation should stay inside the chat widget.
 *
 * Only the widget's own page (loaded at `widgetUrl`) and the WebView's internal
 * schemes stay in the WebView, as do sub-frame loads (e.g. a YouTube iframe in an
 * article). Anything else, like a link the user clicked in an article or message,
 * would replace the widget with no way back, so it is opened outside instead.
 */
export const shouldLoadInWidget = (
  request: { url: string; isTopFrame?: boolean },
  widgetUrl: string
): boolean => {
  const { url } = request;
  if (!url) return true;
  if (request.isTopFrame === false) return true;
  if (INTERNAL_SCHEMES.some((scheme) => url.startsWith(scheme))) return true;
  return (
    url === widgetUrl ||
    url.startsWith(`${widgetUrl}?`) ||
    url.startsWith(`${widgetUrl}#`) ||
    url.startsWith(`${widgetUrl}/`)
  );
};

/**
 * Opens a link outside the widget: through the host app's `onLinkPress` when
 * provided (e.g. to use an in-app browser), otherwise with the system handler.
 */
export const openExternalLink = (
  url: string,
  onLinkPress?: (url: string) => void
): void => {
  if (onLinkPress) {
    onLinkPress(url);
    return;
  }
  Linking.openURL(url).catch((error) => {
    console.warn(`[NueChatSDK] Unable to open link: ${url}`, error);
  });
};
