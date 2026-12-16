import { act, render } from '@testing-library/react-native';
import { useEffect, useImperativeHandle } from 'react';
import {
  Animated,
  BackHandler,
  DeviceEventEmitter,
  Platform,
} from 'react-native';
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
    appKey: 'test-api-key',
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

    it('throws if appKey is missing', () => {
      expect(() => sdk.initialize({} as SDKConfig)).toThrow(
        'App key is required to initialize the SDK.'
      );
    });

    it('overrides default URL if provided', () => {
      sdk.initialize({
        appKey: 'abc',
        url: 'https://custom-url.com',
      });

      render(sdk.Page());

      // The SDK appends its widget path to the workspace URL.
      expect(WebWidgetView).toHaveBeenCalledWith(
        expect.objectContaining({
          url: 'https://custom-url.com/sdk/v1',
          appKey: 'abc',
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

  describe('push notifications', () => {
    const widgetMock = WebWidgetView as unknown as jest.Mock;
    const lastPush = () => widgetMock.mock.calls.at(-1)[0].push;
    const originalOS = Platform.OS;

    beforeEach(() => {
      widgetMock.mockClear();
      sdk.initialize(defaultConfig);
    });

    afterEach(() => {
      Platform.OS = originalOS;
      jest.restoreAllMocks();
    });

    it('sends the push token to the chat, as APNs on iOS by default', () => {
      Platform.OS = 'ios';
      render(sdk.Page());
      expect(lastPush()).toBeUndefined();

      act(() => sdk.setPushToken('apns-token'));

      expect(lastPush()).toEqual({
        token: 'apns-token',
        provider: 'apns',
        platform: 'ios',
      });
    });

    it('defaults to FCM on Android and accepts an FCM token on iOS', () => {
      Platform.OS = 'android';
      sdk.setPushToken('fcm-token');
      render(sdk.Page());
      expect(lastPush()).toEqual({
        token: 'fcm-token',
        provider: 'fcm',
        platform: 'android',
      });

      Platform.OS = 'ios';
      act(() => sdk.setPushToken('fcm-ios-token', { provider: 'fcm' }));
      expect(lastPush()).toEqual({
        token: 'fcm-ios-token',
        provider: 'fcm',
        platform: 'ios',
      });
    });

    it('passes null to stop push notifications', () => {
      sdk.setPushToken('token');
      sdk.setPushToken(null);
      render(sdk.Page());

      expect(lastPush()).toEqual(expect.objectContaining({ token: null }));
    });

    it('recognises its own notifications', () => {
      expect(
        sdk.isChatNotification({ nuechat: '1', conversationId: '4' })
      ).toBe(true);
      expect(sdk.isChatNotification({ other: 'x' })).toBe(false);
      expect(sdk.isChatNotification(undefined)).toBe(false);
    });

    it('opens the chat for its own notifications only', () => {
      jest.spyOn(console, 'warn').mockImplementation(() => {});

      expect(sdk.handleNotificationOpen({ other: 'x' })).toBe(false);
      expect(sdk.isChatOpen()).toBe(false);

      expect(sdk.handleNotificationOpen({ nuechat: '1' })).toBe(true);
      expect(sdk.isChatOpen()).toBe(true);
    });
  });

  describe('registered user in the chat', () => {
    const widgetMock = WebWidgetView as unknown as jest.Mock;
    const lastUser = () => widgetMock.mock.calls.at(-1)[0].user;

    beforeEach(() => widgetMock.mockClear());
    afterEach(() => jest.restoreAllMocks());

    it('passes a user registered before the chat renders', () => {
      sdk.initialize(defaultConfig);
      sdk.registerUser(validUser);

      render(sdk.Page());

      expect(lastUser()).toEqual(validUser);
    });

    it('updates an already rendered chat when a user registers', () => {
      sdk.initialize(defaultConfig);
      render(sdk.Page());
      expect(lastUser()).toBeUndefined();

      act(() => sdk.registerUser(validUser));

      expect(lastUser()).toEqual(validUser);
    });

    it('updates the preloaded Host chat when a user registers', () => {
      // start() trips a React version check in this Jest setup (see Host tests).
      jest
        .spyOn(Animated, 'timing')
        .mockImplementation((value: any, config: any) => ({
          start: () => value.setValue(config.toValue),
          stop: () => {},
          reset: () => {},
        }));
      sdk.initialize(defaultConfig);
      render(<sdk.Host />);

      act(() => sdk.registerUser(validUser));

      expect(lastUser()).toEqual(validUser);
    });

    it('registers the user from initialize({ user })', () => {
      sdk.initialize({ ...defaultConfig, user: validUser });

      render(sdk.Page());

      expect(lastUser()).toEqual(validUser);
    });
  });

  describe('logout()', () => {
    const widgetMock = WebWidgetView as unknown as jest.Mock;
    const lastProps = () => widgetMock.mock.calls.at(-1)[0];
    const otherUser = { ...validUser, id: 'other-user', email: 'b@x.com' };

    beforeEach(() => widgetMock.mockClear());

    it('forgets the user and starts a new chat session', () => {
      sdk.initialize(defaultConfig);
      sdk.registerUser(validUser);
      render(sdk.Page());
      expect(lastProps().sessionReset).toBeUndefined();

      act(() => sdk.logout());

      expect(lastProps().user).toBeUndefined();
      expect(lastProps().sessionReset).toEqual(expect.any(String));
    });

    it('keeps the push token for the new session', () => {
      sdk.initialize(defaultConfig);
      sdk.setPushToken('device-token');
      render(sdk.Page());

      act(() => sdk.logout());

      expect(lastProps().push).toEqual(
        expect.objectContaining({ token: 'device-token' })
      );
    });

    it('uses a new session id on every logout', () => {
      sdk.initialize(defaultConfig);
      render(sdk.Page());

      act(() => sdk.logout());
      const first = lastProps().sessionReset;
      act(() => sdk.logout());

      expect(lastProps().sessionReset).not.toBe(first);
    });

    it('starts a new session when a different user registers', () => {
      sdk.initialize(defaultConfig);
      sdk.registerUser(validUser);
      render(sdk.Page());

      act(() => sdk.registerUser(otherUser));

      expect(lastProps().user).toEqual(otherUser);
      expect(lastProps().sessionReset).toEqual(expect.any(String));
    });

    it('keeps the session when a logged-out user signs in', () => {
      sdk.initialize(defaultConfig);
      render(sdk.Page());

      act(() => sdk.registerUser(validUser));
      act(() => sdk.registerUser({ ...validUser, firstName: 'Updated' }));

      expect(lastProps().sessionReset).toBeUndefined();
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
          appKey: 'test-api-key',
        }),
        undefined
      );
    });

    it('throws error for invalid URL', () => {
      sdk.initialize({
        appKey: 'abc',
        url: 'invalid-url',
      });

      expect(() => sdk.Page()).toThrow('Invalid URL provided.');
    });
  });

  describe('links', () => {
    it('passes the host onLinkPress handler to the widget view', () => {
      const onLinkPress = jest.fn();
      sdk.initialize({ ...defaultConfig, onLinkPress });

      render(sdk.Page());

      expect(WebWidgetView).toHaveBeenLastCalledWith(
        expect.objectContaining({ onLinkPress }),
        undefined
      );
    });
  });

  describe('close button (CLOSE_WIDGET)', () => {
    const sendWidgetMessage = (message: any) => {
      render(sdk.Page());
      const props = (WebWidgetView as unknown as jest.Mock).mock.calls.at(
        -1
      )[0];
      props.onMessageReceived(message);
    };
    const originalOS = Platform.OS;

    afterEach(() => {
      Platform.OS = originalOS;
      jest.restoreAllMocks();
    });

    it('calls the host onClose handler when provided', () => {
      const onClose = jest.fn();
      const emit = jest.spyOn(DeviceEventEmitter, 'emit');
      sdk.initialize({ ...defaultConfig, onClose });

      sendWidgetMessage({ type: 'CLOSE_WIDGET' });

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(emit).not.toHaveBeenCalledWith('hardwareBackPress');
    });

    it('simulates a hardware back press on Android without onClose', () => {
      Platform.OS = 'android';
      const emit = jest.spyOn(DeviceEventEmitter, 'emit');
      sdk.initialize(defaultConfig);

      sendWidgetMessage({ type: 'CLOSE_WIDGET' });

      expect(emit).toHaveBeenCalledWith('hardwareBackPress');
    });

    it('warns on iOS without onClose', () => {
      Platform.OS = 'ios';
      const emit = jest.spyOn(DeviceEventEmitter, 'emit');
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      sdk.initialize(defaultConfig);

      sendWidgetMessage({ type: 'CLOSE_WIDGET' });

      expect(emit).not.toHaveBeenCalledWith('hardwareBackPress');
      expect(warn).toHaveBeenCalled();
    });
  });

  describe('Host + openChat()/closeChat()', () => {
    const widgetMock = WebWidgetView as unknown as jest.Mock;
    const lastWidgetProps = () => widgetMock.mock.calls.at(-1)[0];
    let mounts: number;
    let goBack: jest.Mock;
    let backHandlers: Array<() => boolean>;

    beforeEach(() => {
      mounts = 0;
      goBack = jest.fn(() => false);
      backHandlers = [];
      widgetMock.mockClear();
      // Count real mounts (a rebuild remounts) and expose the back handle.
      widgetMock.mockImplementation(({ ref }: any) => {
        useEffect(() => {
          mounts += 1;
        }, []);
        useImperativeHandle(ref, () => ({ goBack }));
        return null;
      });
      // Animations aren't under test (and start() trips a React version check
      // in this Jest setup): jump straight to the end value.
      jest
        .spyOn(Animated, 'timing')
        .mockImplementation((value: any, config: any) => ({
          start: () => value.setValue(config.toValue),
          stop: () => {},
          reset: () => {},
        }));
      jest
        .spyOn(BackHandler, 'addEventListener')
        .mockImplementation((_event, handler: any) => {
          backHandlers.push(handler);
          return {
            remove: () => {
              backHandlers = backHandlers.filter((h) => h !== handler);
            },
          };
        });
    });

    afterEach(() => {
      widgetMock.mockImplementation(() => null);
      jest.useRealTimers();
      jest.restoreAllMocks();
    });

    const layer = (screen: ReturnType<typeof render>) =>
      screen.getByTestId('nuechat-host', { includeHiddenElements: true });

    it('preloads the chat hidden once the SDK is initialized', () => {
      sdk.initialize(defaultConfig);
      const screen = render(<sdk.Host />);

      expect(mounts).toBe(1);
      expect(lastWidgetProps()).toEqual(
        expect.objectContaining({
          url: 'https://chat-widget.nuedesk.com/sdk/v1',
          appKey: 'test-api-key',
          active: false,
          handleBackPress: false,
        })
      );
      expect(layer(screen).props.pointerEvents).toBe('none');
    });

    it('waits for initialize() when mounted before it', () => {
      render(<sdk.Host />);
      expect(mounts).toBe(0);

      act(() => sdk.initialize(defaultConfig));

      expect(mounts).toBe(1);
    });

    it('opens and closes without reloading the chat', () => {
      sdk.initialize(defaultConfig);
      const screen = render(<sdk.Host />);

      act(() => sdk.openChat());

      expect(sdk.isChatOpen()).toBe(true);
      expect(lastWidgetProps().active).toBe(true);
      expect(layer(screen).props.pointerEvents).toBe('auto');

      act(() => sdk.closeChat());

      expect(sdk.isChatOpen()).toBe(false);
      expect(lastWidgetProps().active).toBe(false);
      expect(layer(screen).props.pointerEvents).toBe('none');
      expect(mounts).toBe(1);
    });

    it('loads on first open with preload={false}, then stays loaded', () => {
      sdk.initialize(defaultConfig);
      render(<sdk.Host preload={false} />);
      expect(mounts).toBe(0);

      act(() => sdk.openChat());
      act(() => sdk.closeChat());

      expect(mounts).toBe(1);
      expect(widgetMock).toHaveBeenCalled();
    });

    it('rebuilds the hidden chat every 20 minutes', () => {
      jest.useFakeTimers();
      sdk.initialize(defaultConfig);
      render(<sdk.Host />);

      act(() => jest.advanceTimersByTime(20 * 60 * 1000));

      expect(mounts).toBe(2);
    });

    it('never rebuilds while open, and rebuilds shortly after closing if due', () => {
      jest.useFakeTimers();
      sdk.initialize(defaultConfig);
      render(<sdk.Host />);
      act(() => sdk.openChat());

      act(() => jest.advanceTimersByTime(30 * 60 * 1000));
      expect(mounts).toBe(1);

      act(() => sdk.closeChat());
      act(() => jest.advanceTimersByTime(999));
      expect(mounts).toBe(1);
      act(() => jest.advanceTimersByTime(1));
      expect(mounts).toBe(2);
    });

    it('respects a custom refreshInterval, and 0 disables it', () => {
      jest.useFakeTimers();
      sdk.initialize(defaultConfig);
      const screen = render(<sdk.Host refreshInterval={5 * 60 * 1000} />);

      act(() => jest.advanceTimersByTime(5 * 60 * 1000));
      expect(mounts).toBe(2);

      screen.rerender(<sdk.Host refreshInterval={0} />);
      act(() => jest.advanceTimersByTime(60 * 60 * 1000));
      expect(mounts).toBe(2);
    });

    it('closes the chat (not onClose) when the close button is tapped', () => {
      const onClose = jest.fn();
      sdk.initialize({ ...defaultConfig, onClose });
      render(<sdk.Host />);
      act(() => sdk.openChat());

      act(() => lastWidgetProps().onMessageReceived({ type: 'CLOSE_WIDGET' }));

      expect(sdk.isChatOpen()).toBe(false);
      expect(onClose).not.toHaveBeenCalled();
    });

    it('handles Android back only while open', () => {
      sdk.initialize(defaultConfig);
      render(<sdk.Host />);
      expect(backHandlers).toHaveLength(0);

      act(() => sdk.openChat());
      expect(backHandlers).toHaveLength(1);

      // Not on the widget's home screen: step back inside the chat.
      goBack.mockReturnValueOnce(true);
      act(() => {
        expect(backHandlers[0]!()).toBe(true);
      });
      expect(sdk.isChatOpen()).toBe(true);

      // On the home screen: close the chat.
      act(() => {
        expect(backHandlers[0]!()).toBe(true);
      });
      expect(sdk.isChatOpen()).toBe(false);
      expect(backHandlers).toHaveLength(0);
    });

    it('throws if the SDK is not initialized', () => {
      expect(() => sdk.openChat()).toThrow(
        'SDK is not initialized. Call initialize() first.'
      );
    });

    it('warns when no Host is mounted', () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      sdk.initialize(defaultConfig);

      sdk.openChat();

      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('<NueChatSDK.Host /> is not mounted')
      );
    });
  });
});
