import { useSyncExternalStore, type ComponentProps, type JSX } from 'react';
import { DeviceEventEmitter, Platform } from 'react-native';
import { WebWidgetView } from './components/WebWidgetView';
import {
  ChatHost,
  type ChatHostProps,
  type ChatHostState,
} from './components/ChatHost';
import notificationService from './services/notification.service';
import conversationSocketService from './services/conversation.socket.service';
import type {
  ChatIdentity,
  CreatedTicket,
  CreateTicketOptions,
  OpenChatOptions,
  SDKConfig,
  SetPushTokenOptions,
  TicketRequest,
  UserData,
} from './types';

const newId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
const newSessionReset = newId;
/** How long `createTicket()` waits for the chat to file the ticket. */
const TICKET_TIMEOUT_MS = 30 * 1000;

/** The widget, kept in step with `registerUser()` and `setPushToken()`. */
const PageView = ({
  subscribeToIdentity,
  getIdentity,
  ...props
}: Omit<
  ComponentProps<typeof WebWidgetView>,
  'user' | 'push' | 'sessionReset' | 'ref'
> & {
  subscribeToIdentity: (listener: () => void) => () => void;
  getIdentity: () => ChatIdentity;
}) => {
  const { user, push, sessionReset } = useSyncExternalStore(
    subscribeToIdentity,
    getIdentity
  );
  // A new session needs a fresh page.
  return (
    <WebWidgetView
      key={sessionReset ?? 'initial'}
      {...props}
      user={user}
      push={push}
      sessionReset={sessionReset}
    />
  );
};

/**
 * NueChatSDK is a client-side SDK for integrating the NueChat widget.
 * It provides methods to initialize the SDK and register the widget user/customer.
 */
class NueChatSDK {
  private appKey?: string;

  private url: string = 'https://chat-widget.nuedesk.com';
  private socketUrl: string = 'https://api.nuedesk.com';
  private onConversationEvent?: SDKConfig['onConversationEvent'];
  private onClose?: SDKConfig['onClose'];
  private onLinkPress?: SDKConfig['onLinkPress'];
  private activeConversationId?: string;
  private chatListeners = new Set<() => void>();
  private identityListeners = new Set<() => void>();
  private identity: ChatIdentity = {};
  private chatState: ChatHostState = { open: false, ready: false };
  private pendingTickets = new Map<
    string,
    {
      resolve: (ticket: CreatedTicket) => void;
      reject: (error: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();

  public isInitialized: boolean = false;

  /**
   * Initializes the SDK with the provided configuration.
   * @param config - The SDK configuration object.
   */
  initialize = (config: SDKConfig): void => {
    if (!config.appKey) {
      throw new Error('App key is required to initialize the SDK.');
    }
    this.appKey = config.appKey;
    this.url = `${config.url || this.url}/sdk/v1`;
    this.onConversationEvent = config.onConversationEvent;
    this.onClose = config.onClose;
    this.onLinkPress = config.onLinkPress;
    if (config.user) this.registerUser(config.user);
    this.isInitialized = true;
    this.updateChatState({ ready: true });
    void notificationService.initialize().catch(() => undefined);
  };

  /**
   * Validates the provided URL.
   * @param url - The URL to validate.
   * @throws Will throw an error if the URL is invalid.
   */
  private validateUrl(url: string): void {
    try {
      new URL(url); // Throws an error if the URL is invalid
    } catch {
      throw new Error('Invalid URL provided.');
    }
  }

  /**
   * Retrieves the app key if the SDK is initialized.
   * @returns The app key.
   * @throws Will throw an error if the SDK is not initialized.
   *
   */
  private getAppKey(): string {
    if (!this.isInitialized) {
      throw new Error(
        'SDK is not initialized. Please call initialize() first.'
      );
    }
    return this.appKey!;
  }

  /**
   * Returns the URL of the widget.
   * @returns The URL of the widget.
   */
  getWidgetUrl(): string {
    this.validateUrl(this.url);
    if (!this.isInitialized) {
      throw new Error('SDK is not initialized. Call initialize() first.');
    }
    return `${this.url}/${this.getAppKey()}`;
  }

  /**
   * Registers a user with the provided user data.
   * @param userData - The user data object.
   */
  registerUser = (userData: UserData): void => {
    if (!userData.id || !userData.email) {
      throw new Error('User ID and Email are required to register a user.');
    }
    const previous = this.identity.user;
    // A different person on this device: don't show them the previous chats.
    const switched = !!previous && String(previous.id) !== String(userData.id);
    this.updateIdentity(
      switched
        ? { user: userData, sessionReset: newSessionReset() }
        : { user: userData }
    );
  };

  /**
   * Call when the user signs out of your app. Forgets the registered user and
   * starts a new chat session, so the next person on this device doesn't see
   * their conversations or get notified about their replies. The push token
   * stays registered, for the new session.
   */
  logout = (): void => {
    if (this.chatState.open) this.updateChatState({ open: false });
    // Not for the next user: they'd be filed as the signed-out one.
    [...this.pendingTickets.keys()].forEach((id) =>
      this.settleTicket(
        id,
        new Error('The user signed out before the ticket was created.')
      )
    );
    this.updateIdentity({ user: undefined, sessionReset: newSessionReset() });
  };

  /**
   * Lets support replies reach this device as push notifications, including
   * when the app is in the background or closed. Pass the device token from
   * your push library; pass `null` to stop push notifications on this device.
   */
  setPushToken = (
    token: string | null,
    options: SetPushTokenOptions = {}
  ): void => {
    const platform = Platform.OS === 'ios' ? 'ios' : 'android';
    const provider = options.provider ?? (platform === 'ios' ? 'apns' : 'fcm');
    const current = this.identity.push;
    if (
      current &&
      current.token === token &&
      current.provider === provider &&
      current.platform === platform
    )
      return;
    this.updateIdentity({ push: { token, provider, platform } });
  };

  /** Whether a notification (by its data) is a chat message from NueChat. */
  isChatNotification = (data?: Record<string, unknown> | null): boolean =>
    data?.nuechat === '1' || data?.nuechat === 1 || data?.nuechat === true;

  /**
   * Opens the chat when the user taps a NueChat push notification. Call it
   * from your push library's "notification opened" handler; it returns `false`
   * (and does nothing) for other notifications. Needs `<NueChatSDK.Host />`.
   */
  handleNotificationOpen = (data?: Record<string, unknown> | null): boolean => {
    if (!this.isChatNotification(data)) return false;
    this.openChat();
    return true;
  };

  /**
   * Returns the WebWidgetView component.
   * @returns A React component for the web widget.
   */
  Page = (): JSX.Element => {
    this.validateUrl(this.url);
    if (!this.isInitialized) {
      throw new Error('SDK is not initialized. Call initialize() first.');
    }
    return (
      <PageView
        {...this.getWidgetProps()}
        subscribeToIdentity={this.subscribeToIdentity}
        getIdentity={this.getIdentity}
      />
    );
  };

  /**
   * Renders the chat as a full-screen layer that opens when `openChat()` is
   * called. It preloads in the background, so opening is instant. Mount it once,
   * last, at the root of the app so it covers everything.
   */
  Host = (props: ChatHostProps): JSX.Element => (
    <ChatHost
      {...props}
      subscribe={this.subscribeToChat}
      getState={this.getChatState}
      close={this.closeChat}
      getWidgetProps={this.getWidgetProps}
      subscribeToIdentity={this.subscribeToIdentity}
      getIdentity={this.getIdentity}
    />
  );

  /**
   * Opens the chat from anywhere in the app. Requires `<NueChatSDK.Host />` to
   * be mounted. With `message`, it goes straight to a conversation with the
   * message filled in, for the user to send.
   */
  openChat = (options: OpenChatOptions = {}): void => {
    this.getWidgetUrl(); // Same checks as Page: initialized and a valid URL.
    if (this.chatListeners.size === 0) {
      console.warn(
        '[NueChatSDK] openChat() was called but <NueChatSDK.Host /> is not mounted.'
      );
    }
    const message = options.message?.trim();
    this.updateChatState(
      message
        ? { open: true, openRequest: { id: newId(), message } }
        : { open: true }
    );
  };

  /** Closes the chat opened with `openChat()`. */
  closeChat = (): void => {
    this.updateChatState({ open: false, openRequest: undefined });
  };

  /**
   * Files a support ticket for the registered user, without opening the chat.
   * The user must be registered with a `userHash` (see "Verify the user"), and
   * `<NueChatSDK.Host />` must be mounted: the chat files it, in the background.
   * Resolves with the new ticket; rejects with the reason if it can't be filed.
   */
  createTicket = ({
    subject,
    message,
  }: CreateTicketOptions): Promise<CreatedTicket> => {
    try {
      this.getWidgetUrl(); // Initialized, with a valid URL.
    } catch (error) {
      return Promise.reject(error);
    }
    const user = this.identity.user;
    if (!user?.email || !user.userHash) {
      return Promise.reject(
        new Error(
          'createTicket() needs a verified user: call registerUser() with a userHash first.'
        )
      );
    }
    if (!subject?.trim() || !message?.trim()) {
      return Promise.reject(
        new Error('createTicket() needs a subject and a message.')
      );
    }
    if (this.chatListeners.size === 0) {
      return Promise.reject(
        new Error('createTicket() needs <NueChatSDK.Host /> to be mounted.')
      );
    }

    const request: TicketRequest = {
      id: newId(),
      subject: subject.trim(),
      message: message.trim(),
    };
    return new Promise<CreatedTicket>((resolve, reject) => {
      const timer = setTimeout(
        () =>
          this.settleTicket(
            request.id,
            new Error('Timed out while creating the ticket. Try again.')
          ),
        TICKET_TIMEOUT_MS
      );
      this.pendingTickets.set(request.id, { resolve, reject, timer });
      this.updateChatState({
        ticketRequests: [...(this.chatState.ticketRequests ?? []), request],
      });
    });
  };

  /** Whether the chat opened with `openChat()` is currently showing. */
  isChatOpen = (): boolean => this.chatState.open;

  /** Settles a `createTicket()` call with the ticket, or the error. */
  private settleTicket(id: string, result: CreatedTicket | Error): void {
    const pending = this.pendingTickets.get(id);
    if (!pending) return;
    this.pendingTickets.delete(id);
    clearTimeout(pending.timer);
    const remaining = (this.chatState.ticketRequests ?? []).filter(
      (request) => request.id !== id
    );
    this.updateChatState({
      ticketRequests: remaining.length ? remaining : undefined,
    });
    if (result instanceof Error) pending.reject(result);
    else pending.resolve(result);
  }

  private updateChatState(change: Partial<ChatHostState>): void {
    const next = { ...this.chatState, ...change };
    if (
      next.open === this.chatState.open &&
      next.ready === this.chatState.ready &&
      next.openRequest === this.chatState.openRequest &&
      next.ticketRequests === this.chatState.ticketRequests
    )
      return;
    this.chatState = next;
    this.chatListeners.forEach((listener) => listener());
  }

  private getChatState = (): ChatHostState => this.chatState;

  private subscribeToChat = (listener: () => void) => {
    this.chatListeners.add(listener);
    return () => {
      this.chatListeners.delete(listener);
    };
  };

  private updateIdentity(change: Partial<ChatIdentity>): void {
    this.identity = { ...this.identity, ...change };
    // A chat that's already loaded (e.g. preloaded by the Host) picks it up too.
    this.identityListeners.forEach((listener) => listener());
  }

  private getIdentity = (): ChatIdentity => this.identity;

  private subscribeToIdentity = (listener: () => void) => {
    this.identityListeners.add(listener);
    return () => {
      this.identityListeners.delete(listener);
    };
  };

  private getWidgetProps = () => ({
    url: this.url,
    appKey: this.getAppKey(),
    onMessageReceived: this.handleWidgetMessage,
    onLinkPress: this.onLinkPress,
  });

  /**
   * Leaves the chat and returns to the host app. A chat opened with
   * `openChat()` just closes (hides) itself. Otherwise uses the host's `onClose` when
   * provided; otherwise simulates a hardware back press on Android so the host's
   * back handling (e.g. react-navigation) runs. iOS has no back event to simulate.
   */
  private requestClose = (): void => {
    if (this.chatState.open) {
      this.closeChat();
      return;
    }
    if (this.onClose) {
      this.onClose();
      return;
    }
    if (Platform.OS === 'android') {
      // BackHandler listens for this event; emitting it runs the same chain as
      // the hardware back button, falling back to the system default.
      DeviceEventEmitter.emit('hardwareBackPress');
      return;
    }
    console.warn(
      '[NueChatSDK] Close requested but no onClose handler was provided to initialize().'
    );
  };

  private handleWidgetMessage = (event: any): void => {
    if (event?.type === 'TICKET_RESULT' && event.id) {
      this.settleTicket(
        String(event.id),
        event.ok && event.ticket?.id
          ? {
              id: Number(event.ticket.id),
              ticketNumber: String(event.ticket.ticketNumber),
            }
          : new Error(event.message || 'Could not create the ticket.')
      );
      return;
    }

    if (event?.type === 'CLOSE_WIDGET') {
      this.requestClose();
      return;
    }

    if (event?.type === 'ACTIVE_CONVERSATION_CHANGED') {
      const nextConversationId = event.conversationId
        ? String(event.conversationId)
        : undefined;

      // Keep the latest conversation locally and avoid reconnecting when the
      // WebView sends the same conversation ID more than once.
      if (nextConversationId === this.activeConversationId) {
        return;
      }
      this.activeConversationId = nextConversationId;

      if (this.socketUrl && nextConversationId) {
        conversationSocketService.connect(this.socketUrl, nextConversationId, {
          onMessageSent: (data) => {
            this.onConversationEvent?.({ type: 'message.sent', data });
          },
          onConversationUpdated: (data) =>
            this.onConversationEvent?.({
              type: 'conversation.updated',
              data,
            }),
        });
      } else if (!nextConversationId) {
        conversationSocketService.disconnect();
      }
      return;
    }

    if (event?.type !== 'SUPPORT_MESSAGE_RECEIVED' || !event.message) {
      return;
    }
  };

  registerBackgroundEventHandler = () => {
    void notificationService.registerBackgroundHandler();
  };
}

// Export a singleton instance of the SDK
const instance = new NueChatSDK();
export { NueChatSDK };
export default instance;
