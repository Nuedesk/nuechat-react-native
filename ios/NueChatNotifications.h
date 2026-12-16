#import <NuechatSdkViewSpec/NuechatSdkViewSpec.h>
#import <React/RCTEventEmitter.h>

NS_ASSUME_NONNULL_BEGIN

/** Local notifications for chat messages: permission, show, cancel and taps. */
@interface NueChatNotifications : RCTEventEmitter <NativeNueChatNotificationsSpec>
@end

NS_ASSUME_NONNULL_END
