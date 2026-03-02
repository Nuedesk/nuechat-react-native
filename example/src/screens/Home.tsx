import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Link, useLinkProps } from '@react-navigation/native';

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

  const pressableProps = ({ screen, params, action, href }: PressableProps) => {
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
          {...pressableProps({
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
});
