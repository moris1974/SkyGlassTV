package com.app.player.data

import java.net.URL
import org.json.JSONArray
import org.json.JSONObject

fun endpoints(portal: String): List<String> {
    if (portal.endsWith(".php")) return listOf(portal)
    val base = portal.replace(Regex("""/(c/?)?(index\.html)?$"""), "").removeSuffix("/")
    return listOf("$base/server/load.php", "$base/portal.php")
}

/** Sull'app non serve il proxy: cookie MAC e token vanno direttamente al portale. */
class StalkerProvider(private val portal: String, private val mac: String) : Provider {
    private var token = ""
    private var endpoint = ""
    private var channels: List<Item>? = null

    /** La risposta è {"js": ...}: restituisce il contenuto di js (oggetto, array o null). */
    private fun raw(url: String, params: String): Any? {
        val portalHost = URL(url).host
        val text = open("$url?$params&JsHttpRequest=1-xml", { target ->
            if (target.host != portalHost) emptyMap() else buildMap {
                put("User-Agent", MAG_AGENT)
                put("Cookie", "mac=${enc(mac)}; stb_lang=en; timezone=Europe%2FRome")
                put("X-User-Agent", "Model: MAG250; Link: WiFi")
                put("Referer", "${target.protocol}://${target.authority}/c/")
                if (token.isNotEmpty()) put("Authorization", "Bearer $token")
            }
        }).text()
        return JSONObject(text).opt("js")
    }

    @Synchronized
    private fun login() {
        if (endpoint.isNotEmpty()) return
        for (url in endpoints(portal)) {
            try {
                token = ""
                val js = raw(url, "type=stb&action=handshake&token=") as? JSONObject
                token = js?.str("token").orEmpty()
                if (token.isEmpty()) continue
                endpoint = url
                runCatching { raw(url, "type=stb&action=get_profile") } // molti portali attivano qui il token
                return
            } catch (_: Exception) {
            }
        }
        error("Il portale non risponde: controlla URL e che il MAC sia registrato")
    }

    private fun call(params: String): Any? {
        login()
        return try {
            raw(endpoint, params)
        } catch (e: Exception) {
            endpoint = "" // token scaduto: al prossimo tentativo si rifà l'accesso
            error("Il portale ha rifiutato la richiesta: riprova")
        }
    }

    private fun data(js: Any?) = (js as? JSONObject)?.optJSONArray("data").objects()
    private fun type(kind: String) = if (kind == "live") "itv" else kind
    private fun image(v: String) = if (v.startsWith("http")) v else ""

    @Synchronized
    private fun allChannels() = channels ?: data(call("type=itv&action=get_all_channels")).map {
        Item(
            "live:[${jsString(it.str("cmd"))},${jsString(it.str("id"))}]", "live", it.str("name"),
            image(it.str("logo")), it.str("tv_genre_id"),
        )
    }.also { channels = it }

    // Film e serie sono paginati dal portale (di solito 14 per pagina): ne uniamo qualcuna.
    private fun ordered(kind: String, params: String, page: Int): Page {
        val items = mutableListOf<Item>()
        var more = false
        val per = 4
        for (p in (page - 1) * per + 1..page * per) {
            val js = call("type=${type(kind)}&action=get_ordered_list&p=$p&$params") as? JSONObject
            items += data(js).map {
                Item(
                    if (kind == "vod") "vod:${it.str("cmd")}" else "series:${it.str("id")}", kind, it.str("name"),
                    image(it.str("screenshot_uri")), it.str("category_id"),
                )
            }
            more = p * (js?.optInt("max_page_items", 14) ?: 14) < (js?.optInt("total_items") ?: 0)
            if (!more) break
        }
        return Page(items, more)
    }

    override fun categories(kind: String): List<Category> {
        val js = call("type=${type(kind)}&action=${if (kind == "live") "get_genres" else "get_categories"}") as? JSONArray
        return js.objects().filter { it.str("id") != "*" }.map { Category(it.str("id"), it.str("title")) }
    }
    override fun items(kind: String, category: String, page: Int) =
        if (kind == "live") slicePage(allChannels(), category, page)
        else ordered(kind, "category=${enc(category.ifEmpty { "*" })}", page)
    override fun search(kind: String, q: String) =
        if (kind == "live") matching(allChannels(), q) else ordered(kind, "category=*&search=${enc(q)}", 1).items.take(PAGE)

    override fun episodes(seriesId: String): List<Item> =
        data(call("type=series&action=get_ordered_list&movie_id=${enc(seriesId.removePrefix("series:"))}&p=1")).flatMap { season ->
            val numbers = season.optJSONArray("series") ?: JSONArray()
            (0 until numbers.length()).map { i ->
                val n = numbers.getInt(i)
                Item(
                    "ep:[${jsString(season.str("cmd"))},$n]", "series",
                    "${season.str("name")} · Episodio $n", category = season.str("name"),
                )
            }
        }

    override fun stream(id: String): String {
        val kind = id.substringBefore(':')
        val rest = id.substringAfter(':')
        val cmd: String
        val params: String
        when (kind) {
            "live" -> { cmd = JSONArray(rest).getString(0); params = "type=itv" }
            "ep" -> { val a = JSONArray(rest); cmd = a.getString(0); params = "type=vod&series=${a.getInt(1)}" }
            else -> { cmd = rest; params = "type=vod" }
        }
        val js = call("$params&action=create_link&cmd=${enc(cmd)}") as? JSONObject
        val url = js?.str("cmd").orEmpty().ifEmpty { cmd }.substringAfterLast(' ') // es. "ffmpeg http://..."
        if (!url.startsWith("http")) error("Il portale non ha fornito un indirizzo riproducibile")
        return url
    }

    override fun epg(item: Item): List<Programme> {
        val channel = JSONArray(item.id.removePrefix("live:")).getString(1)
        val js = call("type=itv&action=get_short_epg&ch_id=${enc(channel)}&size=4") as? JSONArray
        return js.objects().map { Programme(it.optLong("start_timestamp") * 1000, it.optLong("stop_timestamp") * 1000, it.str("name")) }
    }
}
