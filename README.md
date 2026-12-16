# @nuedesk/nuechat-react-native

Nuedesk Live Chat SDK for React Native applications. This SDK allows you to integrate a live chat widget into your React Native app, enabling real-time communication with your users.

---

## Features

- **Real-Time Messaging**: Seamlessly communicate with your users in real-time.
- **Customizable Widget**: Easily configure the widget's appearance and behavior.
- **User Management**: Register and manage users for personalized chat experiences.
- **Cross-Platform Support**: Works on both iOS and Android platforms.
- **Lightweight and Easy to Use**: Simple API for quick integration.

---

## Installation

Install the SDK together with its two required peer dependencies:

**Expo**

```sh
npx expo install @nuedesk/nuechat-react-native react-native-webview react-native-safe-area-context
npx expo prebuild   # or build with EAS
```

**React Native CLI**

```sh
npm install @nuedesk/nuechat-react-native react-native-webview react-native-safe-area-context
cd ios && pod install
```

| Package | Why it's needed | Supported versions |
|---|---|---|
| `react-native-webview` | Renders the chat. | 13 or later |
| `react-native-safe-area-context` | Keeps the chat clear of the notch, status bar and home indicator. | 4 or later |

If your app already uses either package, keep your version: you don't need to install it again.

The SDK includes native code, so rebuild your app after installing or updating it. Reloading JavaScript isn't enough.

### Requirements

- React Native's New Architecture (on by default since React Native 0.76).
- The SDK includes native code, so it needs a native build. In Expo, use a development build: Expo Go isn't supported.
- Android: notifications use the `POST_NOTIFICATIONS` permission, which the SDK adds to your app's manifest.

---

## Usage

### 1. Initialize the SDK

The `NueChatSDK` must be initialized globally in your app. This is typically done in the root component (`App.tsx`).

```tsx
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { NueChatSDK } from '@nuedesk/nuechat-react-native';
import HomeScreen from './HomeScreen';
import SupportScreen from './SupportScreen';

const Stack = createStackNavigator();

function RootStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="Home" component={HomeScreen} />
      <Stack.Screen name="Support" component={SupportScreen} />
    </Stack.Navigator>
  );
}

export default function App() {
  // Initialize the SDK with your app key (App ID) and workspace URL
  NueChatSDK.initialize({
    appKey: 'YOUR_APP_KEY',
    url: 'https://your-workspace.nuedesk.com',
  });

  return (
    <NavigationContainer>
      <RootStack />
    </NavigationContainer>
  );
}
```

---

### 2. Show the chat

There are two ways to show the chat. Use one of them.

#### Option A: open it from anywhere (recommended)

Mount `<NueChatSDK.Host />` once, as the last child at the root of your app. Then call `NueChatSDK.openChat()` from anywhere.

```tsx
// App.tsx
export default function App() {
  NueChatSDK.initialize({
    appKey: 'YOUR_APP_KEY',
    url: 'https://your-workspace.nuedesk.com',
  });

  return (
    <NavigationContainer>
      <RootStack />
      {/* Mount once, last */}
      <NueChatSDK.Host />
    </NavigationContainer>
  );
}
```

```tsx
// Anywhere in your app
import { Button } from 'react-native';
import { NueChatSDK } from '@nuedesk/nuechat-react-native';

<Button title="Chat with us" onPress={() => NueChatSDK.openChat()} />;
```

To close the chat from your own code, call `NueChatSDK.closeChat()`.

To open the chat with a message already written, pass `message`. The chat goes to the user's open conversation, or starts one, with the message in the message box for them to send. Outside business hours, it fills in the ticket form instead.

```tsx
NueChatSDK.openChat({ message: `Question about order ${order.id}` });
```

`Host` accepts optional props:
- `animationType`: `'slide'` (default), `'fade'` or `'none'`.
- `preload`: set to `false` to load the chat on first open instead of at startup. Defaults to `true`.
- `refreshInterval`: how often, in milliseconds, the chat refreshes while closed. Defaults to `1200000` (20 minutes). `0` turns it off.

#### Option B: render it in your own screen

Use `NueChatSDK.Page` to render the chat inside a screen you add to your navigator, such as a `SupportScreen`.

```tsx
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { NueChatSDK } from '@nuedesk/nuechat-react-native';

export default function SupportScreen() {
  return (
    <View style={styles.container}>
      {/* Render the chat widget */}
      <NueChatSDK.Page />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
```

With this option, provide `onClose` (see below) so the close button can leave your screen.

---

### 3. Identify the user

When a customer signs in to your app, register them. The chat then starts conversations with their details, without asking for them.

```tsx
import { NueChatSDK } from '@nuedesk/nuechat-react-native';

// After sign-in, once NueChatSDK.initialize() has run
NueChatSDK.registerUser({
  id: 'user-123',
  email: 'user@example.com',
  firstName: 'John',
  lastName: 'Doe',
  phoneCode: '+1',
  phone: '5550100',
  metadata: { plan: 'pro', merchantId: 'M-1042' },
});
```

If the user is already known when your app starts, you can pass it to `initialize()` instead:

```tsx
NueChatSDK.initialize({
  appKey: 'YOUR_APP_KEY',
  url: 'https://your-workspace.nuedesk.com',
  user: { id: 'user-123', email: 'user@example.com' },
});
```

| Field | Required | Description |
|---|---|---|
| `id` | Yes | Your unique ID for the user. |
| `email` | Yes | The user's email address. |
| `firstName` | No | First name. |
| `lastName` | No | Last name. |
| `phoneCode` | No | Country calling code, such as `+1`. |
| `phone` | No | Phone number, without the country code. |
| `userHash` | No | Your server's signature for the user. See [Verify the user](#verify-the-user). |
| `metadata` | No | Extra details saved on the user's contact, which your team sees with their conversations and tickets. See below. |

`metadata` holds flat key/value pairs: text, numbers, `true`/`false` or `null`. It can have at most 50 keys, keys up to 100 characters and text up to 1000 characters. It's saved when the user starts a chat or files a ticket, and merged with what's already saved: keys you send replace the old values, and other keys stay. A contact that already exists is updated only for a user verified with [`userHash`](#verify-the-user), since anyone can type someone else's email.

Without a registered user, the chat asks for these details if your widget settings require them.

When the user signs out, call `logout()`:

```tsx
NueChatSDK.logout();
```

It closes the chat, forgets the user and the chat stored on the device, and starts a new chat session. The next person on the device doesn't see the previous user's conversations or get notified about their replies. Registering a different user without calling `logout()` does the same. Conversations started while signed out stay with the user when they sign in.

The push token moves to the new session, so replies to chats started after sign-out still reach the device. To turn push off on the device as well, also call `NueChatSDK.setPushToken(null)`. With `<NueChatSDK.Host />` mounted, notifications move right away. With only `NueChatSDK.Page`, they move the next time the chat is shown.

#### Verify the user

By default, the chat shows the conversations started on this device. To show a user all their conversations, on any device and after signing back in, have your server sign their email and pass the signature as `userHash`.

Compute it on your server, never in the app: an HMAC-SHA256 of the user's email, keyed with your **app secret** (Settings → Mobile SDK), as hex. Sign exactly the email you pass to `registerUser()`.

```js
// Node.js, on your server
const crypto = require('crypto');

const userHash = crypto
  .createHmac('sha256', process.env.NUEDESK_APP_SECRET)
  .update(user.email)
  .digest('hex');
```

```python
# Python
import hmac, hashlib

user_hash = hmac.new(NUEDESK_APP_SECRET.encode(), user.email.encode(), hashlib.sha256).hexdigest()
```

```php
// PHP
$userHash = hash_hmac('sha256', $user->email, getenv('NUEDESK_APP_SECRET'));
```

Return it to the app with the user's profile, then:

```tsx
NueChatSDK.registerUser({
  id: user.id,
  email: user.email,
  userHash: user.nuedeskHash,
});
```

Without a valid `userHash`, the chat works as before, with the conversations from this device. Refreshing the app secret makes existing signatures invalid, so sign again with the new one.

### 4. Create a ticket (optional)

To file a support ticket from your own screen, without opening the chat, call `createTicket()`. The user must be registered with a [`userHash`](#verify-the-user), so tickets can't be filed under someone else's email. It needs `<NueChatSDK.Host />` mounted ([Option A](#option-a-open-it-from-anywhere-recommended)): the chat files the ticket in the background, and stays closed.

```tsx
try {
  const ticket = await NueChatSDK.createTicket({
    subject: 'Payout missing',
    message: 'My payout from Monday has not arrived.',
  });
  console.log(`Ticket ${ticket.ticketNumber} created`);
} catch (error) {
  // Not verified, no Host, offline, or the server refused it: error.message says why.
}
```

It resolves with `{ id, ticketNumber }`. Your team sees the ticket in the dashboard, from the user's contact.

---

## Configuration

### Notifications

While your app is open, the SDK shows a device notification when support replies, even with the chat closed (with `NueChatSDK.Host` mounted). It asks for notification permission when `initialize()` runs. Tapping one of these notifications opens the chat. Nothing else is needed to get the defaults. For the background and when the app is closed, see [Push notifications](#push-notifications).

To change how notifications look and sound, call `NueChatNotificationService.initialize()` yourself, after `NueChatSDK.initialize()`:

```tsx
import { NueChatNotificationService } from '@nuedesk/nuechat-react-native';

await NueChatNotificationService.initialize({
  icon: 'ic_notification', // Android drawable/mipmap resource name, without extension
  importance: 'default',
  sound: 'message-tone', // Android res/raw sound name, without extension
  vibration: true,
  vibrationPattern: [300, 500],
  lights: true,
  lightColor: '#2196F3',
  badge: true,
});
```

- **Android icon:** add it to your app's `res/drawable` or `res/mipmap` folder and pass its name. Without one, the app icon is used.
- **Android sound:** add the file to `res/raw`. Android keeps a channel's settings once it's created, so to change them later, pass a new `channelId`.
- **iOS sound:** add the file to your app bundle and pass its file name as `ios.sound` on a notification.

### Push notifications

Push notifications deliver support replies while your app is in the background or closed.

**1. Add your push credentials** in your Nuedesk dashboard under **Settings → Mobile SDK → Edit**:

- **iOS:** your bundle ID, an APNs auth key (`.p8`), its Key ID and your Team ID.
- **Android:** your package name and a Firebase service account key (JSON).

**2. Pass the device's push token to the SDK.** Use the push library your app already has.

With `expo-notifications`:

```tsx
import * as Notifications from 'expo-notifications';
import { NueChatSDK } from '@nuedesk/nuechat-react-native';

const { data: token } = await Notifications.getDevicePushTokenAsync();
NueChatSDK.setPushToken(token);

// Open the chat when a chat notification is tapped
Notifications.addNotificationResponseReceivedListener((response) => {
  NueChatSDK.handleNotificationOpen(response.notification.request.content.data);
});
```

With `@react-native-firebase/messaging`:

```tsx
import messaging from '@react-native-firebase/messaging';
import { NueChatSDK } from '@nuedesk/nuechat-react-native';

NueChatSDK.setPushToken(await messaging().getToken(), { provider: 'fcm' });
messaging().onTokenRefresh((token) => NueChatSDK.setPushToken(token, { provider: 'fcm' }));

// Open the chat when a chat notification is tapped
messaging().onNotificationOpenedApp((message) => NueChatSDK.handleNotificationOpen(message.data));
messaging()
  .getInitialNotification()
  .then((message) => NueChatSDK.handleNotificationOpen(message?.data));
```

`handleNotificationOpen()` opens the chat with `NueChatSDK.Host` and ignores other notifications.

Keep the token set when the user signs out: replies to conversations started while signed out still reach the device. To turn push notifications off on the device, call `NueChatSDK.setPushToken(null)`.

While your app is open, the SDK shows chat notifications itself. If your app displays notifications in the foreground, skip chat ones with `NueChatSDK.isChatNotification(data)`.

### SDK Initialization

The `initialize` method is used to configure the SDK globally.

#### Example:
```tsx
NueChatSDK.initialize({
  appKey: 'YOUR_APP_KEY',
  url: 'https://your-workspace.nuedesk.com',
});
```

#### Parameters:
- `appKey` (string, required): Your app key, shown as **App ID** under Settings → Mobile SDK in your Nuedesk dashboard. Use only the App ID in your app: never ship the app secret.
- `url` (string, optional): Your workspace URL, shown as **API Base Endpoint** (or **API Domain**) under Settings → Mobile SDK (for example `https://your-workspace.nuedesk.com`). The SDK appends `/sdk/v1` itself, so don't include a path. Defaults to `https://chat-widget.nuedesk.com`.
- `user` (object, optional): The signed-in user. See [Identify the user](#3-identify-the-user).
- `onClose` (function, optional): For `NueChatSDK.Page` only. Called when the user taps the close (X) button on the chat home screen. Use it to leave the chat screen, e.g. `navigation.goBack()`. If omitted, Android simulates a hardware back press (so your navigator's back handling runs); on iOS nothing happens, so iOS apps should provide it.

- `onLinkPress` (function, optional): Called with the URL when the user taps a link inside the chat (for example in a help article). Links never open inside the chat itself, since there would be no way back. Use this to open them your own way, such as an in-app browser. If omitted, links open with the system handler (`Linking.openURL`): the browser for web links, or the matching app for `mailto:`, `tel:` and deep links.

#### Example: closing the chat
```tsx
NueChatSDK.initialize({
  appKey: 'YOUR_APP_KEY',
  url: 'https://your-workspace.nuedesk.com',
  onClose: () => navigationRef.goBack(),
});
```

#### Example: opening links in an in-app browser
```tsx
import { Linking } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

NueChatSDK.initialize({
  appKey: 'YOUR_APP_KEY',
  url: 'https://your-workspace.nuedesk.com',
  onLinkPress: (url) => {
    if (url.startsWith('http')) WebBrowser.openBrowserAsync(url);
    else Linking.openURL(url);
  },
});
```

---

## Contributing

We welcome contributions! Please follow the guidelines below:

- [Development workflow](CONTRIBUTING.md#development-workflow)
- [Sending a pull request](CONTRIBUTING.md#sending-a-pull-request)
- [Code of conduct](CODE_OF_CONDUCT.md)

---

## License

This project is licensed under the [MIT License](LICENSE).

---

## Support

If you encounter any issues or have questions, feel free to open an issue on the [GitHub repository](https://github.com/Nuedesk/nuechat-react-native/issues).

---

## Acknowledgments

Special thanks to the Nuedesk team for their support and contributions to this project.
