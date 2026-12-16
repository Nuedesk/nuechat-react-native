import { AppState, NativeEventEmitter } from 'react-native';
import NativeNotifications from '../NativeNueChatNotifications';
import { toPlainText } from '../utils/text';

export interface PushNotification {
  /** Reusing an id replaces the notification shown with that id. */
  id?: string;
  title: string;
  body: string;
  /** Extra values attached to the notification. Non-string values are stringified. */
  data?: Record<string, unknown>;
  android?: {
    /** Channel to post to. Defaults to the SDK's channel. */
    channelId?: string;
    /** Drawable/mipmap resource name, without the extension. */
    smallIcon?: string;
  };
  ios?: {
    /** Bundled sound file name, or `default`. */
    sound?: string;
  };
}

export interface NotificationSettings {
  /** 1 when notifications are allowed, 0 when they aren't. */
  authorizationStatus: 0 | 1;
}

export interface NotificationServiceOptions {
  channelId?: string;
  channelName?: string;
  /** Android drawable/mipmap resource name, without the extension. */
  icon?: string;
  importance?: 'default' | 'high' | 'low' | 'min' | 'none';
  sound?: string;
  vibration?: boolean;
  vibrationPattern?: number[];
  lights?: boolean;
  lightColor?: string;
  badge?: boolean;
  visibility?: 'private' | 'public' | 'secret';
}

// Same values as Android's NotificationManager.IMPORTANCE_* constants.
const importanceValues = { none: 0, min: 1, low: 2, default: 3, high: 4 };
// Same values as Android's Notification.VISIBILITY_* constants.
const visibilityValues = { private: 0, public: 1, secret: -1 };

const DENIED: NotificationSettings = { authorizationStatus: 0 };

/** Emitted by the native module when the user taps one of the SDK's notifications. */
export const NOTIFICATION_OPENED_EVENT = 'NueChatNotificationOpened';

let idCounter = 0;
const generateId = () => `nuechat-${Date.now()}-${idCounter++}`;

const stringifyData = (data?: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(data ?? {})
      .filter(([, value]) => value !== undefined && value !== null)
      .map(([key, value]) => [
        key,
        typeof value === 'string' ? value : JSON.stringify(value),
      ])
  );

/** Manages notification permissions and device notifications for the host app. */
class NotificationService {
  private readonly defaultChannelId = 'nuechat-messages';
  private defaultIcon?: string;
  private initialized = false;
  private warnedUnavailable = false;

  /** False when the native module isn't in the app binary (e.g. Expo Go). */
  isAvailable(): boolean {
    if (NativeNotifications) return true;
    if (!this.warnedUnavailable) {
      this.warnedUnavailable = true;
      console.warn(
        '[NueChatSDK] Native notifications are unavailable in this build (for example in Expo Go), so chat notifications are disabled. Rebuild the app (a development build) to enable them.'
      );
    }
    return false;
  }

  async requestPermission(): Promise<NotificationSettings> {
    if (!this.isAvailable()) return DENIED;
    const granted = await NativeNotifications!.requestPermission();
    return { authorizationStatus: granted ? 1 : 0 };
  }

  async initialize(
    options: NotificationServiceOptions = {}
  ): Promise<NotificationSettings> {
    this.defaultIcon = options.icon ?? this.defaultIcon;
    const settings = await this.requestPermission();

    if (settings.authorizationStatus === 0) {
      return settings;
    }

    await NativeNotifications!.createChannel(
      JSON.stringify({
        id: options.channelId ?? this.defaultChannelId,
        name: options.channelName ?? 'NueChat messages',
        importance: importanceValues[options.importance ?? 'high'],
        sound: options.sound ?? 'default',
        vibration: options.vibration ?? true,
        vibrationPattern: options.vibrationPattern ?? [300, 500],
        lights: options.lights ?? true,
        lightColor: options.lightColor ?? '#2196F3',
        badge: options.badge ?? true,
        visibility: visibilityValues[options.visibility ?? 'private'],
      })
    );
    this.initialized = true;
    return settings;
  }

  async display(
    notification: PushNotification,
    options: Pick<NotificationServiceOptions, 'channelId'> = {}
  ): Promise<string> {
    const id = notification.id ?? generateId();
    if (!this.isAvailable()) return id;
    if (!this.initialized) {
      await this.initialize(options);
    }

    return NativeNotifications!.display(
      JSON.stringify({
        id,
        // Chat messages are rich text: show them as plain text.
        title: toPlainText(notification.title),
        body: toPlainText(notification.body),
        data: stringifyData(notification.data),
        channelId:
          notification.android?.channelId ??
          options.channelId ??
          this.defaultChannelId,
        smallIcon: notification.android?.smallIcon ?? this.defaultIcon,
        sound: notification.ios?.sound ?? 'default',
      })
    );
  }

  /**
   * Calls `listener` with the data of each SDK notification the user taps,
   * including the one that brought the app back. Returns an unsubscribe function.
   */
  onOpened(listener: (data: Record<string, string>) => void): () => void {
    const native = NativeNotifications;
    if (!native) return () => {};

    let active = true;
    const take = () => {
      native
        .takeOpenedNotification()
        .then((json) => {
          if (!active || !json) return;
          let data: Record<string, string> = {};
          try {
            data = JSON.parse(json) ?? {};
          } catch {}
          listener(data);
        })
        .catch(() => undefined);
    };

    const emitter = new NativeEventEmitter(native as any);
    const opened = emitter.addListener(NOTIFICATION_OPENED_EVENT, take);
    // A tap the event missed (before JS was listening, or the app was killed).
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') take();
    });
    take();

    return () => {
      active = false;
      opened.remove();
      appState.remove();
    };
  }

  async cancel(notificationId: string): Promise<void> {
    if (!this.isAvailable()) return;
    await NativeNotifications!.cancel(notificationId);
  }

  /**
   * @deprecated Not needed: tapping a notification opens the app. Kept so
   * existing calls keep working.
   */
  registerBackgroundHandler(): void {}
}

export const notificationService = new NotificationService();
export default notificationService;
