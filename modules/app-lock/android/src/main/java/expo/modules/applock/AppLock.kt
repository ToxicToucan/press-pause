package expo.modules.applock

import android.app.Activity
import android.app.Application
import android.app.KeyguardManager
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK
import androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import java.lang.ref.WeakReference
import org.json.JSONObject

/**
 * Covers the app until the phone says that its owner is there.
 *
 * Nobody can be locked out by a finger that isn't recognized. Android itself offers the PIN, pattern or password
 * then, and a phone that has none opens the app and turns the lock off.
 */
internal object AppLock {
  private const val onKey = "isOn"
  private const val lookKey = "look"

  var onChange: ((isOn: Boolean, isLocked: Boolean) -> Unit)? = null

  @Volatile
  var isLocked = false
    private set

  private lateinit var app: Application
  private var activity = WeakReference<Activity>(null)
  private var cover: Cover? = null
  private var prompt: BiometricPrompt? = null

  /** Once for each time the app comes back. After that there is the button. */
  private var asksInFront = true

  /** modules/glance reads this one too, so the widget and the timer leave the game's name out. Never rename it. */
  private val saved: SharedPreferences get() = app.getSharedPreferences("appLock", Context.MODE_PRIVATE)

  val isOn: Boolean get() = saved.getBoolean(onKey, false)

  private val look: Map<String, String>
    get() = JSONObject(saved.getString(lookKey, null) ?: "{}").let { all ->
      all.keys().asSequence().associateWith { all.getString(it) }
    }

  fun start(application: Application) {
    app = application
    isLocked = isOn
    application.registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
      override fun onActivityCreated(it: Activity, state: Bundle?) {
        if (!isApp(it)) return
        activity = WeakReference(it)
        keepOutOfRecents(it)
      }

      override fun onActivityResumed(it: Activity) {
        if (isApp(it)) inFront()
      }

      override fun onActivityStopped(it: Activity) {
        if (isApp(it) && !it.isChangingConfigurations) lock()
      }

      override fun onActivityDestroyed(it: Activity) {
        if (it !== activity.get()) return
        cover?.dismiss()
        cover = null
      }

      override fun onActivityStarted(it: Activity) = Unit
      override fun onActivityPaused(it: Activity) = Unit
      override fun onActivitySaveInstanceState(it: Activity, state: Bundle) = Unit
    })
  }

  /** Other libraries open pages of their own, such as for cropping a picture. */
  private fun isApp(it: Activity) = it.javaClass.simpleName == "MainActivity"

  /** What the phone would ask for, in the words the app shows. */
  fun asksFor(): String {
    if (!isDeviceSecure()) return "none"
    val canUse = BiometricManager.from(app).canAuthenticate(BIOMETRIC_WEAK) == BiometricManager.BIOMETRIC_SUCCESS
    val hasFinger = app.packageManager.hasSystemFeature(PackageManager.FEATURE_FINGERPRINT)
    return if (!canUse) "your screen lock" else if (hasFinger) "your fingerprint" else "your face"
  }

  fun dress(look: Map<String, String>) {
    saved.edit().putString(lookKey, JSONObject(look).toString()).apply()
    activity.get()?.runOnUiThread { cover?.dress(look) }
  }

  /** Asks who it is first, both to turn the lock on and off. */
  fun setOn(on: Boolean, reason: String, then: (String) -> Unit) = ask(reason) { answer ->
    if (answer == "yes") {
      saved.edit().putBoolean(onKey, on).apply()
      activity.get()?.let(::keepOutOfRecents)
      tell()
    }
    then(answer)
  }

  /** The picture of the app in the list of recent apps would show the journal. */
  private fun keepOutOfRecents(it: Activity) {
    if (Build.VERSION.SDK_INT >= 33) {
      it.setRecentsScreenshotEnabled(!isOn)
    } else if (isOn) {
      it.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
    } else {
      it.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }
  }

  /** The app went away: from here on the cover is over it. */
  private fun lock() {
    if (!isOn) return
    // Before Android 11 the phone asks for its PIN on a page of its own, which puts this one away.
    if (prompt != null && Build.VERSION.SDK_INT < 30) return
    prompt?.cancelAuthentication()
    prompt = null
    asksInFront = true
    isLocked = true
    cover()
    tell()
  }

  /** The app is back in front. It asks once by itself, and after that only when the button is tapped. */
  private fun inFront() {
    if (!isLocked) return
    cover()
    if (!asksInFront) return
    asksInFront = false
    unlock()
  }

  /** Asks, and takes the cover away when the answer is yes. */
  private fun unlock() = ask(look["reason"] ?: "Open your journal") { answer ->
    if (!isLocked || (answer != "yes" && answer != "noPasscode")) return@ask
    if (answer == "noPasscode") {
      saved.edit().putBoolean(onKey, false).apply()
      activity.get()?.let(::keepOutOfRecents)
    }
    isLocked = false
    cover?.dismiss()
    cover = null
    tell()
  }

  /** The question itself, which Android shows. The answer is one word, the same ones as on the iPhone. */
  private fun ask(reason: String, then: (String) -> Unit) {
    val page = activity.get() as? FragmentActivity ?: return then("failed")
    if (!isDeviceSecure()) return then("noPasscode")
    prompt?.cancelAuthentication()
    lateinit var mine: BiometricPrompt
    var hasAnswered = false
    fun answer(said: String) {
      if (hasAnswered) return
      hasAnswered = true
      // The app went away in the meantime, so a yes comes too late.
      val isLate = prompt !== mine
      if (!isLate) prompt = null
      then(if (isLate) "no" else said)
    }
    mine = BiometricPrompt(
      page,
      ContextCompat.getMainExecutor(app),
      object : BiometricPrompt.AuthenticationCallback() {
        override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) = answer("yes")

        override fun onAuthenticationError(code: Int, words: CharSequence) = answer(
          when (code) {
            BiometricPrompt.ERROR_NO_DEVICE_CREDENTIAL -> "noPasscode"
            BiometricPrompt.ERROR_USER_CANCELED,
            BiometricPrompt.ERROR_NEGATIVE_BUTTON,
            BiometricPrompt.ERROR_CANCELED -> "no"
            else -> "failed"
          }
        )
      },
    )
    prompt = mine
    mine.authenticate(
      BiometricPrompt.PromptInfo.Builder()
        .setTitle(reason)
        .setConfirmationRequired(false)
        .setAllowedAuthenticators(BIOMETRIC_WEAK or DEVICE_CREDENTIAL)
        .build()
    )
  }

  private fun isDeviceSecure() = (app.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).isDeviceSecure

  private fun cover() {
    val page = activity.get() ?: return
    if (cover != null || page.isFinishing) return
    cover = Cover(page, look, ::unlock).also { it.show() }
  }

  private fun tell() {
    onChange?.invoke(isOn, isLocked)
  }
}
