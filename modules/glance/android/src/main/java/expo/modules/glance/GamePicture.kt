package expo.modules.glance

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import java.io.File
import org.json.JSONObject

/**
 * Draws the widget: the game's picture with what's next in a box, like the ones people talk in in old games. The
 * same as GameView in modules/glance/widget, but for the running time, which a picture can't show.
 */
internal class GamePicture(private val context: Context, private val glance: Glance?, private val cover: Bitmap?) {
  private val dot = context.resources.displayMetrics.density
  private val name = context.applicationInfo.loadLabel(context.packageManager).toString()
  private val state = glance?.clock?.let { if (it.isRunning) "Playing" else "Paused" }

  /** For TalkBack. */
  val said: String =
    if (glance?.title == null) "Open $name to see your game here"
    else listOfNotNull(
      state, glance.title, listOfNotNull(glance.nextLabel, glance.next).joinToString(": ").ifEmpty { null },
    ).joinToString(", ")

  /** The size is in points. */
  fun draw(width: Int, height: Int, isDark: Boolean): Bitmap {
    val made = Bitmap.createBitmap((width * dot).toInt(), (height * dot).toInt(), Bitmap.Config.ARGB_8888)
    val canvas = Canvas(made)
    canvas.scale(dot, dot)
    val colors = glance?.let { if (isDark) it.dark else it.light } ?: if (isDark) midnight else beige
    val isWide = width >= height * 1.4
    backdrop(canvas, colors, width.toFloat(), height.toFloat(), isWide)
    state?.let { chip(canvas, colors, it) }
    words(canvas, colors, width.toFloat(), height.toFloat(), isWide)
    return made
  }

  /** The game's cover, or its pixel art when it has none. */
  private fun backdrop(canvas: Canvas, colors: Glance.Colors, width: Float, height: Float, isWide: Boolean) {
    canvas.drawColor(colors["background"])
    if (cover != null) {
      if (!isWide) return fill(canvas, cover, RectF(0f, 0f, width, height), across = 0.5f, down = 0f)
      // A cover is tall, so a wide widget shows it whole on a blurred copy, as the app does.
      val tiny = Bitmap.createScaledBitmap(cover, 9, 12, true)
      fill(canvas, tiny, RectF(0f, 0f, width, height))
      canvas.drawColor(Color.argb(64, 0, 0, 0))
      val high = height - 30
      val right = width - 18
      window(canvas, colors["surface"], colors["line"], colors["shadow"], RectF(right - high * 0.75f, 15f, right, 15 + high), 3f)
      fill(canvas, cover, RectF(right - high * 0.75f + 2, 17f, right - 2, 13 + high))
      return
    }
    val art = glance?.scene?.let { paint(it, colors.scene) } ?: return
    // The subject is on the right of the wide picture. A square one has it to the right of the state.
    val part = if (isWide) art else Bitmap.createBitmap(art, 57, 0, art.height, art.height)
    fill(canvas, part, RectF(0f, 0f, width, height), across = 1f, isPixels = true)
  }

  /** Playing or paused, as on a banner in the app. */
  private fun chip(canvas: Canvas, colors: Glance.Colors, state: String) {
    val isRunning = glance?.clock?.isRunning == true
    val ink = letters(pixel, 11f, colors["text"])
    val place = RectF(10f, 13f, 10 + 3 + 18 + 6 + ink.measureText(state) + 7, 37f)
    window(canvas, colors["surface"], colors["line"], colors["shadow"], place, 3f)
    val icon = RectF(place.left + 4, place.top + 4, place.left + 20, place.top + 20)
    canvas.drawRect(icon, Paint().apply { color = colors[if (isRunning) "playing" else "paused"] })
    sign(canvas, isRunning, icon, colors[if (isRunning) "onPlaying" else "onPaused"])
    canvas.drawText(state, icon.right + 6, place.centerY() - (ink.ascent() + ink.descent()) / 2, ink)
  }

  /** The box with the name of the game and what is next. */
  private fun words(canvas: Canvas, colors: Glance.Colors, width: Float, height: Float, isWide: Boolean) {
    val hasPicture = cover != null || glance?.scene != null
    val left = if (isWide) 12f else 10f
    val right = if (isWide && hasPicture) width * 0.6f else width - 14
    val (across, down) = if (isWide) 12f to 10f else 8f to 7f
    val room = (right - left - across * 2).toInt().coerceAtLeast(20)
    val title = glance?.title
    val next = glance?.next
    val lines = if (title == null) {
      listOf(lay("Open $name to see your game here.", letters(note, 16f, colors["text"]), room, 4))
    } else {
      // Under a state in a low widget there is no room for more.
      val most = if (height < 130) 1 else if (height < 160) 2 else 3
      listOfNotNull(
        lay(title, letters(pixel, if (isWide || next == null) 16.5f else 11f, colors["title"]), room, if (next == null) most else 1),
        next?.let { lay(it, letters(note, 16f, colors["text"]), room, most) },
      )
    }
    val gap = if (isWide) 5f else 2f
    val high = lines.sumOf { it.height } + gap * (lines.size - 1) + down * 2
    val box = RectF(left, height - 15 - high, right, height - 15)
    window(canvas, colors["surface"], colors["edge"], colors["shadow"], box, 4f)
    var top = box.top + down
    for (line in lines) {
      canvas.save()
      canvas.translate(box.left + across, top)
      line.draw(canvas)
      canvas.restore()
      top += line.height + gap
    }
  }

  private fun lay(text: String, paint: TextPaint, room: Int, most: Int) =
    StaticLayout.Builder.obtain(text, 0, text.length, paint, room)
      .setAlignment(Layout.Alignment.ALIGN_NORMAL)
      .setIncludePad(false)
      .setMaxLines(most)
      .setEllipsize(TextUtils.TruncateAt.END)
      .build()

  private fun letters(font: Typeface, size: Float, ink: Int) = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
    typeface = font
    textSize = size
    color = ink
  }

  /** The edge and hard shadow of a window in the app. */
  private fun window(canvas: Canvas, surface: Int, line: Int, shadow: Int, place: RectF, depth: Float) {
    canvas.drawRect(RectF(place).apply { offset(depth, depth) }, Paint().apply { color = shadow })
    canvas.drawRect(place, Paint().apply { color = line })
    canvas.drawRect(RectF(place).apply { inset(2f, 2f) }, Paint().apply { color = surface })
  }

  /** The app's pause and play signs, 14 by 16 pixels, as in pause-mark.tsx. */
  private fun sign(canvas: Canvas, isPlaying: Boolean, place: RectF, ink: Int) {
    val size = place.width() * 0.54f / 14
    val path = Path()
    fun trace(steps: String, from: Int) {
      path.moveTo(place.centerX() + (from - 7) * size, place.centerY() - 8 * size)
      for (step in steps.split(' ')) {
        val length = step.drop(1).toInt() * size
        if (step[0] == 'h') path.rLineTo(length, 0f) else path.rLineTo(0f, length)
      }
      path.close()
    }
    if (isPlaying) {
      trace("h2 v1 h1 v1 h2 v1 h1 v1 h2 v1 h1 v1 h2 v1 h1 v2 h-1 v1 h-2 v1 h-1 v1 h-2 v1 h-1 v1 h-2 v1 h-1 v1 h-2", 1)
    } else {
      for (from in listOf(0, 8)) trace("h6 v16 h-1 v-1 h-1 v-1 h-2 v1 h-1 v1 h-1", from)
    }
    canvas.drawPath(path, Paint().apply { color = ink })
  }

  private val pixel get() = font(context, "departuremonoregular")
  private val note get() = font(context, "fusionpixel_fusionpixel12pxproportionalja")

  companion object {
    /** Across. src/components/pictures/widget-art.ts makes 122 by 57 shades, with the subject on the right. */
    private const val columns = 122

    /** One pixel for each cell. Making it larger without smoothing keeps the edges sharp. */
    fun paint(scene: String, shades: IntArray): Bitmap? {
      val rows = scene.length / columns
      if (rows == 0 || shades.size != 4 || scene.any { it !in '0'..'3' }) return null
      return Bitmap.createBitmap(
        IntArray(columns * rows) { shades[scene[it] - '0'] }, columns, rows, Bitmap.Config.ARGB_8888)
    }

    /** Fills its place and cuts off the rest. `across` and `down` say which part stays, from 0 to 1. */
    private fun fill(
      canvas: Canvas, image: Bitmap, place: RectF, across: Float = 0.5f, down: Float = 0.5f, isPixels: Boolean = false,
    ) {
      val scale = maxOf(place.width() / image.width, place.height() / image.height)
      val (width, height) = place.width() / scale to place.height() / scale
      val left = (image.width - width) * across
      val top = (image.height - height) * down
      canvas.save()
      canvas.clipRect(place)
      // Whole cells only, moved by the part of one that is cut off.
      canvas.translate(place.left - left * scale, place.top - top * scale)
      canvas.drawBitmap(
        image, Rect(0, 0, image.width, image.height), RectF(0f, 0f, image.width * scale, image.height * scale),
        Paint().apply { isFilterBitmap = !isPixels })
      canvas.restore()
    }

    private val fonts = mutableMapOf<String, Typeface>()

    /** The app's own letters, which the build keeps under the name of their file. */
    @Synchronized
    private fun font(context: Context, name: String): Typeface = fonts.getOrPut(name) {
      runCatching {
        val id = context.resources.getIdentifier("assets_fonts_$name", "raw", context.packageName)
        val copy = File(context.cacheDir, "glance-$name")
        if (!copy.exists()) {
          context.resources.openRawResource(id).use { from -> copy.outputStream().use { from.copyTo(it) } }
        }
        Typeface.createFromFile(copy)
      }.getOrDefault(Typeface.MONOSPACE)
    }

    /** Midnight and Beige, the app's own colors, until it has sent the player's. */
    private val midnight = Glance.Colors(JSONObject("""{"background":"#15151c","surface":"#202029","line":"#777790",
      "title":"#91bded","edge":"#91bded","shadow":"#08080c","text":"#e8e6f0","playing":"#91bded","onPlaying":"#15151c",
      "paused":"#adabbd","onPaused":"#202029","scene":["#1b2733","#5a7f8f","#efe3c0","#101218"]}"""))
    private val beige = Glance.Colors(JSONObject("""{"background":"#cbc3ae","surface":"#f3eee1","line":"#26221c",
      "title":"#26221c","edge":"#26221c","shadow":"#26221c","text":"#26221c","playing":"#b23a24","onPlaying":"#ffffff",
      "paused":"#4f493d","onPaused":"#f3eee1","scene":["#2f5a5c","#8fb3a2","#f6e7b4","#26221c"]}"""))
  }
}
