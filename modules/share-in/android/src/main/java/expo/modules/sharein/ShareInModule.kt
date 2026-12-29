package expo.modules.sharein

import android.content.Context
import android.content.Intent
import android.net.Uri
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

  private fun write(intent: Intent, place: File) {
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

  private fun picturesIn(intent: Intent): List<Uri> {
    if (intent.type?.startsWith("image/") != true) return emptyList()
    if (intent.action == Intent.ACTION_SEND_MULTIPLE) {
      return IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java) ?: emptyList()
    }
    return listOfNotNull(IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java))
  }

  /** The name of its copy. Null when the other app doesn't let go of it, or it isn't a picture. */
  private fun copy(picture: Uri, folder: File, number: Int): String? {
    // Only what another app hands over. An address of a file could be one of our own, such as the journal.
    if (picture.scheme != "content" || picture.authority?.startsWith(context.packageName) == true) return null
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
