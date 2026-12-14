import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useLinkProps } from '@react-navigation/native';
import { NueChatSDK } from 'react-native-nuechat-sdk';

interface Setting {
  name: string;
  path: string;
}

interface PressableProps {
  screen: string;
  params: object;
  action?: any;
  href?: string;
}

export default function HomeScreen() {
  const settings: Setting[] = [
    { name: 'Security', path: 'Security' },
    { name: 'Chat with us', path: 'Support' },
  ];

  const PressableProps = ({ screen, params, action, href }: PressableProps) => {
    const props = useLinkProps({
      screen,
      params,
      action,
      href,
    });
    return props;
  };

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      {settings.map((setting: Setting) => (
        <TouchableOpacity
          {...PressableProps({
            screen: setting.path,
            params: {},
          })}
          key={setting.path}
          style={styles.button}
        >
          <Text
            style={{
              color: 'white',
              fontWeight: 'bold',
              fontSize: 18,
              textAlign: 'center',
            }}
          >
            {setting.name}
          </Text>
        </TouchableOpacity>
      ))}
      <TouchableOpacity
        onPress={() => NueChatSDK.openChat()}
        style={styles.button}
      >
        <Text style={styles.buttonText}>Chat with us (modal)</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    backgroundColor: 'cornflowerblue',
    margin: 10,
    padding: 10,
    borderRadius: 5,
    color: 'white',
    fontWeight: 'bold',
    textAlign: 'center',
    width: 250,
    height: 'auto',
  },
  buttonText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 18,
    textAlign: 'center',
  },
});
