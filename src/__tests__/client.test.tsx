import { render } from '@testing-library/react-native';
import { NueChatSDK } from '../client';
import type { SDKConfig, UserData } from '../types';
import { WebWidgetView } from '../components/WebWidgetView';

// Mock WebWidgetView for React Native
jest.mock('../components/WebWidgetView', () => ({
  WebWidgetView: jest.fn(() => null),
}));

describe('NueChatSDK (React Native)', () => {
  let sdk: NueChatSDK;

  const defaultConfig: SDKConfig = {
    apiKey: 'test-api-key',
  };

  const validUser: UserData = {
    id: 'user-1',
    email: 'test@example.com',
  };

  beforeEach(() => {
    // Reset singleton state manually
    sdk = new NueChatSDK();
    sdk.isInitialized = false;
  });

  describe('initialize()', () => {
    it('initializes correctly with valid config', () => {
      sdk.initialize(defaultConfig);
      expect(sdk.isInitialized).toBe(true);
    });

    it('throws if apiKey is missing', () => {
      expect(() => sdk.initialize({} as SDKConfig)).toThrow(
        'API key is required to initialize the SDK.'
      );
    });

    it('overrides default URL if provided', () => {
      sdk.initialize({
        apiKey: 'abc',
        url: 'https://custom-url.com',
      });

      render(sdk.Page());

      expect(WebWidgetView).toHaveBeenCalledWith(
        expect.objectContaining({
          url: 'https://custom-url.com',
          apiKey: 'abc',
        }),
        undefined
      );
    });
  });

  describe('registerUser()', () => {
    beforeEach(() => {
      sdk.initialize(defaultConfig);
    });

    it('registers valid user', () => {
      expect(() => sdk.registerUser(validUser)).not.toThrow();
    });

    it('throws if id or email missing', () => {
      expect(() => sdk.registerUser({ id: '', email: '' })).toThrow(
        'User ID and Email are required to register a user.'
      );
    });
  });

  describe('Page()', () => {
    it('throws if SDK not initialized', () => {
      expect(() => sdk.Page()).toThrow(
        'SDK is not initialized. Call initialize() first.'
      );
    });

    it('renders WebWidgetView when initialized', () => {
      sdk.initialize(defaultConfig);

      render(sdk.Page());

      expect(WebWidgetView).toHaveBeenCalled();
      expect(WebWidgetView).toHaveBeenCalledWith(
        expect.objectContaining({
          url: 'https://chat-widget.nuedesk.com/sdk/v1',
          apiKey: 'test-api-key',
        }),
        undefined
      );
    });

    it('throws error for invalid URL', () => {
      sdk.initialize({
        apiKey: 'abc',
        url: 'invalid-url',
      });

      expect(() => sdk.Page()).toThrow('Invalid URL provided.');
    });
  });
});
