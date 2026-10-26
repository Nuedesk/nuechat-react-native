import { WebView } from 'react-native-webview';
import type { UserData } from '../types';
import {
  View,
  BackHandler,
  StyleSheet,
  StatusBar,
  Platform,
} from 'react-native';
import { createSkeleton } from '../utils/loaders';
import notificationService from '../services/notification.service';
import { useEffect, useRef, useState } from 'react';

interface WebWidgetViewProps {
  apiKey: string;
  user?: UserData;
  url?: string;
  onMessageReceived?: (message: any) => void;
}

export const WebWidgetView = ({
  apiKey,
  url,
  user,
  onMessageReceived,
}: WebWidgetViewProps) => {
  const [isChatWindowReady, setIsChatWindowReady] = useState(false);
  const [activePage, setActivePage] = useState('home');
  const webViewRef = useRef<WebView>(null);

  const handleLoadEnd = () => {
    setTimeout(() => {
      setIsChatWindowReady(true);
    }, 500);
  };

  const generateNotificationId = () => {
    Math.random().toString(36).slice(2, 12);
  };

  const onMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'NAVIGATION') {
        setActivePage(data.data.page);
      }
      if (data.type === 'NOTIFICATION') {
        const notification = data.notification ?? data.data;
        if (notification?.title && notification?.body) {
          void notificationService.display({
            id: notification.id ?? generateNotificationId(),
            title: notification.title,
            body: notification.body,
            data: notification.data,
          });
        }
      }
      if (onMessageReceived) onMessageReceived(data);
    } catch {}
  };

  const SkeletonCard = () => {
    return `
        <div style="flex: 1; display: flex; flex-direction: column; gap: 60px; padding: 30px;margin-top:15%;">
          ${createSkeleton({
            width: '80%',
            height: '65px',
            borderRadius: '12px',
          })}
          ${createSkeleton({
            width: '100%',
            height: '65px',
            borderRadius: '12px',
          })}
          ${createSkeleton({
            width: '100%',
            height: '65px',
            borderRadius: '12px',
          })}
          ${createSkeleton({
            width: '100%',
            height: '450px',
            borderRadius: '12px',
          })}
        </div>
    `;
  };

  useEffect(() => {
    const backAction = () => {
      if (activePage == 'home') {
        // If we're on the home page, allow the back button to perform its default action
        return false;
      }
      const script = `
        window.onBackAction && window.onBackAction();
      `;
      webViewRef.current?.injectJavaScript(script);
      return true;
    };
    const backHandler = BackHandler.addEventListener(
      'hardwareBackPress',
      backAction
    );
    return () => backHandler.remove();
  }, [activePage]);

  useEffect(() => {
    if (user && webViewRef.current) {
      const script = `
        window.onUserUpdate && window.onUserUpdate(${JSON.stringify(user)});
      `;
      webViewRef.current?.injectJavaScript(script);
    }
  }, [user]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" hidden={false} translucent={true} />
      <WebView
        ref={webViewRef}
        source={{ uri: `${url}/${apiKey}` }}
        style={styles.webView}
        onMessage={onMessage}
        onLoadEnd={handleLoadEnd}
        allowsInlineMediaPlayback
        javaScriptEnabled={true}
        allowFileAccess={true}
        originWhitelist={['*']}
      />

      {/* Skeleton Loader */}
      {!isChatWindowReady && (
        <View style={styles.loaderView}>
          <WebView
            source={{
              html: SkeletonCard(),
            }}
            style={styles.loaderWebView}
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: '100%',
    backgroundColor: 'white',
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  webView: {
    flex: 1,
    width: '100%',
    height: 400,
  },
  loaderView: {
    position: 'absolute',
    top: 0,
    width: '100%',
    height: '100%',
  },
  loaderWebView: {
    flex: 1,
    width: '100%',
  },
});
