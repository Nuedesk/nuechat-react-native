import { WebView } from 'react-native-webview';
import type {
  OpenChatRequest,
  PushRegistration,
  TicketRequest,
  UserData,
} from '../types';
import {
  AppState,
  View,
  BackHandler,
  StyleSheet,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createSkeleton } from '../utils/loaders';
import notificationService from '../services/notification.service';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { DisableZoomScript } from '../utils/scripts';
import { openExternalLink, shouldLoadInWidget } from '../utils/links';

interface WebWidgetViewProps {
  appKey: string;
  user?: UserData;
  /** The device push token from `setPushToken()`; registered by the chat. */
  push?: PushRegistration;
  /** Set after `logout()` or a user change: the chat starts a new session. Read on load only. */
  sessionReset?: string;
  /** From `openChat({ message })`: the chat opens a conversation with the message filled in. */
  openRequest?: OpenChatRequest;
  /** `createTicket()` calls for the page to file; it answers with TICKET_RESULT. */
  ticketRequests?: TicketRequest[];
  url?: string;
  onMessageReceived?: (message: any) => void;
  /** Opens links clicked inside the widget; defaults to the system handler. */
  onLinkPress?: (url: string) => void;
  /** Whether the chat is on screen. A hidden, preloaded chat leaves the status bar alone. Defaults to true. */
  active?: boolean;
  /** Register the Android back handler. Turned off when a parent handles back itself. Defaults to true. */
  handleBackPress?: boolean;
}

export interface WebWidgetViewHandle {
  /**
   * Runs the widget's own back navigation. Returns false when the widget is
   * already on its home screen, so the caller should leave the chat instead.
   */
  goBack: () => boolean;
}

export const WebWidgetView = forwardRef<
  WebWidgetViewHandle,
  WebWidgetViewProps
>(function WebWidgetView(
  {
    appKey,
    url,
    user,
    push,
    sessionReset,
    openRequest,
    ticketRequests,
    onMessageReceived,
    onLinkPress,
    active = true,
    handleBackPress = true,
  },
  ref
) {
  const widgetUrl = `${url}/${appKey}`;

  const [isChatWindowReady, setIsChatWindowReady] = useState(false);
  const [activePage, setActivePage] = useState('home');
  const webViewRef = useRef<WebView>(null);

  // The chat reads `__NUECHAT_USER__` and `__NUECHAT_PUSH__` when it starts, so
  // values set before the page loads are there from the first render. Later
  // changes are pushed into the running page.
  const userScript = `window.__NUECHAT_USER__ = ${JSON.stringify(user ?? null)};
    window.onUserUpdate && window.onUserUpdate(window.__NUECHAT_USER__);
    true;`;
  const pushScript = push
    ? `window.__NUECHAT_PUSH__ = ${JSON.stringify(push)};
    window.onPushTokenUpdate && window.onPushTokenUpdate(window.__NUECHAT_PUSH__);
    true;`
    : '';
  // The page handles each request once (by id), so sending it again is safe.
  const openScript = openRequest
    ? `window.__NUECHAT_OPEN__ = ${JSON.stringify(openRequest)};
    window.onOpenChatRequest && window.onOpenChatRequest(window.__NUECHAT_OPEN__);
    true;`
    : '';
  const ticketScript = ticketRequests?.length
    ? `window.__NUECHAT_TICKETS__ = ${JSON.stringify(ticketRequests)};
    if (window.onCreateTicketRequest) window.__NUECHAT_TICKETS__.forEach(window.onCreateTicketRequest);
    true;`
    : '';
  const resetScript = sessionReset
    ? `window.__NUECHAT_RESET__ = ${JSON.stringify(sessionReset)};`
    : '';
  const initialScript = useRef(
    `${resetScript}\n${userScript}\n${pushScript}`
  ).current;

  useEffect(() => {
    if (user) webViewRef.current?.injectJavaScript(userScript);
  }, [user, userScript]);

  useEffect(() => {
    if (pushScript) webViewRef.current?.injectJavaScript(pushScript);
  }, [pushScript]);

  useEffect(() => {
    if (openScript) webViewRef.current?.injectJavaScript(openScript);
  }, [openScript]);

  useEffect(() => {
    if (ticketScript) webViewRef.current?.injectJavaScript(ticketScript);
  }, [ticketScript]);

  // The conversation the chat is showing, to skip notifying about it.
  const currentConversationId = useRef<string | undefined>(undefined);

  const shouldNotify = (conversationId?: string): boolean => {
    // The user is reading this conversation.
    if (
      active &&
      AppState.currentState === 'active' &&
      activePage === 'chat' &&
      conversationId &&
      conversationId === currentConversationId.current
    ) {
      return false;
    }
    // In the background, a push notification covers it.
    if (AppState.currentState !== 'active' && push?.token) return false;
    return true;
  };

  const handleLoadEnd = () => {
    setTimeout(() => {
      setIsChatWindowReady(true);
    }, 500);
  };

  const onMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'WEBVIEW_LOADED') {
        // Covers a user or token set while the page was still loading.
        if (user) webViewRef.current?.injectJavaScript(userScript);
        if (pushScript) webViewRef.current?.injectJavaScript(pushScript);
        if (openScript) webViewRef.current?.injectJavaScript(openScript);
        if (ticketScript) webViewRef.current?.injectJavaScript(ticketScript);
      }
      if (data.type === 'ACTIVE_CONVERSATION_CHANGED') {
        currentConversationId.current = data.conversationId
          ? String(data.conversationId)
          : undefined;
      }
      if (data.type === 'NAVIGATION') {
        setActivePage(data.data.page);
      }
      if (data.type === 'NOTIFICATION') {
        const notification = data.notification ?? data.data;
        const conversationId = notification?.data?.conversationId
          ? String(notification.data.conversationId)
          : undefined;
        if (
          notification?.title &&
          notification?.body &&
          shouldNotify(conversationId)
        ) {
          void notificationService.display({
            id: notification.id,
            title: notification.title,
            body: notification.body,
            data: notification.data,
          });
        }
      }
      if (onMessageReceived) onMessageReceived(data);
    } catch {}
  };

  const SkeletonCard = () => {
    return `
        <div style="flex: 1; display: flex; flex-direction: column; gap: 60px; padding: 30px;margin-top:15%;">
          ${createSkeleton({
            width: '80%',
            height: '65px',
            borderRadius: '12px',
          })}
          ${createSkeleton({
            width: '100%',
            height: '65px',
            borderRadius: '12px',
          })}
          ${createSkeleton({
            width: '100%',
            height: '65px',
            borderRadius: '12px',
          })}
          ${createSkeleton({
            width: '100%',
            height: '450px',
            borderRadius: '12px',
          })}
        </div>
    `;
  };

  const backAction = useCallback(() => {
    if (activePage == 'home') {
      // If we're on the home page, allow the back button to perform its default action
      return false;
    }
    const script = `
        window.onBackAction && window.onBackAction();
      `;
    webViewRef.current?.injectJavaScript(script);
    return true;
  }, [activePage]);

  useImperativeHandle(ref, () => ({ goBack: backAction }), [backAction]);

  useEffect(() => {
    if (!handleBackPress) return undefined;
    const backHandler = BackHandler.addEventListener(
      'hardwareBackPress',
      backAction
    );
    return () => backHandler.remove();
  }, [backAction, handleBackPress]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        {active && <StatusBar barStyle="dark-content" hidden={false} />}
        <WebView
          ref={webViewRef}
          // The WebView's HTTP cache keeps repeat loads fast.
          source={{ uri: widgetUrl }}
          style={styles.webView}
          onMessage={onMessage}
          onLoadEnd={handleLoadEnd}
          // Keep the widget in place: links clicked in articles/messages open
          // outside the WebView instead of replacing the chat with no way back.
          onShouldStartLoadWithRequest={(request) => {
            if (shouldLoadInWidget(request, widgetUrl)) return true;
            openExternalLink(request.url, onLinkPress);
            return false;
          }}
          // `target="_blank"` links arrive here instead of the handler above.
          onOpenWindow={(event) =>
            openExternalLink(event.nativeEvent.targetUrl, onLinkPress)
          }
          allowsInlineMediaPlayback
          javaScriptEnabled={true}
          injectedJavaScriptBeforeContentLoaded={`${initialScript}\n${DisableZoomScript}`}
          injectedJavaScript={DisableZoomScript}
          setBuiltInZoomControls={false}
          setDisplayZoomControls={false}
          scalesPageToFit={false}
          textZoom={100}
          allowFileAccess={true}
          originWhitelist={['*']}
          webviewDebuggingEnabled={__DEV__}
        />

        {/* Skeleton Loader */}
        {!isChatWindowReady && (
          <View style={styles.loaderView}>
            <WebView
              source={{
                html: SkeletonCard(),
              }}
              style={styles.loaderWebView}
            />
          </View>
        )}
      </View>
    </SafeAreaView>
  );
});

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: 'white',
  },
  container: {
    flex: 1,
    backgroundColor: 'white',
  },
  webView: {
    flex: 1,
    width: '100%',
    height: 400,
  },
  loaderView: {
    position: 'absolute',
    top: 0,
    width: '100%',
    height: '100%',
  },
  loaderWebView: {
    flex: 1,
    width: '100%',
  },
});
