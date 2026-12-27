package com.app.player.data

import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import org.json.JSONArray
import org.json.JSONObject

data class Source(
    val id: String, val name: String, val type: String, val m3uUrl: String, val epgUrl: String,
    val serverUrl: String, val username: String, val password: String, val isDefault: Boolean,
)
data class Status(val status: String, val sources: List<Source>, val trialEndsAt: String = "")

/** Giorni di prova rimasti, arrotondati per eccesso. La data del server è in UTC. */
fun daysLeft(trialEndsAt: String, now: Long = System.currentTimeMillis()): Int? {
    val format = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
    val end = runCatching { format.parse(trialEndsAt)!!.time }.getOrNull() ?: return null
    return ((end - now + 86_399_999) / 86_400_000).toInt().coerceAtLeast(0)
}
data class SyncRow(
    val sourceId: String, val type: String, val itemId: String, val title: String, val logo: String, val kind: String,
    val progress: Int = 0, val duration: Int = 0,
)

/** Le stesse API Vercel usate dal web. */
class Api(private val base: String, val mac: String = "", val key: String = "") {
    private fun call(path: String, method: String = "GET", body: JSONObject? = null): JSONObject {
        val host = java.net.URL(base).host
        val headers = if (mac.isEmpty()) emptyMap() else mapOf("X-Device-Mac" to mac, "X-Device-Key" to key)
        return JSONObject(open(base.trimEnd('/') + path, { if (it.host == host) headers else emptyMap() }, method, body?.toString()).text())
    }

    /** Restituisce MAC e Device Key del nuovo dispositivo. */
    fun register(platform: String): Pair<String, String> {
        val r = call("/api/device/register", "POST", JSONObject().put("platform", platform))
        return r.str("virtual_mac") to r.str("device_key")
    }

    fun status(): Status {
        val r = call("/api/device/status")
        return Status(r.str("status"), r.optJSONArray("sources").objects().map {
            Source(
                it.str("id"), it.str("name"), it.str("source_type"), it.str("m3u_url"), it.str("epg_url"),
                it.str("server_url"), it.str("username"), it.str("password"), it.optBoolean("is_default"),
            )
        }, r.str("trial_ends_at"))
    }

    /** `fields`: name, source_type e i campi del tipo scelto. */
    fun addSource(fields: Map<String, String>) {
        call("/api/device/source", "POST", JSONObject(fields))
    }

    fun syncRows(): List<SyncRow> = call("/api/sync").optJSONArray("items").objects().map {
        SyncRow(
            it.str("source_id"), it.str("sync_type"), it.str("item_id"), it.str("item_title"), it.str("item_logo"),
            it.str("category_type").ifEmpty { "vod" }, it.optInt("progress_seconds"), it.optInt("duration_seconds"),
        )
    }

    fun save(row: SyncRow, deleted: Boolean) {
        val item = JSONObject()
            .put("source_id", row.sourceId).put("sync_type", row.type).put("item_id", row.itemId)
            .put("item_title", row.title).put("item_logo", row.logo).put("category_type", row.kind)
            .put("progress_seconds", row.progress).put("duration_seconds", row.duration).put("deleted", deleted)
        call("/api/sync", "POST", JSONObject().put("items", JSONArray().put(item)))
    }
}

fun provider(s: Source, mac: String): Provider = when (s.type) {
    "m3u" -> M3uProvider(s.m3uUrl, s.epgUrl)
    "xtream" -> XtreamProvider(s.serverUrl, s.username, s.password)
    else -> StalkerProvider(s.serverUrl, mac)
}
