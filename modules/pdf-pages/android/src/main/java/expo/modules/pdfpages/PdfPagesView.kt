package expo.modules.pdfpages

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.pdf.PdfRenderer
import android.os.Build
import android.view.GestureDetector
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.View
import android.view.accessibility.AccessibilityManager
import android.widget.OverScroller
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt

private class Found(val page: Int, val boxes: List<RectF>)

/** What was in view, drawn sharp, and where the view was then. */
private class Sharp(val picture: Bitmap, val zoom: Float, val shiftX: Float, val shiftY: Float)

/** One page in points, and where its top is when the whole page fits the width. */
private class Sheet(val width: Float, val height: Float) {
  var top = 0f
}

/**
 * All pages under each other. Android only draws a page into a picture, so the scrolling and pinching are here. Only
 * the pages in view and the ones beside them are kept as pictures. Zoomed in, what is in view is drawn once more, sharp.
 */
class PdfPagesView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onPlace by EventDispatcher<Map<String, Any>>()
  private val onFail by EventDispatcher<Map<String, Any>>()
  private val onFind by EventDispatcher<Map<String, Any>>()
  private val onTouch by EventDispatcher<Map<String, Any>>()

  var file: String? = null
  var startPage = 1

  /** How far into that page the top of the screen was, as a part of its height. Less than 0 is above it. */
  var startWithin = 0.0

  private val pages = Pages(context)
  private var opened: String? = null

  init {
    clipChildren = true
    addView(pages, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  fun open() {
    val wanted = file ?: return
    if (wanted == opened) return
    opened = wanted
    pages.open(wanted)
  }

  fun go(page: Int) = pages.go(page, 0.0)
  fun zoom(isIn: Boolean) = pages.zoomBy(if (isIn) 1.35f else 1 / 1.35f, pages.width / 2f, pages.height / 2f)
  fun turn(isDown: Boolean) = pages.turn(isDown)
  fun find(words: String) = pages.find(words)
  fun step(isOn: Boolean) = pages.step(isOn)
  fun close() = pages.close()

  /**
   * Draws the pages and follows the fingers. Android has a reader for PDFs but nothing that shows them, so
   * scrolling, zooming and finding are done here. On the iPhone PDFKit does all of it.
   */
  private inner class Pages(context: Context) : View(context) {
    /** Android's reader does one thing at a time, so everything it does waits in this line. */
    private val line = Executors.newSingleThreadExecutor()
    private val density = resources.displayMetrics.density
    private val gap = 8 * density
    private val paint = Paint(Paint.FILTER_BITMAP_FLAG)
    private val white = Paint().apply { color = Color.WHITE }
    private val mark = Paint().apply { color = Color.argb(110, 255, 204, 0) }
    private val markNow = Paint().apply { color = Color.argb(150, 255, 128, 0) }

    /** Only touched in `line`. */
    private var pdf: PdfRenderer? = null

    private var sheets = emptyList<Sheet>()
    private var isClosed = false
    private var laidOut = 0 to 0

    /** Pixels for one point when the widest page fills the width. */
    private var fit = 1f
    private var zoom = 1f

    /** How far the pages are moved out of the view, in pixels. */
    private var shiftX = 0f
    private var shiftY = 0f

    private val pictures = HashMap<Int, Bitmap>()
    private val asked = HashSet<Int>()

    /** The pages that are kept as pictures. Read in `line` too. */
    @Volatile private var near = 0..0

    private var sharp: Sharp? = null
    private val sharpen = Runnable { drawSharp() }

    private var found = emptyList<Found>()
    private var foundAt = 0
    @Volatile private var search = 0

    private val scroller = OverScroller(context)
    private var isTelling = false
    private var described = 0

    // MARK: - Opening

    /** Opens a file and measures its pages. They are drawn later, once they come into view. */
    fun open(address: String) = line.execute {
      val next = runCatching {
        pdf?.close()
        pdf = null
        val opened = openPdf(address)
        pdf = opened
        List(opened.pageCount) { at -> opened.openPage(at).use { Sheet(it.width.toFloat(), it.height.toFloat()) } }
      }.getOrDefault(emptyList())
      post {
        if (isClosed) return@post
        if (next.isEmpty()) {
          onFail(emptyMap())
          return@post
        }
        pictures.clear()
        asked.clear()
        sharp = null
        sheets = next
        laidOut = 0 to 0
        layOut()
      }
    }

    fun close() {
      if (isClosed) return
      isClosed = true
      removeCallbacks(sharpen)
      line.execute {
        runCatching { pdf?.close() }
        pdf = null
      }
      line.shutdown()
    }

    /** Does nothing once the reader is closed. */
    private fun inLine(work: (PdfRenderer) -> Unit) {
      if (isClosed) return
      line.execute { pdf?.let { runCatching { work(it) } } }
    }

    override fun onSizeChanged(width: Int, height: Int, oldWidth: Int, oldHeight: Int) = layOut()

    /** The room can change, such as on a folding phone that opens. The same spot stays on top. */
    private fun layOut() {
      if (sheets.isEmpty() || width == 0 || height == 0 || laidOut == width to height) return
      val isFirst = laidOut == 0 to 0
      val place = if (isFirst) startPage to startWithin else place()
      if (laidOut.first != width) {
        pictures.clear()
        asked.clear()
      }
      laidOut = width to height
      sharp = null
      fit = width / sheets.maxOf { it.width }
      var next = 0f
      for (sheet in sheets) {
        sheet.top = next
        next += sheet.height * fit + gap
      }
      zoom = 1f
      shiftX = 0f
      go(place.first, place.second)
      tell()
    }

    // MARK: - Where things are

    private val fullHeight get() = sheets.last().let { it.top + it.height * fit } * zoom

    /** Where a page is in the view now. */
    private fun boxOf(at: Int): RectF {
      val sheet = sheets[at]
      val wide = sheet.width * fit * zoom
      val x = (width * zoom - wide) / 2 - shiftX
      val y = sheet.top * zoom - shiftY
      return RectF(x, y, x + wide, y + sheet.height * fit * zoom)
    }

    /** The page at this height of the view. */
    private fun pageAt(y: Float): Int {
      val spot = (shiftY + y) / zoom
      return sheets.indexOfLast { it.top <= spot }.coerceAtLeast(0)
    }

    /** The page in view, and how far into it the top of the view is. This is what is remembered. */
    private fun place(): Pair<Int, Double> {
      val at = pageAt(height / 2f)
      val sheet = sheets[at]
      return at + 1 to ((shiftY / zoom - sheet.top) / (sheet.height * fit)).toDouble().coerceIn(-1.0, 1.0)
    }

    /**
     * Every move ends here: it stays within the pages, draws, tells the app, and gets sharp once it is
     * still.
     */
    private fun moveTo(x: Float, y: Float) {
      shiftX = x.coerceIn(0f, width * (zoom - 1))
      shiftY = y.coerceIn(0f, max(0f, fullHeight - height))
      invalidate()
      tellSoon()
      removeCallbacks(sharpen)
      if (zoom > 1f) postDelayed(sharpen, 120)
    }

    fun go(number: Int, within: Double) {
      if (sheets.isEmpty()) return
      scroller.abortAnimation()
      val sheet = sheets[number.coerceIn(1, sheets.size) - 1]
      moveTo(shiftX, (sheet.top + within.toFloat() * sheet.height * fit) * zoom)
    }

    /** Almost a screen further, or back. The last lines stay in view at the other end. */
    fun turn(isDown: Boolean) {
      if (sheets.isEmpty()) return
      scroller.abortAnimation()
      moveTo(shiftX, shiftY + height * (if (isDown) 0.85f else -0.85f))
    }

    /** The spot under the fingers stays there. */
    fun zoomBy(by: Float, x: Float, y: Float) {
      if (sheets.isEmpty()) return
      scroller.abortAnimation()
      val next = (zoom * by).coerceIn(1f, 6f)
      val times = next / zoom
      zoom = next
      if (zoom == 1f) sharp = null
      moveTo((shiftX + x) * times - x, (shiftY + y) * times - y)
    }

    /** Four times a second is enough, however fast the pages move. */
    private fun tellSoon() {
      if (isTelling) return
      isTelling = true
      postDelayed({
        isTelling = false
        tell()
      }, 250)
    }

    private fun tell() {
      if (isClosed || sheets.isEmpty() || laidOut.first == 0) return
      val (page, within) = place()
      onPlace(mapOf("page" to page, "within" to within, "of" to sheets.size))
      describe(page)
    }

    /** TalkBack reads the words of the page. Android gives them from version 15 on. */
    private fun describe(page: Int) {
      if (described == page) return
      described = page
      contentDescription = "Page $page"
      val reader = context.getSystemService(AccessibilityManager::class.java)
      if (reader?.isTouchExplorationEnabled != true || Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return
      inLine { pdf ->
        val words = pdf.openPage(page - 1).use { it.textContents.joinToString(" ") { part -> part.text } }
        post { if (described == page && words.isNotBlank()) contentDescription = "Page $page. $words" }
      }
    }

    // MARK: - Drawing

    override fun onDraw(canvas: Canvas) {
      if (sheets.isEmpty() || laidOut.first == 0) return
      val first = pageAt(0f)
      val last = pageAt(height.toFloat())
      for (at in first..last) {
        val box = boxOf(at)
        canvas.drawRect(box, white)
        pictures[at]?.let { canvas.drawBitmap(it, null, box, paint) }
      }
      sharp?.takeIf { it.zoom == zoom }?.let { canvas.drawBitmap(it.picture, it.shiftX - shiftX, it.shiftY - shiftY, paint) }
      found.forEachIndexed { index, one ->
        if (one.page !in first..last) return@forEachIndexed
        val box = boxOf(one.page)
        for (words in one.boxes) canvas.drawRect(onPage(words, box), if (index == foundAt) markNow else mark)
      }
      keepPictures(first, last)
    }

    /** From points on the page to the view. */
    private fun onPage(words: RectF, page: RectF): RectF {
      val scale = fit * zoom
      return RectF(
        page.left + words.left * scale, page.top + words.top * scale,
        page.left + words.right * scale, page.top + words.bottom * scale,
      )
    }

    /** Keeps pictures of the pages in view and one on each side. The rest would only take up memory. */
    private fun keepPictures(first: Int, last: Int) {
      near = (first - 1).coerceAtLeast(0)..(last + 1).coerceAtMost(sheets.size - 1)
      pictures.keys.retainAll { it in near }
      asked.retainAll { it in near }
      // Those in view come before the ones beside them.
      for (at in (first..last) + near) if (pictures[at] == null && asked.add(at)) drawPage(at)
    }

    /** Draws one page as a picture, beside the app. */
    private fun drawPage(at: Int) {
      val sheet = sheets[at]
      val room = laidOut
      val (wide, high) = (sheet.width * fit).roundToInt().coerceAtLeast(1) to
        (sheet.height * fit).roundToInt().coerceAtLeast(1)
      // A page as long as a whole website would be too large a picture. It stays less sharp until it is zoomed.
      val less = max(1f, high / 4096f)
      inLine { pdf ->
        // It went past before its turn came.
        if (at !in near) return@inLine
        val picture = Bitmap.createBitmap(
          (wide / less).roundToInt().coerceAtLeast(1), (high / less).roundToInt(), Bitmap.Config.ARGB_8888,
        )
        picture.eraseColor(Color.WHITE)
        pdf.openPage(at).use { it.render(picture, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY) }
        post {
          if (isClosed || laidOut.first != room.first || at !in asked) return@post
          pictures[at] = picture
          invalidate()
        }
      }
    }

    /** When zoomed in, draws only what is in view once more, as sharp as the screen can show it. */
    private fun drawSharp() {
      if (isClosed || zoom <= 1f || width == 0 || height == 0) return
      val (nowZoom, nowLeft, nowTop) = Triple(zoom, shiftX, shiftY)
      val scale = fit * zoom
      val boxes = (pageAt(0f)..pageAt(height.toFloat())).associateWith { boxOf(it) }
      val (wide, high) = width to height
      inLine { pdf ->
        val picture = Bitmap.createBitmap(wide, high, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(picture)
        for ((at, box) in boxes) {
          canvas.drawRect(box, white)
          val seen = Rect()
          box.roundOut(seen)
          if (!seen.intersect(0, 0, wide, high)) continue
          val place = Matrix().apply {
            setScale(scale, scale)
            postTranslate(box.left, box.top)
          }
          pdf.openPage(at).use { it.render(picture, seen, place, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY) }
        }
        post {
          if (isClosed || zoom != nowZoom) return@post
          sharp = Sharp(picture, nowZoom, nowLeft, nowTop)
          invalidate()
        }
      }
    }

    // MARK: - Finding

    /** Looks through all pages. A newer search ends the one before. */
    fun find(words: String) {
      val turn = ++search
      found = emptyList()
      foundAt = 0
      invalidate()
      if (words.isEmpty() || Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return
      val count = sheets.size
      inLine { pdf ->
        val all = ArrayList<Found>()
        for (at in 0 until count) {
          if (turn != search) return@inLine
          pdf.openPage(at).use { page -> page.searchText(words).mapTo(all) { Found(at, it.bounds) } }
        }
        post {
          if (isClosed || turn != search) return@post
          found = all
          val here = place().first - 1
          foundAt = all.indexOfFirst { it.page >= here }.coerceAtLeast(0)
          showFound()
        }
      }
    }

    fun step(isOn: Boolean) {
      if (found.isEmpty()) return
      foundAt = (foundAt + (if (isOn) 1 else -1) + found.size) % found.size
      showFound()
    }

    /** Goes to the place that was found, and says which one of how many it is. */
    private fun showFound() {
      found.getOrNull(foundAt)?.let { one ->
        val words = one.boxes.firstOrNull() ?: return@let
        scroller.abortAnimation()
        val spot = onPage(words, boxOf(one.page))
        // With some of the page around it, so the word isn't cut off by the edge.
        val room = 60 * density
        val x = if (spot.left < 0 || spot.right > width) shiftX + spot.left - room else shiftX
        moveTo(x, shiftY + spot.top - room)
      }
      invalidate()
      onFind(mapOf("at" to if (found.isEmpty()) 0 else foundAt + 1, "of" to found.size))
    }

    // MARK: - Touches

    private val fingers = GestureDetector(context, object : GestureDetector.SimpleOnGestureListener() {
      private var isFirstMove = true

      override fun onDown(event: MotionEvent): Boolean {
        scroller.abortAnimation()
        isFirstMove = true
        parent?.requestDisallowInterceptTouchEvent(true)
        return true
      }

      override fun onScroll(from: MotionEvent?, to: MotionEvent, x: Float, y: Float): Boolean {
        // At the end of the PDF the page around the small window scrolls on.
        if (isFirstMove && abs(y) > abs(x) && !canScrollVertically(if (y > 0) 1 else -1)) {
          parent?.requestDisallowInterceptTouchEvent(false)
        }
        isFirstMove = false
        moveTo(shiftX + x, shiftY + y)
        return true
      }

      override fun onFling(from: MotionEvent?, to: MotionEvent, x: Float, y: Float): Boolean {
        if (sheets.isEmpty()) return false
        scroller.fling(
          shiftX.roundToInt(), shiftY.roundToInt(), -x.roundToInt(), -y.roundToInt(),
          0, (width * (zoom - 1)).roundToInt(), 0, max(0f, fullHeight - height).roundToInt(),
        )
        postInvalidateOnAnimation()
        return true
      }

      /** Two quick taps make the page larger, so one tap waits until it is sure. */
      override fun onSingleTapConfirmed(event: MotionEvent): Boolean {
        onTouch(emptyMap())
        return true
      }

      override fun onDoubleTap(event: MotionEvent): Boolean {
        zoomBy(if (zoom > 1.1f) 1 / zoom else 2.5f, event.x, event.y)
        return true
      }
    })

    private val pinch = ScaleGestureDetector(context, object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
      override fun onScale(now: ScaleGestureDetector): Boolean {
        zoomBy(now.scaleFactor, now.focusX, now.focusY)
        return true
      }
    }).apply { isQuickScaleEnabled = false }

    override fun canScrollVertically(direction: Int): Boolean =
      sheets.isNotEmpty() && if (direction > 0) shiftY < fullHeight - height - 1 else shiftY > 1

    override fun onTouchEvent(event: MotionEvent): Boolean {
      pinch.onTouchEvent(event)
      fingers.onTouchEvent(event)
      return true
    }

    override fun computeScroll() {
      if (scroller.computeScrollOffset()) {
        moveTo(scroller.currX.toFloat(), scroller.currY.toFloat())
        postInvalidateOnAnimation()
      }
    }
  }
}
