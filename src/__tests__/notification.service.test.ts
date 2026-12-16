export {};

const mockNative = {
  requestPermission: jest.fn(),
  createChannel: jest.fn(),
  display: jest.fn(),
  cancel: jest.fn(),
  takeOpenedNotification: jest.fn(),
  addListener: jest.fn(),
  removeListeners: jest.fn(),
};
let mockModule: typeof mockNative | null = mockNative;

jest.mock('../NativeNueChatNotifications', () => ({
  __esModule: true,
  get default() {
    return mockModule;
  },
}));

// Fresh service per test: it keeps initialized/warned state.
type Service = typeof import('../services/notification.service').default;

const loadService = (): Service => {
  let service: Service;
  jest.isolateModules(() => {
    service = require('../services/notification.service').default;
  });
  return service!;
};

describe('notification service', () => {
  beforeEach(() => {
    mockModule = mockNative;
    jest.clearAllMocks();
    mockNative.requestPermission.mockResolvedValue(true);
    mockNative.createChannel.mockResolvedValue(undefined);
    mockNative.display.mockImplementation(
      async (json: string) => JSON.parse(json).id
    );
    mockNative.cancel.mockResolvedValue(undefined);
  });

  it('creates the channel with defaults once permission is granted', async () => {
    const service = loadService();

    await expect(service.initialize()).resolves.toEqual({
      authorizationStatus: 1,
    });

    expect(JSON.parse(mockNative.createChannel.mock.calls[0][0])).toEqual({
      id: 'nuechat-messages',
      name: 'NueChat messages',
      importance: 4,
      sound: 'default',
      vibration: true,
      vibrationPattern: [300, 500],
      lights: true,
      lightColor: '#2196F3',
      badge: true,
      visibility: 0,
    });
  });

  it('skips the channel when permission is denied', async () => {
    mockNative.requestPermission.mockResolvedValue(false);
    const service = loadService();

    await expect(service.initialize()).resolves.toEqual({
      authorizationStatus: 0,
    });
    expect(mockNative.createChannel).not.toHaveBeenCalled();
  });

  it('maps custom channel options to Android values', async () => {
    const service = loadService();

    await service.initialize({
      importance: 'low',
      visibility: 'secret',
      channelId: 'support',
    });

    const channel = JSON.parse(mockNative.createChannel.mock.calls[0][0]);
    expect(channel).toEqual(
      expect.objectContaining({ id: 'support', importance: 2, visibility: -1 })
    );
  });

  it('displays a notification, initializing first, with stringified data', async () => {
    const service = loadService();

    const id = await service.display({
      id: 'abc',
      title: 'New support message',
      body: 'Hello',
      data: { conversationId: '42', meta: { a: 1 }, skipped: undefined },
    });

    expect(id).toBe('abc');
    expect(mockNative.createChannel).toHaveBeenCalledTimes(1);
    expect(JSON.parse(mockNative.display.mock.calls[0][0])).toEqual({
      id: 'abc',
      title: 'New support message',
      body: 'Hello',
      data: { conversationId: '42', meta: '{"a":1}' },
      channelId: 'nuechat-messages',
      sound: 'default',
    });
  });

  it('generates an id and uses the configured icon and per-notification overrides', async () => {
    const service = loadService();
    await service.initialize({ icon: 'ic_notification' });

    await service.display({
      title: 't',
      body: 'b',
      android: { channelId: 'other' },
      ios: { sound: 'ping.caf' },
    });

    const shown = JSON.parse(mockNative.display.mock.calls[0][0]);
    expect(shown.id).toMatch(/^nuechat-/);
    expect(shown).toEqual(
      expect.objectContaining({
        channelId: 'other',
        smallIcon: 'ic_notification',
        sound: 'ping.caf',
      })
    );
  });

  it('cancels a notification', async () => {
    const service = loadService();
    await service.cancel('abc');
    expect(mockNative.cancel).toHaveBeenCalledWith('abc');
  });

  describe('without the native module (e.g. Expo Go)', () => {
    beforeEach(() => {
      mockModule = null;
    });

    it('does nothing and warns once', async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const service = loadService();

      await expect(service.initialize()).resolves.toEqual({
        authorizationStatus: 0,
      });
      await expect(
        service.display({ id: 'x', title: 't', body: 'b' })
      ).resolves.toBe('x');
      await service.cancel('x');

      expect(warn).toHaveBeenCalledTimes(1);
      warn.mockRestore();
    });
  });

  describe('onOpened', () => {
    const flush = () => new Promise((resolve) => setImmediate(resolve));

    /** A fresh service, sharing one module registry (and React Native) with the test. */
    const loadWithNative = () => {
      jest.resetModules();
      const rn = require('react-native');
      const service: Service =
        require('../services/notification.service').default;
      let appStateChange: ((state: string) => void) | undefined;
      jest
        .spyOn(rn.AppState, 'addEventListener')
        .mockImplementation((_type: any, handler: any) => {
          appStateChange = handler;
          return { remove: jest.fn() } as any;
        });
      return {
        service,
        tap: () => rn.DeviceEventEmitter.emit('NueChatNotificationOpened'),
        foreground: () => appStateChange?.('active'),
      };
    };

    beforeEach(() => {
      mockNative.takeOpenedNotification.mockReset();
      mockNative.takeOpenedNotification.mockResolvedValue(null);
    });

    afterEach(() => jest.restoreAllMocks());

    it('reports the tap that brought the app back', async () => {
      mockNative.takeOpenedNotification.mockResolvedValueOnce(
        JSON.stringify({ nuechat: '1', conversationId: '7' })
      );
      const listener = jest.fn();

      loadWithNative().service.onOpened(listener);
      await flush();

      expect(listener).toHaveBeenCalledWith({
        nuechat: '1',
        conversationId: '7',
      });
    });

    it('reports taps while running, and ones it missed on returning to the foreground', async () => {
      const listener = jest.fn();
      const { service, tap, foreground } = loadWithNative();
      service.onOpened(listener);
      await flush();
      expect(listener).not.toHaveBeenCalled();

      mockNative.takeOpenedNotification.mockResolvedValueOnce('{}');
      tap();
      await flush();
      expect(listener).toHaveBeenCalledTimes(1);

      mockNative.takeOpenedNotification.mockResolvedValueOnce('{"a":"1"}');
      foreground();
      await flush();
      expect(listener).toHaveBeenLastCalledWith({ a: '1' });
    });

    it('stops when unsubscribed, and does nothing without the native module', async () => {
      const listener = jest.fn();
      const { service, tap } = loadWithNative();
      const stop = service.onOpened(listener);
      await flush();
      stop();

      mockNative.takeOpenedNotification.mockResolvedValueOnce('{}');
      tap();
      await flush();
      expect(listener).not.toHaveBeenCalled();

      mockModule = null;
      jest.spyOn(console, 'warn').mockImplementation(() => {});
      expect(() => loadService().onOpened(listener)()).not.toThrow();
    });
  });
});
