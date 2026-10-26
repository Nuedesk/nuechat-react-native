const { withAppBuildGradle } = require('@expo/config-plugins');

const withSdkNotifee = (config) => {
  return withAppBuildGradle(config, (config) => {
    const mavenSnippet = `
allprojects {
    repositories {
        maven {
            url "$rootDir/../node_modules/@notifee/react-native/android/libs"
        }
    }
}`;

    if (
      !config.modResults.contents.includes('@notifee/react-native/android/libs')
    ) {
      config.modResults.contents += mavenSnippet;
    }
    return config;
  });
};

module.exports = withSdkNotifee;
