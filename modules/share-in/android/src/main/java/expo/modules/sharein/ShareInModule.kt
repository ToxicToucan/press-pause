package expo.modules.sharein

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import androidx.core.content.IntentCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.UUID
import org.json.JSONArray
import org.json.JSONObject

/**
 * Writes down what other apps shared, in the same folders as the iPhone's share extension does. Android opens the
 * app by itself for that, so there is no extension here. src/domain/files/shared-in.ts decides what it is.
 */
class ShareInModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ShareIn")

    AsyncFunction("collect") { folder: String ->
      val place = File(Uri.parse(folder).path ?: return@AsyncFunction)
      while (true) write(arrived.poll() ?: break, place)
    }
  }

  private val context: Context get() = requireNotNull(appContext.reactContext)

  /** Writes one thing that was shared into a folder of its own, with a list of what is in it. */
  private fun write(intent: Intent, place: File) {
    val pdf = pdfIn(intent)
    // Where the iPhone puts one too. src/state/files/shared-pdfs.ts looks there.
    if (pdf != null) return copyPdf(pdf, File(place.parentFile, "Inbox"))
    if (intent.action == Intent.ACTION_VIEW) return
    val id = UUID.randomUUID().toString()
    val folder = File(place, id)
    folder.mkdirs()
    val pictures = picturesIn(intent).mapIndexedNotNull { index, picture -> copy(picture, folder, index + 1) }
    val text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
    if (pictures.isEmpty() && text.isNullOrBlank()) {
      folder.deleteRecursively()
      return
    }
    val item = JSONObject()
      .put("id", id)
      .put("at", System.currentTimeMillis())
      .put("pictures", JSONArray(pictures))
      .put("text", text)
      .put("title", intent.getStringExtra(Intent.EXTRA_SUBJECT))
    File(folder, "item.json").writeText(item.toString())
  }

  /** Where the pictures are that another app sent, one or several. */
  private fun picturesIn(intent: Intent): List<Uri> {
    if (intent.type?.startsWith("image/") != true) return emptyList()
    if (intent.action == Intent.ACTION_SEND_MULTIPLE) {
      return IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java) ?: emptyList()
    }
    return listOfNotNull(IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java))
  }

  private fun pdfIn(intent: Intent): Uri? {
    val file = intent.data ?: IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)
    if (intent.action == Intent.ACTION_SEND_MULTIPLE || file == null || !isFromOutside(file)) return null
    val type = intent.type ?: runCatching { context.contentResolver.getType(file) }.getOrNull()
    return file.takeIf { type == "application/pdf" }
  }

  /** A PDF is copied, because the other app only lends it for a moment. */
  private fun copyPdf(pdf: Uri, inbox: File) {
    // The other app names it, so nothing in the name may lead out of the folder.
    val called = runCatching {
      context.contentResolver.query(pdf, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
        if (it.moveToFirst()) it.getString(0) else null
      }
    }.getOrNull().orEmpty().replace(Regex("[/\\\\\\p{Cntrl}]"), " ").trim(' ', '.').take(120)
    val name = called.replace(Regex("\\.pdf$", RegexOption.IGNORE_CASE), "").ifBlank { "Guide" }
    inbox.mkdirs()
    // Under another name first, so half a file never counts as the whole one.
    val half = File(inbox, "$name.part")
    val isWhole = runCatching {
      context.contentResolver.openInputStream(pdf)!!.use { from -> half.outputStream().use { from.copyTo(it) } }
    }.isSuccess
    if (!isWhole || !half.renameTo(File(inbox, "$name.pdf"))) half.delete()
  }

  /** Only what another app hands over. An address of a file could be one of our own, such as the journal. */
  private fun isFromOutside(file: Uri) =
    file.scheme == "content" && file.authority?.startsWith(context.packageName) != true

  /** The name of its copy. Null when the other app doesn't let go of it, or it isn't a picture. */
  private fun copy(picture: Uri, folder: File, number: Int): String? {
    if (!isFromOutside(picture)) return null
    val type = context.contentResolver.getType(picture) ?: "image/jpeg"
    if (!type.startsWith("image/")) return null
    val name = "$number.${MimeTypeMap.getSingleton().getExtensionFromMimeType(type) ?: "jpg"}"
    return runCatching {
      context.contentResolver.openInputStream(picture)!!.use { from ->
        File(folder, name).outputStream().use { from.copyTo(it) }
      }
      name
    }.getOrNull()
  }
}
