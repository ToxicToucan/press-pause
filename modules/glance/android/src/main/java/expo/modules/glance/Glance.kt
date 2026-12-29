package expo.modules.glance

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.net.Uri
import android.util.Base64
import java.io.File
import org.json.JSONObject

/** What the widget and the notification may know. The names are those in src/domain/app/glance.ts. */
internal class Glance(json: JSONObject) {
  class Clock(json: JSONObject) {
    /** Names one stretch of playing, so a notice the player swiped away stays away until the next one. */
    val id: String = json.getString("id")
    val isRunning = json.getBoolean("isRunning")

    /** When it would have started if there had been no pauses, in milliseconds. */
    val countsFrom = json.getLong("countsFrom")

    /** Seconds, for while it is paused. */
    val length = json.getLong("length")
  }

  private val content = json.getJSONObject("content")
  val isLive = json.optBoolean("isLive")
  val isNamedWhenLocked = json.optBoolean("isNamedWhenLocked")
  val gameId = words("gameId")
  val title = words("title")
  val next = words("next")
  val nextLabel = words("nextLabel")

  /** The game's pixel art, a shade from 0 to 3 for each cell. Missing when it has a cover of its own. */
  val scene = words("scene")
  val clock = content.optJSONObject("clock")?.let(::Clock)
  val light = Colors(content.getJSONObject("light"))
  val dark = Colors(content.getJSONObject("dark"))

  private fun words(name: String) = if (content.isNull(name)) null else content.getString(name)

  class Colors(private val json: JSONObject) {
    operator fun get(name: String) = Color.parseColor(json.getString(name))
    val scene: IntArray = json.getJSONArray("scene").let { all ->
      IntArray(all.length()) { Color.parseColor(all.getString(it)) }
    }
  }

  companion object {
    private fun folder(context: Context) = File(context.filesDir, "glance").apply { mkdirs() }
    private fun coverFile(context: Context) = File(folder(context), "cover.jpg")
    private fun contentFile(context: Context) = File(folder(context), "glance.json")

    /** Keeps it for the widget, which Android can ask to draw itself while the app is closed. */
    fun save(context: Context, json: String, isLocked: Boolean): Glance {
      val all = JSONObject(json)
      val cover = all.optJSONObject("cover").takeUnless { isLocked }
      all.remove("cover")
      if (isLocked) {
        val content = all.getJSONObject("content")
        for (name in listOf("gameId", "title", "nextLabel", "next", "scene")) content.put(name, JSONObject.NULL)
      }
      val picture = cover?.let(::cut)
      val file = coverFile(context)
      if (picture == null) {
        file.delete()
      } else {
        file.outputStream().use { picture.compress(Bitmap.CompressFormat.JPEG, 88, it) }
      }
      contentFile(context).writeText(all.toString())
      return Glance(all)
    }

    fun read(context: Context): Glance? =
      runCatching { Glance(JSONObject(contentFile(context).readText())) }.getOrNull()

    fun readCover(context: Context): Bitmap? =
      coverFile(context).takeIf { it.exists() }?.let { BitmapFactory.decodeFile(it.path) }

    /** The part of the cover the player chose. */
    private fun cut(cover: JSONObject): Bitmap? {
      val bytes = Base64.decode(cover.getString("data"), Base64.DEFAULT)
      val image = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return null
      val (wide, high) = 360f to 480f
      val scale = maxOf(wide / image.width, high / image.height) * maxOf(cover.getDouble("zoom").toFloat(), 1f)
      val (width, height) = image.width * scale to image.height * scale
      val left = (wide - width) * cover.getDouble("x").toFloat()
      val top = (high - height) * cover.getDouble("y").toFloat()
      val made = Bitmap.createBitmap(wide.toInt(), high.toInt(), Bitmap.Config.ARGB_8888)
      Canvas(made).drawBitmap(
        image, null, RectF(left, top, left + width, top + height), Paint(Paint.FILTER_BITMAP_FLAG))
      return made
    }

    /** Opens the game, or the app when there is none. The scheme is the app's own and never changes. */
    fun link(context: Context, gameId: String?): Intent =
      Intent(Intent.ACTION_VIEW, Uri.parse(if (gameId == null) "gamejournal://" else "gamejournal://game/$gameId"))
        .setPackage(context.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    /** "1:02:09" or "2:09". */
    fun describe(seconds: Long): String {
      val end = "%02d".format(seconds % 60)
      return if (seconds < 3600) "${seconds / 60}:$end" else "${seconds / 3600}:${"%02d".format(seconds / 60 % 60)}:$end"
    }
  }
}
