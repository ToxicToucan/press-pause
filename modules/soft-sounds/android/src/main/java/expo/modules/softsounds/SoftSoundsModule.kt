package expo.modules.softsounds

import android.media.AudioAttributes
import android.media.SoundPool
import android.net.Uri
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Plays the small sounds of the app the way Android plays the clicks of its own keyboard: quiet while the phone
 * is silent, and without stopping music.
 */
class SoftSoundsModule : Module() {
  private var pool: SoundPool? = null

  /** By place in the list. 0 for a file Android can't play. */
  private var sounds = IntArray(0)

  override fun definition() = ModuleDefinition {
    Name("SoftSounds")

    AsyncFunction("load") { files: List<String>, promise: Promise ->
      pool?.release()
      val made = SoundPool.Builder()
        .setMaxStreams(4)
        .setAudioAttributes(
          AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
        )
        .build()
      pool = made
      var waiting = files.size
      var taken = 0
      if (waiting == 0) return@AsyncFunction promise.resolve(0)
      made.setOnLoadCompleteListener { _, _, status ->
        if (status == 0) taken += 1
        waiting -= 1
        if (waiting == 0) promise.resolve(taken)
      }
      // A file that isn't there gives 0 and is never heard of again, so it has to be counted here.
      val ids = files.map { made.load(Uri.parse(it).path ?: it, 1) }.toIntArray()
      sounds = ids
      val missing = ids.count { it == 0 }
      waiting -= missing
      if (missing == files.size) promise.resolve(0)
    }.runOnQueue(expo.modules.kotlin.functions.Queues.MAIN)

    Function("play") { index: Int ->
      val sound = sounds.getOrElse(index) { 0 }
      if (sound != 0) pool?.play(sound, 1f, 1f, 1, 0, 1f)
    }

    OnDestroy {
      pool?.release()
      pool = null
    }
  }
}
