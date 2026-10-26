import type { JSX } from 'react';
import { WebWidgetView } from './components/WebWidgetView';
import notificationService from './services/notification.service';
import conversationSocketService from './services/conversation.socket.service';
import type { SDKConfig, UserData } from './types';

/**
 * NueChatSDK is a client-side SDK for integrating the NueChat widget.
 * It provides methods to initialize the SDK and register the widget user/customer.
 */
class NueChatSDK {
  private apiKey?: string;

  private url: string = 'https://chat-widget.nuedesk.com/sdk/v1';
  private socketUrl: string = 'https://api.nuedesk.com';
  private onConversationEvent?: SDKConfig['onConversationEvent'];
  private activeConversationId?: string;

  public isInitialized: boolean = false;

  protected user?: UserData;

  /**
   * Initializes the SDK with the provided configuration.
   * @param config - The SDK configuration object.
   */
  initialize = (config: SDKConfig): void => {
    if (!config.apiKey) {
      throw new Error('API key is required to initialize the SDK.');
    }
    this.apiKey = config.apiKey;
    this.url = config.url || this.url;
    this.onConversationEvent = config.onConversationEvent;
    this.isInitialized = true;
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
   * Retrieves the API key if the SDK is initialized.
   * @returns The API key.
   * @throws Will throw an error if the SDK is not initialized.
   *
   */
  private getApiKey(): string {
    if (!this.isInitialized) {
      throw new Error(
        'SDK is not initialized. Please call initialize() first.'
      );
    }
    return this.apiKey!;
  }

  /**
   * Registers a user with the provided user data.
   * @param userData - The user data object.
   */
  registerUser = (userData: UserData): void => {
    if (!userData.id || !userData.email) {
      throw new Error('User ID and Email are required to register a user.');
    }
    this.user = userData;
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
      <WebWidgetView
        url={this.url}
        apiKey={this.getApiKey()}
        onMessageReceived={this.handleWidgetMessage}
      />
    );
  };

  private handleWidgetMessage = (event: any): void => {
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
            void notificationService.display({
              title: 'New support message',
              body: data.message?.content ?? 'You have a new message.',
              data: { conversationId: String(data.conversation?.id ?? '') },
            });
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
