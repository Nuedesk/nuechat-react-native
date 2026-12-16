import { TurboModuleRegistry, type TurboModule } from 'react-native';

/**
 * The SDK's own native notification module (android/…/NueChatNotificationsModule.kt,
 * ios/NueChatNotifications.mm). Options are passed as JSON strings so the
 * native side stays small and doesn't depend on codegen struct types.
 */
export interface Spec extends TurboModule {
  /** Asks for permission to show notifications. Resolves true when allowed. */
  requestPermission(): Promise<boolean>;
  /** Android only (no-op on iOS): creates or updates a notification channel. */
  createChannel(channelJson: string): Promise<void>;
  /** Shows a notification immediately. Resolves with its id. */
  display(notificationJson: string): Promise<string>;
  /** Removes a shown notification. */
  cancel(notificationId: string): Promise<void>;
  /**
   * The data (JSON) of the SDK notification the user last tapped, once; null if
   * none. Tapping one also emits `NueChatNotificationOpened`.
   */
  takeOpenedNotification(): Promise<string | null>;
  // For NativeEventEmitter.
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

// `get`, not `getEnforcing`: the module is missing in Expo Go and in tests, and
// notifications should then be skipped rather than crash the app.
export default TurboModuleRegistry.get<Spec>('NueChatNotifications');
