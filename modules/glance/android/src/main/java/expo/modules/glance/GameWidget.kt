package expo.modules.glance

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.res.Configuration
import android.graphics.drawable.Icon
import android.os.Build
import android.os.Bundle
import android.widget.RemoteViews

/** The current game and what's next, in the player's own words. It shows only what the app last saved. */
class GameWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = draw(context, manager, ids)

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) =
    draw(context, manager, intArrayOf(id))

  internal companion object {
    fun drawAll(context: Context) {
      val manager = AppWidgetManager.getInstance(context) ?: return
      draw(context, manager, manager.getAppWidgetIds(ComponentName(context, GameWidget::class.java)))
    }

    /** Draws each widget on the Home Screen as a picture in its own size, and says what a tap opens. */
    private fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
      if (ids.isEmpty()) return
      val glance = Glance.read(context)
      val picture = GamePicture(context, glance, Glance.readCover(context))
      for (id in ids) {
        val room = manager.getAppWidgetOptions(id)
        val isUpright = context.resources.configuration.orientation != Configuration.ORIENTATION_LANDSCAPE
        // Android gives the size of the phone held upright as the least width and the most height.
        val wide = room.getInt(
          if (isUpright) AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH else AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH)
        val high = room.getInt(
          if (isUpright) AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT else AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT)
        val (width, height) = if (wide > 0 && high > 0) wide to high else 300 to 150
        val views = RemoteViews(context.packageName, R.layout.glance_widget)
        val day = picture.draw(width, height, isDark = false)
        val night = picture.draw(width, height, isDark = true)
        if (Build.VERSION.SDK_INT >= 31) {
          views.setIcon(R.id.glance_picture, "setImageIcon", Icon.createWithBitmap(day), Icon.createWithBitmap(night))
        } else {
          val mode = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
          views.setImageViewBitmap(R.id.glance_picture, if (mode == Configuration.UI_MODE_NIGHT_YES) night else day)
        }
        views.setContentDescription(R.id.glance_picture, picture.said)
        views.setOnClickPendingIntent(
          android.R.id.background,
          PendingIntent.getActivity(
            context, 0, Glance.link(context, glance?.gameId),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE),
        )
        manager.updateAppWidget(id, views)
      }
    }
  }
}
