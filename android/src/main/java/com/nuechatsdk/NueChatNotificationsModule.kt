package com.nuechatsdk

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import android.app.Activity
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.modules.core.PermissionAwareActivity
import com.facebook.react.modules.core.PermissionListener
import org.json.JSONObject

/** Local notifications for chat messages: permission, channel, show, cancel and taps. */
class NueChatNotificationsModule(reactContext: ReactApplicationContext) :
  NativeNueChatNotificationsSpec(reactContext), ActivityEventListener {

  /** Data of the SDK notification last tapped, until JS takes it. */
  private var openedNotification: String? = null

  init {
    reactContext.addActivityEventListener(this)
  }

  override fun getName(): String = NAME

  override fun requestPermission(promise: Promise) {
    val context = reactApplicationContext
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || hasPostPermission(context)) {
      promise.resolve(NotificationManagerCompat.from(context).areNotificationsEnabled())
      return
    }

    val activity = reactApplicationContext.currentActivity as? PermissionAwareActivity
    if (activity == null) {
      promise.resolve(false)
      return
    }

    val listener = PermissionListener { requestCode, _, grantResults ->
      if (requestCode != PERMISSION_REQUEST_CODE) return@PermissionListener false
      promise.resolve(
        grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
      )
      true
    }
    activity.requestPermissions(
      arrayOf(Manifest.permission.POST_NOTIFICATIONS),
      PERMISSION_REQUEST_CODE,
      listener
    )
  }

  override fun createChannel(channelJson: String, promise: Promise) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      promise.resolve(null)
      return
    }
    try {
      val options = JSONObject(channelJson)
      val channel = NotificationChannel(
        options.getString("id"),
        options.optString("name", "Chat messages"),
        options.optInt("importance", NotificationManager.IMPORTANCE_HIGH)
      )

      soundUri(options.optString("sound", "default"))?.let { uri ->
        channel.setSound(
          uri,
          AudioAttributes.Builder()
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .build()
        )
      }

      val vibration = options.optBoolean("vibration", true)
      channel.enableVibration(vibration)
      options.optJSONArray("vibrationPattern")?.let { pattern ->
        if (vibration && pattern.length() > 0) {
          channel.vibrationPattern = LongArray(pattern.length()) { pattern.getLong(it) }
        }
      }

      val lights = options.optBoolean("lights", true)
      channel.enableLights(lights)
      if (lights && options.has("lightColor")) {
        runCatching { Color.parseColor(options.getString("lightColor")) }
          .onSuccess { channel.lightColor = it }
      }

      channel.setShowBadge(options.optBoolean("badge", true))
      channel.lockscreenVisibility = options.optInt("visibility", NotificationCompat.VISIBILITY_PRIVATE)

      val manager = reactApplicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      manager.createNotificationChannel(channel)
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("channel_failed", error.message, error)
    }
  }

  override fun display(notificationJson: String, promise: Promise) {
    try {
      val context = reactApplicationContext
      val options = JSONObject(notificationJson)
      val id = options.getString("id")

      val manager = NotificationManagerCompat.from(context)
      if (!manager.areNotificationsEnabled() || !hasPostPermission(context)) {
        promise.reject("permission_denied", "Notifications are not allowed for this app.")
        return
      }

      val body = options.optString("body")
      val builder = NotificationCompat.Builder(context, options.optString("channelId", DEFAULT_CHANNEL))
        .setContentTitle(options.optString("title"))
        .setContentText(body)
        .setStyle(NotificationCompat.BigTextStyle().bigText(body))
        .setSmallIcon(smallIcon(context, options.optString("smallIcon")))
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setCategory(NotificationCompat.CATEGORY_MESSAGE)
        .setAutoCancel(true)

      launchIntent(context, options.optJSONObject("data"))?.let { intent ->
        builder.setContentIntent(
          PendingIntent.getActivity(
            context,
            id.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
          )
        )
      }

      // The string id is the tag, so it can be any length and cancel() can use it.
      manager.notify(id, NOTIFICATION_ID, builder.build())
      promise.resolve(id)
    } catch (error: SecurityException) {
      promise.reject("permission_denied", error.message, error)
    } catch (error: Exception) {
      promise.reject("display_failed", error.message, error)
    }
  }

  override fun takeOpenedNotification(promise: Promise) {
    // The tap that started the app arrives as the activity's launch intent.
    reactApplicationContext.currentActivity?.intent?.let { consumeOpened(it) }
    promise.resolve(openedNotification)
    openedNotification = null
  }

  // NativeEventEmitter calls these; events are sent whether or not JS listens.
  override fun addListener(eventName: String) {}

  override fun removeListeners(count: Double) {}

  /** A tap on one of our notifications while the app was running. */
  override fun onNewIntent(intent: Intent) {
    if (consumeOpened(intent)) {
      runCatching {
        reactApplicationContext
          .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
          .emit(OPENED_EVENT, null)
      }
    }
  }

  override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {}

  /** Keeps the tapped notification's data for JS, once. True if the intent was one of ours. */
  private fun consumeOpened(intent: Intent): Boolean {
    val data = intent.getStringExtra(EXTRA_OPENED) ?: return false
    intent.removeExtra(EXTRA_OPENED)
    openedNotification = data
    return true
  }

  override fun invalidate() {
    reactApplicationContext.removeActivityEventListener(this)
    super.invalidate()
  }

  override fun cancel(notificationId: String, promise: Promise) {
    NotificationManagerCompat.from(reactApplicationContext).cancel(notificationId, NOTIFICATION_ID)
    promise.resolve(null)
  }

  private fun hasPostPermission(context: Context): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
      ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
      PackageManager.PERMISSION_GRANTED

  private fun soundUri(sound: String): Uri? = when {
    sound.isEmpty() || sound == "none" -> null
    sound == "default" -> RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
    else -> {
      // A file in the host app's res/raw, named without its extension.
      val name = sound.substringBeforeLast('.')
      val resId = reactApplicationContext.resources.getIdentifier(name, "raw", reactApplicationContext.packageName)
      if (resId == 0) {
        RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
      } else {
        Uri.parse("${ContentResolver.SCHEME_ANDROID_RESOURCE}://${reactApplicationContext.packageName}/$resId")
      }
    }
  }

  /** The host app's drawable/mipmap by name, falling back to the app icon. */
  private fun smallIcon(context: Context, name: String): Int {
    if (name.isNotEmpty()) {
      for (type in arrayOf("drawable", "mipmap")) {
        val resId = context.resources.getIdentifier(name, type, context.packageName)
        if (resId != 0) return resId
      }
    }
    return context.applicationInfo.icon.takeIf { it != 0 } ?: android.R.drawable.ic_dialog_info
  }

  /** Opens (or brings back) the host app, with the notification data as extras. */
  private fun launchIntent(context: Context, data: JSONObject?): Intent? {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
    intent.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
    data?.keys()?.forEach { key -> intent.putExtra(key, data.optString(key)) }
    // Marks the tap as ours, with the data for takeOpenedNotification().
    intent.putExtra(EXTRA_OPENED, (data ?: JSONObject()).toString())
    return intent
  }

  companion object {
    const val NAME = "NueChatNotifications"
    private const val DEFAULT_CHANNEL = "nuechat-messages"
    private const val NOTIFICATION_ID = 7310
    private const val PERMISSION_REQUEST_CODE = 7311
    private const val EXTRA_OPENED = "nuechat_notification_opened"
    private const val OPENED_EVENT = "NueChatNotificationOpened"
  }
}
