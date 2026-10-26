import type {
  AndroidImportance,
  AndroidVisibility,
  Notification,
  NotificationSettings,
} from '@notifee/react-native';

const getNotifee = () => require('@notifee/react-native').default;
const AndroidImportanceValues = {
  DEFAULT: 3,
  HIGH: 4,
  LOW: 2,
  MIN: 1,
  NONE: 0,
};
const AndroidVisibilityValues = { PRIVATE: 0, PUBLIC: 1, SECRET: -1 };

export interface PushNotification extends Omit<Notification, 'title' | 'body'> {
  title: string;
  body: string;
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

const importanceValues: Record<
  NonNullable<NotificationServiceOptions['importance']>,
  AndroidImportance
> = {
  default: AndroidImportanceValues.DEFAULT as AndroidImportance,
  high: AndroidImportanceValues.HIGH as AndroidImportance,
  low: AndroidImportanceValues.LOW as AndroidImportance,
  min: AndroidImportanceValues.MIN as AndroidImportance,
  none: AndroidImportanceValues.NONE as AndroidImportance,
};

const visibilityValues: Record<
  NonNullable<NotificationServiceOptions['visibility']>,
  AndroidVisibility
> = {
  private: AndroidVisibilityValues.PRIVATE as AndroidVisibility,
  public: AndroidVisibilityValues.PUBLIC as AndroidVisibility,
  secret: AndroidVisibilityValues.SECRET as AndroidVisibility,
};

/** Manages notification permissions and device notifications for the host app. */
class NotificationService {
  private readonly defaultChannelId = 'nuechat-messages';
  private defaultIcon?: string;
  private initialized = false;

  async requestPermission(): Promise<NotificationSettings> {
    return getNotifee().requestPermission();
  }

  async initialize(
    options: NotificationServiceOptions = {}
  ): Promise<NotificationSettings> {
    this.defaultIcon = options.icon ?? this.defaultIcon;
    const settings = await this.requestPermission();

    if (settings.authorizationStatus === 0) {
      return settings;
    }

    await getNotifee().createChannel({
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
    });
    this.initialized = true;
    return settings;
  }

  async display(
    notification: PushNotification,
    options: Pick<NotificationServiceOptions, 'channelId'> = {}
  ): Promise<string> {
    if (!this.initialized) {
      await this.initialize(options);
    }

    return getNotifee().displayNotification({
      ...notification,
      android: {
        channelId: options.channelId ?? this.defaultChannelId,
        ...(this.defaultIcon ? { smallIcon: this.defaultIcon } : {}),
        pressAction: { id: 'default' },
        ...notification.android,
      },
      ios: {
        sound: 'default',
        ...notification.ios,
      },
    });
  }

  cancel(notificationId: string): Promise<void> {
    return getNotifee().cancelNotification(notificationId);
  }

  registerBackgroundHandler(): void {
    getNotifee().onBackgroundEvent(
      async ({ type, detail }: { type: any; detail: any }) => {
        // Optional: Handle user interaction like a notification press or quick reply action
        console.log('Background event received: ', type, detail);

        // The handler expects a resolved Promise when finished
        return Promise.resolve();
      }
    );
  }
}

export const notificationService = new NotificationService();
export default notificationService;
