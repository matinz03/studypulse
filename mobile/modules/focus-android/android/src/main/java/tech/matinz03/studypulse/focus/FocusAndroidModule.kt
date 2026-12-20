package tech.matinz03.studypulse.focus

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.graphics.Color
import android.os.Build
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.pm.PackageInfoCompat
import androidx.core.view.WindowCompat
import androidx.webkit.JavaScriptReplyProxy
import expo.modules.kotlin.viewevent.EventDispatcher
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.views.ExpoView
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.util.UUID

private const val SITE_HOST = "study.matinz03.tech"

class FocusAndroidModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FocusAndroid")
    Function("getInstalledVersionCode") {
      val context = requireNotNull(appContext.reactContext)
      @Suppress("DEPRECATION")
      val info = context.packageManager.getPackageInfo(context.packageName, 0)
      PackageInfoCompat.getLongVersionCode(info).toDouble()
    }
    View(StudyPulseWebView::class) {
      Events("onSiteTheme")
      Prop("focusRequest") { view: StudyPulseWebView, request: Int ->
        if (request > 0) view.openFocus()
      }
    }
  }
}

@SuppressLint("SetJavaScriptEnabled")
class StudyPulseWebView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  override val shouldUseAndroidLayout = true
  private val web = WebView(context)
  private val runtime = FocusTimerRuntime(context.applicationContext)
  private val onSiteTheme by EventDispatcher<Map<String, Any>>()
  private var reply: JavaScriptReplyProxy? = null
  private val preferences = context.getSharedPreferences("focus_alert_preferences", Context.MODE_PRIVATE)
  private val activity get() = appContext.currentActivity
  private var focusPending = false
  private var photoPicker: ActivityResultLauncher<PickVisualMediaRequest>? = null
  private var photoResult: ValueCallback<Array<Uri>>? = null
  @Volatile private var selectedPhoto: Uri? = null

  init {
    web.setBackgroundColor(Color.rgb(16, 20, 17))
    web.settings.apply {
      javaScriptEnabled = true
      domStorageEnabled = true
      useWideViewPort = true
      loadWithOverviewMode = true
      allowFileAccess = false
      allowContentAccess = true
      mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
    }
    web.webViewClient = object : WebViewClient() {
      override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
        if (request.url.scheme == "content" && request.url != selectedPhoto) {
          return WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(byteArrayOf()))
        }
        return null
      }

      override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
        if (!request.isForMainFrame || isStudyPulse(request.url)) return false
        if (request.url.scheme == "https") {
          runCatching { activity?.startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
        }
        return true
      }

      override fun onPageFinished(view: WebView, url: String) {
        if (focusPending && isStudyPulse(Uri.parse(url))) openFocus()
      }
    }
    web.webChromeClient = object : WebChromeClient() {
      override fun onShowFileChooser(
        view: WebView,
        callback: ValueCallback<Array<Uri>>,
        params: FileChooserParams,
      ): Boolean {
        val trusted = view.url?.let { isStudyPulse(Uri.parse(it)) } == true
        val host = activity as? ComponentActivity
        if (!trusted || host == null || params.mode != FileChooserParams.MODE_OPEN ||
            params.acceptTypes.none { it.startsWith("image/") } || photoResult != null) {
          callback.onReceiveValue(null)
          return true
        }
        photoResult = callback
        try {
          if (photoPicker == null) {
            photoPicker = host.activityResultRegistry.register(
              "studypulse-photo-" + UUID.randomUUID(),
              ActivityResultContracts.PickVisualMedia(),
            ) { uri ->
              val stillTrusted = web.url?.let { isStudyPulse(Uri.parse(it)) } == true
              val photo = uri?.takeIf { stillTrusted && it.scheme == "content" }
              selectedPhoto = photo
              photoResult?.onReceiveValue(photo?.let { arrayOf(it) })
              photoResult = null
            }
          }
          photoPicker?.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
        } catch (_: RuntimeException) {
          photoResult?.onReceiveValue(null)
          photoResult = null
        }
        return true
      }
    }
    if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
      WebViewCompat.addWebMessageListener(web, "StudyPulseAndroidV2", setOf(SITE_ORIGIN)) { _, message, origin, mainFrame, proxy ->
        if (!mainFrame || !isStudyPulse(origin)) return@addWebMessageListener
        val payload = message.data?.takeIf { it.length <= 2048 } ?: return@addWebMessageListener
        val value = runCatching { JSONObject(payload) }.getOrNull() ?: return@addWebMessageListener
        when (value.optString("type")) {
          "theme" -> updateTheme(value)
          "notification-settings" -> openNotificationSettings()
          "focus-state-request" -> {
            reply = proxy
            runtime.result()?.let(proxy::postMessage)
          }
          "focus-timer" -> {
            val timer = FocusTimer.parse(value) ?: return@addWebMessageListener
            if (timer.status == "running" && !runtime.alerts.permissionGranted() && !preferences.getBoolean("asked", false)) {
              activity?.takeIf { it.hasWindowFocus() }?.let {
                preferences.edit().putBoolean("asked", true).apply()
                it.requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 26)
              }
            }
            runtime.receive(value)
          }
        }
      }
    }
    addView(web, LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    web.loadUrl(SITE_ORIGIN, mapOf("Cache-Control" to "no-cache"))
  }

  private fun isStudyPulse(uri: Uri): Boolean =
    uri.scheme == "https" && uri.host == SITE_HOST && uri.port in listOf(-1, 443) && uri.userInfo == null

  fun openFocus() {
    val loaded = web.url?.let { isStudyPulse(Uri.parse(it)) } == true
    focusPending = !loaded
    if (loaded) web.evaluateJavascript("window.dispatchEvent(new Event('studypulse:open-focus'));", null)
  }

  private fun openNotificationSettings() {
    val host = activity?.takeIf { it.hasWindowFocus() } ?: return
    if (Build.VERSION.SDK_INT >= 36) {
      val promotion = Intent(Settings.ACTION_APP_NOTIFICATION_PROMOTION_SETTINGS)
        .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
      if (runCatching { host.startActivity(promotion) }.isSuccess) return
    }
    val settings = if (Build.VERSION.SDK_INT >= 26) {
      Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
    } else {
      Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
    }
    runCatching { host.startActivity(settings) }
  }

  private fun updateTheme(value: JSONObject) {
    val background = value.optString("background")
    if (!background.matches(Regex("#[0-9a-fA-F]{6}"))) return
    val light = value.optBoolean("light")
    web.setBackgroundColor(Color.parseColor(background))
    onSiteTheme(mapOf("background" to background, "light" to light))
    activity?.window?.let { window ->
      WindowCompat.getInsetsController(window, web).isAppearanceLightNavigationBars = light
      if (Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false
    }
  }

  override fun onWindowFocusChanged(hasWindowFocus: Boolean) {
    super.onWindowFocusChanged(hasWindowFocus)
    if (hasWindowFocus) {
      runtime.refresh()
      runtime.result()?.let { result -> reply?.let { runCatching { it.postMessage(result) } } }
    }
  }

  override fun onDetachedFromWindow() {
    photoResult?.onReceiveValue(null)
    photoResult = null
    photoPicker?.unregister()
    photoPicker = null
    selectedPhoto = null
    super.onDetachedFromWindow()
  }
}
