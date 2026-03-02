import { View, StyleSheet } from 'react-native';
import { NueChatSDK } from 'react-native-nuechat-sdk';

export default function SupportScreen() {
  return (
    <View style={styles.container}>
      <NueChatSDK.Page />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'cornflowerblue',
  },
  box: {
    width: 60,
    height: 60,
    marginVertical: 20,
  },
});
