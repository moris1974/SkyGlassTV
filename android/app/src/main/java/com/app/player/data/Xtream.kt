package com.app.player.data

import java.util.concurrent.ConcurrentHashMap
import kotlin.io.encoding.Base64
import kotlin.io.encoding.ExperimentalEncodingApi
import org.json.JSONArray
import org.json.JSONObject

private val ACTIONS = mapOf(
    "live" to ("get_live_categories" to "get_live_streams"),
    "vod" to ("get_vod_categories" to "get_vod_streams"),
    "series" to ("get_series_categories" to "get_series"),
)

class XtreamProvider(server: String, private val username: String, private val password: String) : Provider {
    private val base = server.replace(Regex("""/(player_api\.php.*)?$"""), "")
    private val auth = "${enc(username)}/${enc(password)}"
    private val cache = ConcurrentHashMap<String, List<Item>>()

    private fun api(action: String, extra: String = ""): String {
        val text = open("$base/player_api.php?username=${enc(username)}&password=${enc(password)}&action=$action$extra").text().trim()
        val refused = !(text.startsWith("{") || text.startsWith("[")) ||
            (text.startsWith("{") && JSONObject(text).optJSONObject("user_info")?.str("auth") == "0")
        if (refused) error("Accesso Xtream rifiutato: controlla server, username e password")
        return text
    }
    private fun list(action: String) = api(action).let { if (it.startsWith("[")) JSONArray(it).objects() else emptyList() }

    private fun load(kind: String) = cache.getOrPut(kind) {
        list(ACTIONS.getValue(kind).second).map {
            val id = when (kind) {
                "live" -> "live:${it.str("stream_id")}"
                "vod" -> "vod:${it.str("stream_id")}:${it.str("container_extension").ifEmpty { "mp4" }}"
                else -> "series:${it.str("series_id")}"
            }
            Item(id, kind, it.str("name"), it.str("stream_icon").ifEmpty { it.str("cover") }, it.str("category_id"))
        }
    }

    override fun categories(kind: String) = list(ACTIONS.getValue(kind).first).map { Category(it.str("category_id"), it.str("category_name")) }
    override fun items(kind: String, category: String, page: Int) = slicePage(load(kind), category, page)
    override fun search(kind: String, q: String) = matching(load(kind), q)

    override fun episodes(seriesId: String): List<Item> {
        val seasons = JSONObject(api("get_series_info", "&series_id=${enc(seriesId.substringAfter(':'))}")).optJSONObject("episodes")
            ?: return emptyList()
        return seasons.keys().asSequence().toList().sortedBy { it.toString().toIntOrNull() ?: 0 }.flatMap { key ->
            val season = key.toString()
            seasons.optJSONArray(season).objects().map {
                Item(
                    "ep:${it.str("id")}:${it.str("container_extension").ifEmpty { "mp4" }}", "series",
                    "S${season}E${it.str("episode_num")} ${it.str("title")}".trim(), it.optJSONObject("info")?.str("movie_image").orEmpty(), season,
                )
            }
        }
    }

    override fun stream(id: String): String {
        val parts = id.split(':')
        return if (parts[0] == "live") "$base/live/$auth/${parts[1]}.m3u8"
        else "$base/${if (parts[0] == "ep") "series" else "movie"}/$auth/${parts[1]}.${parts[2]}"
    }

    @OptIn(ExperimentalEncodingApi::class)
    override fun epg(item: Item): List<Programme> {
        val data = JSONObject(api("get_short_epg", "&stream_id=${enc(item.id.substringAfter(':'))}&limit=4"))
        return data.optJSONArray("epg_listings").objects().map {
            val title = it.str("title")
            Programme(
                it.optLong("start_timestamp") * 1000, it.optLong("stop_timestamp") * 1000,
                runCatching { Base64.decode(title).decodeToString() }.getOrDefault(title),
            )
        }
    }
}
