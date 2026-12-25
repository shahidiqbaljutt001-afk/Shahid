package com.royaljutt.app

import android.Manifest
import android.app.Dialog
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.view.ViewGroup
import java.net.URISyntaxException
import androidx.activity.ComponentActivity
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader

class MainActivity : ComponentActivity() {
    companion object {
        private const val WEB_MEDIA_PERMISSION_REQUEST = 1001
        private const val WEB_FILE_CHOOSER_REQUEST = 1002
    }

    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader
    private var pendingWebPermissionRequest: PermissionRequest? = null
    private var pendingFileChooser: ValueCallback<Array<Uri>>? = null
    private val popupDialogs = mutableMapOf<WebView, Dialog>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }

        val publicAssets = WebViewAssetLoader.AssetsPathHandler(this)
        assetLoader = WebViewAssetLoader.Builder()
            .setDomain("localhost")
            .addPathHandler("/", object : WebViewAssetLoader.PathHandler {
                override fun handle(path: String) = publicAssets.handle("public/$path")
            })
            .build()

        CookieManager.getInstance().setAcceptCookie(true)
        webView = createWebView()
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)
        setContentView(
            webView,
            ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        if (savedInstanceState == null) {
            webView.loadUrl("https://localhost/index.html")
        } else {
            webView.restoreState(savedInstanceState)
        }
    }

    override fun onPause() {
        CookieManager.getInstance().flush()
        super.onPause()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        webView.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    @Suppress("DEPRECATION")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == WEB_FILE_CHOOSER_REQUEST) {
            pendingFileChooser?.onReceiveValue(
                WebChromeClient.FileChooserParams.parseResult(resultCode, data)
            )
            pendingFileChooser = null
        }
    }

    @Suppress("DEPRECATION")
    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == WEB_MEDIA_PERMISSION_REQUEST) {
            val grants = permissions.indices.associate { index ->
                permissions[index] to (grantResults.getOrNull(index) == PackageManager.PERMISSION_GRANTED)
            }
            pendingWebPermissionRequest?.let { request ->
                pendingWebPermissionRequest = null
                grantWebPermissions(request, grants)
            }
        }
    }

    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        if (this::webView.isInitialized && webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }

    override fun onDestroy() {
        pendingWebPermissionRequest?.deny()
        pendingWebPermissionRequest = null
        pendingFileChooser?.onReceiveValue(null)
        pendingFileChooser = null
        popupDialogs.forEach { (popup, dialog) ->
            dialog.dismiss()
            popup.destroy()
        }
        popupDialogs.clear()
        if (this::webView.isInitialized) {
            webView.destroy()
        }
        super.onDestroy()
    }

    private fun isInAppAuthHost(host: String?): Boolean {
        val h = host?.lowercase() ?: return false
        return h == "localhost" ||
            h == "accounts.google.com" ||
            h == "accounts.youtube.com" ||
            h == "apis.google.com" ||
            h == "ssl.gstatic.com" ||
            h.endsWith(".firebaseapp.com") ||
            h.endsWith(".web.app") ||
            h.endsWith(".googleusercontent.com")
    }

    private fun createWebView(): WebView = WebView(this).apply {
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.javaScriptCanOpenWindowsAutomatically = true
        settings.setSupportMultipleWindows(true)
        settings.userAgentString = settings.userAgentString.replace("; wv", "")
        CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
        webViewClient = createWebViewClient()
        webChromeClient = createWebChromeClient()
        setBackgroundColor(android.graphics.Color.rgb(9, 8, 13))
    }

    private fun createWebViewClient() = object : WebViewClient() {
        override fun shouldOverrideUrlLoading(
            view: WebView,
            request: android.webkit.WebResourceRequest
        ): Boolean {
            val uri = request.url
            when (uri.scheme?.lowercase()) {
                "https", "http" -> {
                    if (isInAppAuthHost(uri.host)) return false
                    return try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                        true
                    } catch (_: android.content.ActivityNotFoundException) {
                        false
                    }
                }
                "intent" -> {
                    return try {
                        val externalIntent = Intent.parseUri(uri.toString(), Intent.URI_INTENT_SCHEME)
                        if (externalIntent.`package` !in setOf(
                                "com.whatsapp",
                                "com.whatsapp.w4b",
                                "com.facebook.katana",
                                "com.facebook.lite",
                                "com.facebook.orca"
                            )
                        ) return true
                        startActivity(externalIntent)
                        true
                    } catch (_: URISyntaxException) {
                        true
                    } catch (_: android.content.ActivityNotFoundException) {
                        true
                    } catch (_: SecurityException) {
                        true
                    }
                }
                "whatsapp", "fb", "mailto", "tel" -> {
                    return try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                        true
                    } catch (_: android.content.ActivityNotFoundException) {
                        true
                    }
                }
                else -> return true
            }
        }

        override fun shouldInterceptRequest(
            view: WebView,
            request: android.webkit.WebResourceRequest
        ) = if (request.url.host == "localhost") assetLoader.shouldInterceptRequest(request.url) else null
    }

    private fun createWebChromeClient() = object : WebChromeClient() {
        override fun onPermissionRequest(request: PermissionRequest) {
            runOnUiThread { requestWebPermissions(request) }
        }

        @Suppress("DEPRECATION")
        override fun onShowFileChooser(
            view: WebView,
            filePathCallback: ValueCallback<Array<Uri>>,
            fileChooserParams: FileChooserParams
        ): Boolean {
            pendingFileChooser?.onReceiveValue(null)
            pendingFileChooser = filePathCallback
            return try {
                startActivityForResult(fileChooserParams.createIntent(), WEB_FILE_CHOOSER_REQUEST)
                true
            } catch (_: android.content.ActivityNotFoundException) {
                pendingFileChooser = null
                filePathCallback.onReceiveValue(null)
                false
            }
        }

        override fun onCreateWindow(
            view: WebView,
            isDialog: Boolean,
            isUserGesture: Boolean,
            resultMsg: android.os.Message
        ): Boolean {
            val popup = createWebView()
            val dialog = Dialog(this@MainActivity).apply {
                setContentView(popup)
                show()
                window?.setLayout(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            }
            popupDialogs[popup] = dialog
            (resultMsg.obj as WebView.WebViewTransport).webView = popup
            resultMsg.sendToTarget()
            return true
        }

        override fun onCloseWindow(window: WebView) {
            popupDialogs.remove(window)?.dismiss()
            window.destroy()
        }
    }

    @Suppress("DEPRECATION")
    private fun requestWebPermissions(request: PermissionRequest) {
        pendingWebPermissionRequest?.let {
            pendingWebPermissionRequest = null
            it.deny()
        }

        val supportedResources = request.resources.filter { resource ->
            resource == PermissionRequest.RESOURCE_AUDIO_CAPTURE ||
                resource == PermissionRequest.RESOURCE_VIDEO_CAPTURE
        }
        if (supportedResources.isEmpty()) {
            request.deny()
            return
        }

        val androidPermissions = supportedResources.map { resource ->
            if (resource == PermissionRequest.RESOURCE_AUDIO_CAPTURE) {
                Manifest.permission.RECORD_AUDIO
            } else {
                Manifest.permission.CAMERA
            }
        }.distinct()
        val missingPermissions = androidPermissions.filter { permission ->
            ContextCompat.checkSelfPermission(this, permission) != PackageManager.PERMISSION_GRANTED
        }

        if (missingPermissions.isEmpty()) {
            request.grant(supportedResources.toTypedArray())
        } else {
            pendingWebPermissionRequest = request
            requestPermissions(missingPermissions.toTypedArray(), WEB_MEDIA_PERMISSION_REQUEST)
        }
    }

    private fun grantWebPermissions(
        request: PermissionRequest,
        grants: Map<String, Boolean>
    ) {
        val grantedResources = request.resources.filter { resource ->
            when (resource) {
                PermissionRequest.RESOURCE_AUDIO_CAPTURE ->
                    ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) ==
                        PackageManager.PERMISSION_GRANTED ||
                        grants[Manifest.permission.RECORD_AUDIO] == true
                PermissionRequest.RESOURCE_VIDEO_CAPTURE ->
                    ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) ==
                        PackageManager.PERMISSION_GRANTED ||
                        grants[Manifest.permission.CAMERA] == true
                else -> false
            }
        }
        if (grantedResources.isEmpty()) {
            request.deny()
        } else {
            request.grant(grantedResources.toTypedArray())
        }
    }
}
