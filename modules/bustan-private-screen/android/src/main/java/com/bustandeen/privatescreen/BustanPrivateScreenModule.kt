package com.bustandeen.privatescreen

import android.view.WindowManager
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Turns FLAG_SECURE of the app's window on and off. */
class BustanPrivateScreenModule : Module() {
  /** What the app asked for last. Only touched on the main thread. */
  private var wanted = false

  override fun definition() = ModuleDefinition {
    Name("BustanPrivateScreen")

    AsyncFunction("setPrivate") { on: Boolean ->
      wanted = on
      apply()
    }.runOnQueue(Queues.MAIN)

    // Android may have made a new window since, which knows nothing of the flag.
    OnActivityEntersForeground { if (wanted) apply() }
  }

  private fun apply() {
    val window = appContext.currentActivity?.window ?: return
    if (wanted) window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
    else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
  }
}
