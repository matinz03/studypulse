package tech.matinz03.studypulse.focus

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.webkit.WebResourceRequest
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

private const val SITE_HOST = "v2.study.matinz03.tech"
private const val SITE_ORIGIN = "https://v2.study.matinz03.tech"

class FocusAndroidModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FocusAndroid")
    View(StudyPulseWebView::class) {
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
  private val alerts = FocusTimerAlert(context)
  private val preferences = context.getSharedPreferences("focus_alert_preferences", Context.MODE_PRIVATE)
  private val activity get() = appContext.currentActivity
  private var lastTimer: FocusTimer? = null
  private var focusPending = false

  init {
    web.settings.apply {
      javaScriptEnabled = true
      domStorageEnabled = true
      allowFileAccess = false
      allowContentAccess = false
      mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
    }
    web.webViewClient = object : WebViewClient() {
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
    if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
      WebViewCompat.addWebMessageListener(web, "StudyPulseAndroid", setOf(SITE_ORIGIN)) { _, message, origin, mainFrame, _ ->
        if (!mainFrame || !isStudyPulse(origin)) return@addWebMessageListener
        val payload = message.data?.takeIf { it.length <= 1024 } ?: return@addWebMessageListener
        val timer = runCatching { FocusTimer.parse(JSONObject(payload)) }.getOrNull()
          ?: return@addWebMessageListener
        lastTimer = timer
        if (timer.status == "running" && !alerts.permissionGranted() && !preferences.getBoolean("asked", false)) {
          activity?.takeIf { it.hasWindowFocus() }?.let {
            preferences.edit().putBoolean("asked", true).apply()
            it.requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 26)
          }
        }
        alerts.show(timer)
      }
    }
    addView(web, LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    web.loadUrl(SITE_ORIGIN)
  }

  private fun isStudyPulse(uri: Uri): Boolean =
    uri.scheme == "https" && uri.host == SITE_HOST && uri.port in listOf(-1, 443) && uri.userInfo == null

  fun openFocus() {
    val loaded = web.url?.let { isStudyPulse(Uri.parse(it)) } == true
    focusPending = !loaded
    if (loaded) web.evaluateJavascript("window.dispatchEvent(new Event('studypulse:open-focus'));", null)
  }

  override fun onWindowFocusChanged(hasWindowFocus: Boolean) {
    super.onWindowFocusChanged(hasWindowFocus)
    if (hasWindowFocus) lastTimer?.let(alerts::show)
  }
}
