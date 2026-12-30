package com.bustandeen.reminders

import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationManagerCompat
import expo.modules.notifications.notifications.model.Notification
import expo.modules.notifications.notifications.model.NotificationBehaviorRecord
import expo.modules.notifications.service.NotificationsService
import expo.modules.notifications.service.delegates.ExpoPresentationDelegate
import expo.modules.notifications.service.interfaces.PresentationDelegate

/** The library's service, with one prayer and one fasting reminder on the screen at a time (see the README). */
class BustanNotificationsService : NotificationsService() {
  override fun getPresentationDelegate(context: Context): PresentationDelegate = NewestOnly(context)

  override fun handleIntent(context: Context, intent: Intent) {
    // The person allowed exact alarms: set the waiting reminders again, now on time. Android took them away when the
    // permission was, and says nothing to the app then.
    if (intent.action == AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED) {
      onSetupScheduledNotifications(context, intent)
    } else {
      super.handleIntent(context, intent)
    }
  }
}

/** The reminders that take the place of older ones, in the order of the day. Suhoor and iftar too: 14 days of both would
 *  fill Android's limit and shut out the prayers. */
private val KINDS = mapOf(
  "prayer" to listOf("fajr", "dhuhr", "asr", "maghrib", "isha"),
  "fasting" to listOf("suhoor", "suhoor90", "suhoor60", "suhoor45", "suhoor30", "suhoor15", "iftar")
)

/** Kind and place in time of a tag such as "prayer:2027-01-05-asr"; null for anything else. */
private fun placeOf(tag: String?): Pair<String, String>? {
  val kind = tag?.substringBefore(':', "") ?: return null
  val name = tag.substringAfterLast('-')
  val turn = KINDS[kind]?.indexOf(name) ?: return null
  if (turn < 0) return null
  return kind to tag.substringAfter(':').removeSuffix(name) + turn
}

private class NewestOnly(context: Context) : ExpoPresentationDelegate(context) {
  override fun presentNotification(notification: Notification, behavior: NotificationBehaviorRecord?) {
    // First the new one: if the phone stops the app in between, an old one stays rather than none.
    super.presentNotification(notification, behavior)
    val (kind, time) = placeOf(notification.notificationRequest.identifier) ?: return
    val manager = NotificationManagerCompat.from(context)
    for (shown in manager.activeNotifications) {
      val place = placeOf(shown.tag) ?: continue
      if (place.first == kind && place.second < time) manager.cancel(shown.tag, shown.id)
    }
  }
}
