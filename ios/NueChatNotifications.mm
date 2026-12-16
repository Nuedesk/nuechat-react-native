#import "NueChatNotifications.h"

#import <UserNotifications/UserNotifications.h>

/** Marks notifications posted by the SDK, so other apps' handlers aren't affected. */
static NSString *const kNueChatMarker = @"__nuechat";
/** Sent to JS when the user taps one of the SDK's notifications. */
static NSString *const kOpenedEvent = @"NueChatNotificationOpened";

/**
 * iOS only shows a notification while the app is in the foreground if the
 * notification center's delegate allows it. Only one delegate can be set, so
 * this one handles the SDK's own notifications and passes everything else on
 * to whatever delegate the app had (Firebase, expo-notifications, …).
 */
@interface NueChatNotificationDelegate : NSObject <UNUserNotificationCenterDelegate>
@property (nonatomic, strong, nullable) id<UNUserNotificationCenterDelegate> previous;
/** Data of the SDK notification last tapped, until JS takes it. */
@property (atomic, copy, nullable) NSDictionary *opened;
/** Told about taps while JS listens. */
@property (nonatomic, weak, nullable) RCTEventEmitter *emitter;
+ (instancetype)shared;
- (void)install;
@end

@implementation NueChatNotificationDelegate

+ (instancetype)shared
{
  static NueChatNotificationDelegate *shared;
  static dispatch_once_t once;
  dispatch_once(&once, ^{
    shared = [NueChatNotificationDelegate new];
  });
  return shared;
}

- (void)install
{
  UNUserNotificationCenter *center = [UNUserNotificationCenter currentNotificationCenter];
  if (center.delegate == self) {
    return;
  }
  // The app may have set its own delegate since the last install: keep it.
  self.previous = center.delegate;
  center.delegate = self;
}

- (BOOL)isOurs:(UNNotification *)notification
{
  return [notification.request.content.userInfo[kNueChatMarker] boolValue];
}

- (void)userNotificationCenter:(UNUserNotificationCenter *)center
       willPresentNotification:(UNNotification *)notification
         withCompletionHandler:(void (^)(UNNotificationPresentationOptions))completionHandler
{
  if ([self isOurs:notification]) {
    completionHandler(UNNotificationPresentationOptionBanner | UNNotificationPresentationOptionList |
                      UNNotificationPresentationOptionSound | UNNotificationPresentationOptionBadge);
    return;
  }
  if ([self.previous respondsToSelector:_cmd]) {
    [self.previous userNotificationCenter:center
                  willPresentNotification:notification
                    withCompletionHandler:completionHandler];
    return;
  }
  completionHandler(UNNotificationPresentationOptionNone);
}

- (void)userNotificationCenter:(UNUserNotificationCenter *)center
    didReceiveNotificationResponse:(UNNotificationResponse *)response
             withCompletionHandler:(void (^)(void))completionHandler
{
  if ([self isOurs:response.notification]) {
    // iOS opens the app; JS opens the chat.
    NSMutableDictionary *data = [response.notification.request.content.userInfo mutableCopy];
    [data removeObjectForKey:kNueChatMarker];
    self.opened = data;
    [self.emitter sendEventWithName:kOpenedEvent body:nil];
    completionHandler();
    return;
  }
  if ([self.previous respondsToSelector:_cmd]) {
    [self.previous userNotificationCenter:center
           didReceiveNotificationResponse:response
                    withCompletionHandler:completionHandler];
    return;
  }
  completionHandler();
}

- (void)userNotificationCenter:(UNUserNotificationCenter *)center
    openSettingsForNotification:(nullable UNNotification *)notification
{
  if ([self.previous respondsToSelector:_cmd]) {
    [self.previous userNotificationCenter:center openSettingsForNotification:notification];
  }
}

@end

@implementation NueChatNotifications

RCT_EXPORT_MODULE(NueChatNotifications)

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeNueChatNotificationsSpecJSI>(params);
}

- (NSArray<NSString *> *)supportedEvents
{
  return @[ kOpenedEvent ];
}

- (void)startObserving
{
  [NueChatNotificationDelegate shared].emitter = self;
}

- (void)stopObserving
{
  if ([NueChatNotificationDelegate shared].emitter == self) {
    [NueChatNotificationDelegate shared].emitter = nil;
  }
}

- (void)takeOpenedNotification:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  NueChatNotificationDelegate *delegate = [NueChatNotificationDelegate shared];
  NSDictionary *opened = delegate.opened;
  delegate.opened = nil;
  if (!opened) {
    resolve([NSNull null]);
    return;
  }
  NSData *json = [NSJSONSerialization isValidJSONObject:opened]
      ? [NSJSONSerialization dataWithJSONObject:opened options:0 error:nil]
      : nil;
  resolve(json ? [[NSString alloc] initWithData:json encoding:NSUTF8StringEncoding] : @"{}");
}

- (void)requestPermission:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  // Handle taps from now on, before the first notification is shown.
  dispatch_async(dispatch_get_main_queue(), ^{
    [[NueChatNotificationDelegate shared] install];
  });

  UNAuthorizationOptions options =
      UNAuthorizationOptionAlert | UNAuthorizationOptionSound | UNAuthorizationOptionBadge;
  [[UNUserNotificationCenter currentNotificationCenter]
      requestAuthorizationWithOptions:options
                    completionHandler:^(BOOL granted, NSError *_Nullable error) {
                      if (error) {
                        reject(@"permission_failed", error.localizedDescription, error);
                        return;
                      }
                      resolve(@(granted));
                    }];
}

- (void)createChannel:(NSString *)channelJson
              resolve:(RCTPromiseResolveBlock)resolve
               reject:(RCTPromiseRejectBlock)reject
{
  // Channels are Android-only.
  resolve(nil);
}

- (void)display:(NSString *)notificationJson
        resolve:(RCTPromiseResolveBlock)resolve
         reject:(RCTPromiseRejectBlock)reject
{
  NSData *json = [notificationJson dataUsingEncoding:NSUTF8StringEncoding];
  NSDictionary *options = json ? [NSJSONSerialization JSONObjectWithData:json options:0 error:nil] : nil;
  if (![options isKindOfClass:[NSDictionary class]] || ![options[@"id"] isKindOfClass:[NSString class]]) {
    reject(@"display_failed", @"Invalid notification.", nil);
    return;
  }

  NSString *identifier = options[@"id"];
  UNMutableNotificationContent *content = [UNMutableNotificationContent new];
  content.title = [options[@"title"] isKindOfClass:[NSString class]] ? options[@"title"] : @"";
  content.body = [options[@"body"] isKindOfClass:[NSString class]] ? options[@"body"] : @"";

  NSString *sound = options[@"sound"];
  if ([sound isKindOfClass:[NSString class]] && sound.length > 0 && ![sound isEqualToString:@"none"]) {
    content.sound = [sound isEqualToString:@"default"] ? [UNNotificationSound defaultSound]
                                                        : [UNNotificationSound soundNamed:sound];
  }

  NSMutableDictionary *userInfo = [NSMutableDictionary dictionary];
  if ([options[@"data"] isKindOfClass:[NSDictionary class]]) {
    [userInfo addEntriesFromDictionary:options[@"data"]];
  }
  userInfo[kNueChatMarker] = @YES;
  content.userInfo = userInfo;

  dispatch_async(dispatch_get_main_queue(), ^{
    [[NueChatNotificationDelegate shared] install];

    UNNotificationRequest *request = [UNNotificationRequest requestWithIdentifier:identifier
                                                                          content:content
                                                                          trigger:nil];
    [[UNUserNotificationCenter currentNotificationCenter]
        addNotificationRequest:request
         withCompletionHandler:^(NSError *_Nullable error) {
           if (error) {
             reject(@"display_failed", error.localizedDescription, error);
             return;
           }
           resolve(identifier);
         }];
  });
}

- (void)cancel:(NSString *)notificationId
       resolve:(RCTPromiseResolveBlock)resolve
        reject:(RCTPromiseRejectBlock)reject
{
  UNUserNotificationCenter *center = [UNUserNotificationCenter currentNotificationCenter];
  [center removeDeliveredNotificationsWithIdentifiers:@[ notificationId ]];
  [center removePendingNotificationRequestsWithIdentifiers:@[ notificationId ]];
  resolve(nil);
}

@end
