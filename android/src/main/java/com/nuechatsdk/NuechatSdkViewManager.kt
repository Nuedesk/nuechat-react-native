package com.nuechatsdk

import android.graphics.Color
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.ViewManagerDelegate
import com.facebook.react.uimanager.annotations.ReactProp
import com.facebook.react.viewmanagers.NuechatSdkViewManagerInterface
import com.facebook.react.viewmanagers.NuechatSdkViewManagerDelegate

@ReactModule(name = NuechatSdkViewManager.NAME)
class NuechatSdkViewManager : SimpleViewManager<NuechatSdkView>(),
  NuechatSdkViewManagerInterface<NuechatSdkView> {
  private val mDelegate: ViewManagerDelegate<NuechatSdkView>

  init {
    mDelegate = NuechatSdkViewManagerDelegate(this)
  }

  override fun getDelegate(): ViewManagerDelegate<NuechatSdkView>? {
    return mDelegate
  }

  override fun getName(): String {
    return NAME
  }

  public override fun createViewInstance(context: ThemedReactContext): NuechatSdkView {
    return NuechatSdkView(context)
  }

  @ReactProp(name = "color")
  override fun setColor(view: NuechatSdkView?, color: Int?) {
    view?.setBackgroundColor(color ?: Color.TRANSPARENT)
  }

  companion object {
    const val NAME = "NuechatSdkView"
  }
}
