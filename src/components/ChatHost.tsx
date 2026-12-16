import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
} from 'react';
import {
  Animated,
  BackHandler,
  Dimensions,
  StyleSheet,
  type LayoutChangeEvent,
} from 'react-native';
import { WebWidgetView, type WebWidgetViewHandle } from './WebWidgetView';
import type { ChatIdentity, OpenChatRequest, TicketRequest } from '../types';

type WidgetProps = Omit<
  ComponentProps<typeof WebWidgetView>,
  | 'ref'
  | 'active'
  | 'handleBackPress'
  | 'user'
  | 'push'
  | 'sessionReset'
  | 'openRequest'
  | 'ticketRequests'
>;

/** How often the hidden chat is rebuilt so it doesn't go stale. */
export const DEFAULT_REFRESH_INTERVAL_MS = 20 * 60 * 1000;
/** Never rebuild sooner than this after closing, so the close animation finishes. */
const MIN_REFRESH_DELAY_MS = 1000;
const ANIMATION_MS = 250;

export interface ChatHostProps {
  /** How the chat appears and disappears. Defaults to `slide`. */
  animationType?: 'none' | 'slide' | 'fade';
  /**
   * Load the chat in the background as soon as the SDK is initialized, so
   * `openChat()` shows it instantly. Defaults to `true`. When `false`, the chat
   * loads on first open and then stays loaded.
   */
  preload?: boolean;
  /**
   * How often (ms) the chat is rebuilt while it's closed, to pick up fresh
   * data. It is never rebuilt while open. Defaults to 20 minutes; `0` disables it.
   */
  refreshInterval?: number;
}

export interface ChatHostState {
  open: boolean;
  ready: boolean;
  /** From `openChat({ message })`, while the chat is open. */
  openRequest?: OpenChatRequest;
  /** `createTicket()` calls waiting for the chat page to file them. */
  ticketRequests?: TicketRequest[];
}

interface ChatHostInternalProps extends ChatHostProps {
  /** Subscribes to SDK state changes; returns an unsubscribe function. */
  subscribe: (listener: () => void) => () => void;
  getState: () => ChatHostState;
  close: () => void;
  /** Widget props; only read once the SDK is ready (initialized). */
  getWidgetProps: () => WidgetProps;
  /** The user and push token, kept up to date in the loaded chat. */
  subscribeToIdentity: (listener: () => void) => () => void;
  getIdentity: () => ChatIdentity;
}

/**
 * Keeps the chat mounted off-screen and slides it in when `openChat()` is
 * called, so it opens without a load. While closed, it's rebuilt every
 * `refreshInterval` so it doesn't go stale.
 */
export const ChatHost = ({
  subscribe,
  getState,
  close,
  getWidgetProps,
  subscribeToIdentity,
  getIdentity,
  animationType = 'slide',
  preload = true,
  refreshInterval = DEFAULT_REFRESH_INTERVAL_MS,
}: ChatHostInternalProps) => {
  const [{ open, ready, openRequest, ticketRequests }, setState] =
    useState(getState);
  const ticketsPending = (ticketRequests?.length ?? 0) > 0;
  const { user, push, sessionReset } = useSyncExternalStore(
    subscribeToIdentity,
    getIdentity
  );
  const [hasOpened, setHasOpened] = useState(false);
  const [generation, setGeneration] = useState(0);
  const builtAt = useRef(Date.now());
  const widgetRef = useRef<WebWidgetViewHandle>(null);
  // Slide by the layer's own height. On Android the window height can be
  // shorter than the layer (edge-to-edge, navigation bar), which would leave
  // the top of the hidden chat showing at the bottom of the app.
  const [layerHeight, setLayerHeight] = useState(
    () => Dimensions.get('screen').height
  );
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const measured = e.nativeEvent.layout.height;
    if (measured > 0) setLayerHeight(measured);
  }, []);
  const progress = useRef(new Animated.Value(open ? 1 : 0)).current;

  useEffect(() => {
    const sync = () => setState(getState());
    sync(); // Catch any change between the first render and subscribing.
    return subscribe(sync);
  }, [subscribe, getState]);

  useEffect(() => {
    if (open) setHasOpened(true);
  }, [open]);

  useEffect(() => {
    const toValue = open ? 1 : 0;
    if (animationType === 'none') {
      progress.setValue(toValue);
      return;
    }
    Animated.timing(progress, {
      toValue,
      duration: ANIMATION_MS,
      useNativeDriver: true,
    }).start();
  }, [open, animationType, progress]);

  // Loaded even when closed for work only the chat page can do: filing a ticket,
  // and after a logout or user change, moving the push token to the new session
  // so the previous user's replies stop reaching this device.
  const mounted =
    ready && (preload || hasOpened || open || ticketsPending || !!sessionReset);

  // Rebuild the chat in the background only. If it falls due while the chat is
  // open, it's rebuilt shortly after the chat closes instead.
  useEffect(() => {
    // Not while a ticket is being filed: a fresh page would file it again.
    if (!mounted || open || ticketsPending || refreshInterval <= 0)
      return undefined;
    const due = builtAt.current + refreshInterval - Date.now();
    const timer = setTimeout(() => {
      builtAt.current = Date.now();
      setGeneration((g) => g + 1);
    }, Math.max(due, MIN_REFRESH_DELAY_MS));
    return () => clearTimeout(timer);
  }, [mounted, open, ticketsPending, refreshInterval, generation]);

  // Android back: step back inside the widget first, and only close the chat
  // from its home screen. Registered only while open, so it runs before the
  // host app's handlers and never while the chat is hidden.
  const handleBack = useCallback(() => {
    if (!widgetRef.current?.goBack()) close();
    return true;
  }, [close]);

  useEffect(() => {
    if (!open) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', handleBack);
    return () => sub.remove();
  }, [open, handleBack]);

  if (!mounted) return null;

  const animatedStyle =
    animationType === 'fade'
      ? { opacity: progress }
      : {
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [layerHeight, 0],
              }),
            },
          ],
        };

  return (
    <Animated.View
      testID="nuechat-host"
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      onLayout={onLayout}
      style={[styles.layer, animatedStyle]}
    >
      <WebWidgetView
        // A new session (logout or a user change) needs a fresh page.
        key={`${generation}:${sessionReset ?? 'initial'}`}
        ref={widgetRef}
        {...getWidgetProps()}
        user={user}
        push={push}
        sessionReset={sessionReset}
        openRequest={open ? openRequest : undefined}
        ticketRequests={ticketRequests}
        active={open}
        handleBackPress={false}
      />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 1000,
    elevation: 1000,
    backgroundColor: 'white',
  },
});
