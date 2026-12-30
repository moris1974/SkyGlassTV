package com.app.player.player

import android.content.Context
import android.content.Intent
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.net.URL

object AutoUpdater {
        private const val GITHUB_API = "https://api." + "github.com/repos/moris1974/SkyGlassTV/releases/latest"

    data class UpdateInfo(val version: String, val apkUrl: String)

    suspend fun checkUpdate(currentVersion: String): UpdateInfo? = withContext(Dispatchers.IO) {
        try {
            val conn = URL(GITHUB_API).openConnection().apply {
                setRequestProperty("Accept", "application/vnd.github+json")
                setRequestProperty("User-Agent", "SkyGlassTV-App")
                connectTimeout = 10_000
                readTimeout = 10_000
            }
            val json = JSONObject(conn.getInputStream().bufferedReader().readText())
            val latestTag = json.getString("tag_name").removePrefix("v").trim()
            val current = currentVersion.removePrefix("v").trim()

            if (latestTag.isNotEmpty() && latestTag != current) {
                val assets = json.getJSONArray("assets")
                for (i in 0 until assets.length()) {
                    val asset = assets.getJSONObject(i)
                    val name = asset.getString("name")
                    if (name.endsWith(".apk")) {
                        return@withContext UpdateInfo(latestTag, asset.getString("browser_download_url"))
                    }
                }
            }
            null
        } catch (e: Exception) {
            null
        }
    }

    suspend fun downloadAndInstall(context: Context, apkUrl: String) = withContext(Dispatchers.IO) {
        try {
            val file = File(context.externalCacheDir, "update.apk")
            URL(apkUrl).openStream().use { input ->
                file.outputStream().use { output -> input.copyTo(output) }
            }
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }
}
