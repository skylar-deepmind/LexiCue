package com.lexicue.app

import android.app.Activity
import androidx.annotation.Keep
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import com.chaquo.python.Python
import com.chaquo.python.android.AndroidPlatform
import java.io.File
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.ProxySelector
import java.net.URI
import java.util.concurrent.atomic.AtomicBoolean

@Keep
@InvokeArg
class YoutubeCaptionRequest {
    lateinit var job: String
    lateinit var videoId: String
}

@Keep
@InvokeArg
class YoutubeCaptionCancellation {
    lateinit var job: String
}

@Keep
@TauriPlugin
class YoutubeCaptionPlugin(private val activity: Activity) : Plugin(activity) {
    private var active: Pair<String, AtomicBoolean>? = null

    @Command
    fun fetch(invoke: Invoke) {
        val args = invoke.parseArgs(YoutubeCaptionRequest::class.java)
        val cancelled = AtomicBoolean(false)
        synchronized(this) {
            if (active != null) {
                invoke.resolve(JSObject().put("error", "material_download_failed"))
                return
            }
            active = args.job to cancelled
        }
        Thread({
            val result = try {
                val context = activity.applicationContext
                if (!Python.isStarted()) Python.start(AndroidPlatform(context))
                val runtime = File(context.applicationInfo.nativeLibraryDir, "liblexicue_qjs.so")
                val json = Python.getInstance().getModule("youtube_captions")
                    .callAttr("fetch", args.videoId, runtime.absolutePath, youtubeProxy(), cancelled)
                    .toString()
                JSObject(json)
            } catch (_: Exception) {
                JSObject().put("error", "material_download_failed")
            } finally {
                synchronized(this) { active = null }
            }
            invoke.resolve(result)
        }, "LexiCue YouTube captions").start()
    }

    @Command
    fun cancel(invoke: Invoke) {
        val args = invoke.parseArgs(YoutubeCaptionCancellation::class.java)
        synchronized(this) { active?.takeIf { it.first == args.job }?.second?.set(true) }
        invoke.resolve()
    }

    private fun youtubeProxy(): String {
        val proxy = ProxySelector.getDefault()
            ?.select(URI("https://www.youtube.com/"))
            ?.firstOrNull { it.type() == Proxy.Type.HTTP }
        val address = proxy?.address() as? InetSocketAddress ?: return ""
        return URI("http", null, address.hostString, address.port, null, null, null).toString()
    }
}
