export interface NueChatSdkRef {
  register: (userData: { id: string; email: string }) => void;
  initialize: () => void;
}

export interface SDKConfig {
  url?: string;
  appKey: string;
  platformKeys?: {
    ios?: string;
    android?: string;
  };
  user?: UserData;
  onConversationEvent?: (event: {
    type: 'message.sent' | 'conversation.updated';
    data: any;
  }) => void;
  /**
   * Called when the user taps the close button on the chat home screen.
   * Use it to leave the chat screen (e.g. `navigation.goBack()`).
   * If omitted, Android simulates a hardware back press; iOS does nothing.
   */
  onClose?: () => void;
  /**
   * Called when the user taps a link inside the chat (e.g. in an article).
   * Use it to open links your own way, such as an in-app browser.
   * If omitted, links open with the system handler (`Linking.openURL`).
   */
  onLinkPress?: (url: string) => void;
}

export interface UserData {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  phoneCode?: string;
  phone?: string;
  /**
   * Proves the user is who the app says, so the chat can show their
   * conversations from other devices and from before they signed out.
   * Computed by your server, never in the app: HMAC-SHA256 of `email`, keyed
   * with your Mobile SDK app secret, as hex.
   */
  userHash?: string;
}

/** A device push token passed to `setPushToken()`, as sent to the chat. */
export interface PushRegistration {
  /** `null` stops push notifications to this device (e.g. on sign-out). */
  token: string | null;
  provider: 'apns' | 'fcm';
  platform: 'ios' | 'android';
}

export interface SetPushTokenOptions {
  /**
   * Where the token comes from: `apns` for a raw APNs device token (iOS) or
   * `fcm` for a Firebase Cloud Messaging token (Android, or iOS apps that use
   * Firebase). Defaults to `apns` on iOS and `fcm` on Android.
   */
  provider?: 'apns' | 'fcm';
}

/** Who the chat is for: the registered user and this device's push token. */
export interface ChatIdentity {
  user?: UserData;
  /** `undefined` until `setPushToken()` is called. */
  push?: PushRegistration;
  /** Changes when the chat must start a new session (logout or a user change). */
  sessionReset?: string;
}
