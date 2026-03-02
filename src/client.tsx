import type { JSX } from 'react';
import { WebWidgetView } from './components/WebWidgetView';
import type { SDKConfig, UserData } from './types';

/**
 * NueChatSDK is a client-side SDK for integrating the NueChat widget.
 * It provides methods to initialize the SDK and register the widget user/customer.
 */
class NueChatSDK {
  private apiKey?: string;

  private url: string = 'https://chat-widget.nuedesk.com/sdk/v1';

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
    this.isInitialized = true;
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
    return <WebWidgetView url={this.url} apiKey={this.getApiKey()} />;
  };
}

// Export a singleton instance of the SDK
const instance = new NueChatSDK();
export { NueChatSDK };
export default instance;
