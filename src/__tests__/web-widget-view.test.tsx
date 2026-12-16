import { act, render } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { WebWidgetView } from '../components/WebWidgetView';
import notificationService from '../services/notification.service';

const mockInject = jest.fn();
let mockWebViewProps: any;

jest.mock('react-native-webview', () => {
  const { forwardRef, useImperativeHandle } = require('react');
  return {
    WebView: forwardRef((props: any, ref: any) => {
      // Skip the loading skeleton, which is a WebView too.
      if (props.onMessage) mockWebViewProps = props;
      useImperativeHandle(ref, () => ({ injectJavaScript: mockInject }));
      return null;
    }),
  };
});

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: any) => children,
}));

jest.mock('../services/notification.service', () => ({
  __esModule: true,
  default: { display: jest.fn(async () => 'id') },
}));

const display = notificationService.display as jest.Mock;

const send = (message: object) =>
  act(() => {
    mockWebViewProps.onMessage({
      nativeEvent: { data: JSON.stringify(message) },
    });
  });

const notification = (conversationId: string) => ({
  type: 'NOTIFICATION',
  data: { title: 'Ada', body: 'Hello', data: { conversationId } },
});

const setAppState = (state: string) =>
  Object.defineProperty(AppState, 'currentState', {
    value: state,
    configurable: true,
  });

describe('WebWidgetView notifications', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setAppState('active');
  });

  it('shows a support reply while the chat is closed', () => {
    render(<WebWidgetView appKey="key" url="https://x.test" active={false} />);

    send(notification('1'));

    expect(display).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Ada', body: 'Hello' })
    );
  });

  it('skips a reply to the conversation the user is reading', () => {
    render(<WebWidgetView appKey="key" url="https://x.test" active />);
    send({ type: 'ACTIVE_CONVERSATION_CHANGED', conversationId: 7 });
    send({ type: 'NAVIGATION', data: { page: 'chat' } });

    send(notification('7'));
    expect(display).not.toHaveBeenCalled();

    send(notification('8'));
    expect(display).toHaveBeenCalledTimes(1);
  });

  it('leaves background replies to push when a push token is set', () => {
    setAppState('background');
    const push = { token: 't', provider: 'fcm', platform: 'android' } as const;
    const { rerender } = render(
      <WebWidgetView appKey="key" url="https://x.test" active={false} />
    );

    send(notification('1'));
    expect(display).toHaveBeenCalledTimes(1);

    rerender(
      <WebWidgetView
        appKey="key"
        url="https://x.test"
        active={false}
        push={push}
      />
    );
    send(notification('2'));
    expect(display).toHaveBeenCalledTimes(1);
  });

  it('gives the chat the push token before it loads and when it changes', () => {
    const push = { token: 't1', provider: 'apns', platform: 'ios' } as const;
    const { rerender } = render(
      <WebWidgetView appKey="key" url="https://x.test" push={push} />
    );
    expect(mockWebViewProps.injectedJavaScriptBeforeContentLoaded).toContain(
      '"token":"t1"'
    );

    rerender(
      <WebWidgetView
        appKey="key"
        url="https://x.test"
        push={{ ...push, token: 't2' }}
      />
    );
    expect(mockInject).toHaveBeenLastCalledWith(
      expect.stringContaining('"token":"t2"')
    );
  });

  it('tells the chat to start a new session before it loads', () => {
    render(
      <WebWidgetView appKey="key" url="https://x.test" sessionReset="r1" />
    );
    expect(mockWebViewProps.injectedJavaScriptBeforeContentLoaded).toContain(
      'window.__NUECHAT_RESET__ = "r1";'
    );
  });

  it('sends an openChat({ message }) request to the chat, and again once it loads', () => {
    const { rerender } = render(
      <WebWidgetView appKey="key" url="https://x.test" />
    );
    expect(mockInject).not.toHaveBeenCalled();

    rerender(
      <WebWidgetView
        appKey="key"
        url="https://x.test"
        openRequest={{ id: 'o1', message: 'Where is my payout?' }}
      />
    );
    expect(mockInject).toHaveBeenLastCalledWith(
      expect.stringContaining(
        'window.__NUECHAT_OPEN__ = {"id":"o1","message":"Where is my payout?"};'
      )
    );

    mockInject.mockClear();
    send({ type: 'WEBVIEW_LOADED' });
    expect(mockInject).toHaveBeenCalledWith(
      expect.stringContaining('window.onOpenChatRequest')
    );
  });

  it('hands createTicket() requests to the chat, and again once it loads', () => {
    const request = { id: 't1', subject: 'Payout', message: 'Missing' };
    render(
      <WebWidgetView
        appKey="key"
        url="https://x.test"
        ticketRequests={[request]}
      />
    );
    expect(mockInject).toHaveBeenLastCalledWith(
      expect.stringContaining(
        'window.__NUECHAT_TICKETS__ = [{"id":"t1","subject":"Payout","message":"Missing"}];'
      )
    );

    mockInject.mockClear();
    send({ type: 'WEBVIEW_LOADED' });
    expect(mockInject).toHaveBeenCalledWith(
      expect.stringContaining('window.onCreateTicketRequest')
    );
  });
});

describe('WebWidgetView debugging', () => {
  const dev = (global as any).__DEV__;
  afterEach(() => {
    (global as any).__DEV__ = dev;
  });

  it('can be inspected only in development builds', () => {
    (global as any).__DEV__ = false;
    render(<WebWidgetView appKey="key" url="https://x.test" />);
    expect(mockWebViewProps.webviewDebuggingEnabled).toBe(false);

    (global as any).__DEV__ = true;
    render(<WebWidgetView appKey="key" url="https://x.test" />);
    expect(mockWebViewProps.webviewDebuggingEnabled).toBe(true);
  });
});
