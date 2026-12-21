package expo.modules.quickshortcut

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val CHANNEL_ID = "quick-shortcut-native"
private const val NOTIFICATION_ID = 41001
private const val EXTRA_QUICK_ACTION = "money_manager_quick_action"
private const val ACTION_ADD = "add"

class QuickShortcutNotificationModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("QuickShortcutNotification")

    Events("onQuickAction")

    OnNewIntent { intent: Intent ->
      val action = intent.getStringExtra(EXTRA_QUICK_ACTION)
      if (!action.isNullOrEmpty()) {
        intent.removeExtra(EXTRA_QUICK_ACTION)
        sendEvent("onQuickAction", mapOf("action" to action))
      }
    }

    Function("consumePendingQuickAction") {
      val activity = appContext.currentActivity ?: return@Function null
      val intent = activity.intent ?: return@Function null
      val action = intent.getStringExtra(EXTRA_QUICK_ACTION)
      if (!action.isNullOrEmpty()) {
        intent.removeExtra(EXTRA_QUICK_ACTION)
        return@Function action
      }
      return@Function null
    }

    AsyncFunction("showShortcutNotification") { titleText: String, buttonText: String, accentColor: String? ->
      ensureChannel()

      val parsedAccentColor = try {
        if (!accentColor.isNullOrBlank()) Color.parseColor(accentColor) else Color.parseColor("#4F46E5")
      } catch (_: Exception) {
        Color.parseColor("#4F46E5")
      }

      val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
        ?: Intent().apply { setPackage(context.packageName) }

      launchIntent.apply {
        addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        putExtra(EXTRA_QUICK_ACTION, ACTION_ADD)
      }

      val pendingIntent = PendingIntent.getActivity(
        context,
        NOTIFICATION_ID,
        launchIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )

      val collapsedViews = RemoteViews(context.packageName, R.layout.notification_quick_shortcut).apply {
        setTextViewText(R.id.txt_expense_title, titleText)
        setTextViewText(R.id.btn_add_transaction, buttonText)
        setInt(R.id.btn_add_bg, "setColorFilter", parsedAccentColor)
        setOnClickPendingIntent(R.id.btn_add_container, pendingIntent)
      }

      val expandedViews = RemoteViews(
        context.packageName,
        R.layout.notification_quick_shortcut_expanded
      ).apply {
        setTextViewText(R.id.txt_expense_title_expanded, titleText)
        setTextViewText(R.id.btn_add_transaction_expanded, "+ Tambah Transaksi")
        setInt(R.id.btn_add_bg_expanded, "setColorFilter", parsedAccentColor)
        setOnClickPendingIntent(R.id.btn_add_container_expanded, pendingIntent)
      }

      val notificationIconRes = context.resources.getIdentifier(
        "notification_icon",
        "drawable",
        context.packageName
      )
      val smallIcon = when {
        notificationIconRes != 0 -> notificationIconRes
        context.applicationInfo.icon != 0 -> context.applicationInfo.icon
        else -> android.R.drawable.ic_input_add
      }

      val notification = NotificationCompat.Builder(context, CHANNEL_ID)
        .setSmallIcon(smallIcon)
        .setColor(parsedAccentColor)
        .setStyle(NotificationCompat.DecoratedCustomViewStyle())
        .setCustomContentView(collapsedViews)
        .setCustomBigContentView(expandedViews)
        .setContentIntent(pendingIntent)
        .setOngoing(true)
        .setAutoCancel(false)
        .setOnlyAlertOnce(true)
        .setPriority(NotificationCompat.PRIORITY_LOW)
        .build()

      NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, notification)
    }

    AsyncFunction("dismissShortcutNotification") {
      NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
    }
  }

  private fun ensureChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      ?: return
    if (manager.getNotificationChannel(CHANNEL_ID) != null) return

    val channel = NotificationChannel(
      CHANNEL_ID,
      "Shortcut Catat Cepat",
      NotificationManager.IMPORTANCE_LOW
    ).apply {
      setShowBadge(false)
      enableVibration(false)
      setSound(null, null)
    }
    manager.createNotificationChannel(channel)
  }
}
