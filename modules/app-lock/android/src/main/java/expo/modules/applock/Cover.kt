package expo.modules.applock

import android.app.Activity
import android.app.Dialog
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.graphics.drawable.toDrawable
import androidx.core.view.WindowCompat
import java.io.File

/**
 * The page over a locked app: the pause mark, a line that says it is locked, and a button to ask again. It is a
 * window of its own, so it also lies over menus.
 */
internal class Cover(
  private val page: Activity,
  private var look: Map<String, String>,
  private val onUnlock: () -> Unit,
) : Dialog(page, android.R.style.Theme_DeviceDefault_NoActionBar) {
  private val mark = Mark(page)
  private val words = TextView(page)
  private val button = TextView(page)

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val dot = page.resources.displayMetrics.density
    fun dp(size: Int) = (size * dot).toInt()
    val letters = pixelFont(page)
    words.apply {
      textSize = 22f
      gravity = Gravity.CENTER
      typeface = letters
    }
    button.apply {
      textSize = 16.5f
      typeface = letters
      gravity = Gravity.CENTER
      minHeight = dp(48)
      setPadding(dp(24), dp(10), dp(24), dp(10))
      isClickable = true
      isFocusable = true
      setOnClickListener { onUnlock() }
    }
    val room = ViewGroup.LayoutParams.WRAP_CONTENT
    val column = LinearLayout(page).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setPadding(dp(32), dp(32), dp(32), dp(32))
      addView(mark, LinearLayout.LayoutParams(dp(56), dp(64)))
      addView(words, LinearLayout.LayoutParams(room, room).apply { setMargins(0, dp(24), 0, dp(24)) })
      addView(button, LinearLayout.LayoutParams(room, room))
    }
    setContentView(column)
    setCancelable(false)
    window?.let {
      it.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
      it.setWindowAnimations(0)
      WindowCompat.setDecorFitsSystemWindows(it, false)
    }
    dress(look)
  }

  /** Back leaves the app, as it would on a page with nothing behind it. */
  @Deprecated("Deprecated in Java")
  override fun onBackPressed() {
    page.moveTaskToBack(true)
  }

  fun dress(next: Map<String, String>) {
    look = next
    val dot = page.resources.displayMetrics.density
    val background = color("background", "#15151c")
    window?.let {
      it.setBackgroundDrawable(background.toDrawable())
      WindowCompat.getInsetsController(it, it.decorView).apply {
        isAppearanceLightStatusBars = look["statusBar"] == "dark"
        isAppearanceLightNavigationBars = look["statusBar"] == "dark"
      }
    }
    mark.color = color("mark", "#e8a33d")
    words.text = look["title"] ?: "Your journal is locked"
    words.setTextColor(color("text", "#e6e6ec"))
    button.text = look["unlock"] ?: "Unlock"
    button.contentDescription = button.text
    button.setTextColor(color("onButton", "#15151c"))
    button.background = GradientDrawable().apply {
      setColor(color("button", "#e8a33d"))
      setStroke((2 * dot).toInt(), color("line", "#e6e6ec"))
    }
  }

  private fun color(name: String, usual: String) =
    runCatching { Color.parseColor(look[name]) }.getOrElse { Color.parseColor(usual) }
}

/** The app's own letters, which the build keeps under the name of their file. */
private fun pixelFont(context: Context): Typeface = runCatching {
  val id = context.resources.getIdentifier("assets_fonts_departuremonoregular", "raw", context.packageName)
  val copy = File(context.cacheDir, "lock-letters.otf")
  if (!copy.exists()) context.resources.openRawResource(id).use { from -> copy.outputStream().use { from.copyTo(it) } }
  Typeface.createFromFile(copy)
}.getOrDefault(Typeface.MONOSPACE)

/** The two bookmarks from pause-mark.tsx, on the same grid of 14 by 16. */
private class Mark(context: Context) : View(context) {
  private val paint = Paint()
  var color: Int by paint::color

  /** Left edge, how wide, and how far down each part of a bookmark reaches. */
  private val parts = listOf(listOf(0, 1, 16), listOf(1, 1, 15), listOf(2, 2, 14), listOf(4, 1, 15), listOf(5, 1, 16))

  override fun onDraw(canvas: Canvas) {
    val dot = width / 14f
    for (start in listOf(0, 8)) {
      for ((x, wide, high) in parts) {
        canvas.drawRect((start + x) * dot, 0f, (start + x + wide) * dot, high * dot, paint)
      }
    }
  }
}
