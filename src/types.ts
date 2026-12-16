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
  /**
   * Called with the events of the conversation open in the chat: new messages
   * (`message.sent`) and changes such as its status (`conversation.updated`).
   * They come from the loaded chat, so with `NueChatSDK.Page` only while it's
   * on screen.
   */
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
  /**
   * Extra details to save on the user's contact, shown to your team with their
   * conversations and tickets. Flat key/value pairs: at most 50 keys, keys up
   * to 100 characters, text values up to 1000. Sent when the user starts a chat
   * or files a ticket. It updates a contact that already exists only for a user
   * verified with `userHash`.
   */
  metadata?: Record<string, string | number | boolean | null>;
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

export interface OpenChatOptions {
  /**
   * Text to put in the message box, for the user to review and send. The chat
   * continues their open conversation, or starts a new one. Outside business
   * hours it fills in the ticket form instead.
   */
  message?: string;
}

/** A request from `openChat({ message })`, delivered to the chat once. */
export interface OpenChatRequest {
  id: string;
  message: string;
}

export interface CreateTicketOptions {
  subject: string;
  /** The ticket's first message. */
  message: string;
}

/** A `createTicket()` call, filed by the chat page. */
export interface TicketRequest extends CreateTicketOptions {
  id: string;
}

export interface CreatedTicket {
  id: number;
  ticketNumber: string;
}
