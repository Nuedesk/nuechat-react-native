import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import HomeScreen from './screens/Home';
import SupportScreen from './screens/Support';
import { NueChatSDK } from 'react-native-nuechat-sdk';

const Stack = createNativeStackNavigator();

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
  NueChatSDK.initialize({
    appKey: '1234',
  });
  return (
    <NavigationContainer>
      <RootStack />
      {/* Shows the chat whenever NueChatSDK.openChat() is called. */}
      <NueChatSDK.Host />
    </NavigationContainer>
  );
}
