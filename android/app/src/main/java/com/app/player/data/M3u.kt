package com.app.player.data

// Stesso hash del web (parsers/m3u.ts): gli ID devono coincidere.
fun hash(s: String): String {
    var a = 0x811c9dc5.toInt()
    var b = 0x1000193
    for (c in s) {
        a = (a xor c.code) * 16777619
        b = (b xor c.code) * 2246822519L.toInt()
    }
    return a.toUInt().toString(36) + b.toUInt().toString(36)
}

private val EPISODE = Regex("""^(.*?)[\s._-]*\bS(\d{1,2})\s*E(\d{1,3})\b""", RegexOption.IGNORE_CASE)
private val VIDEO = Regex("""\.(mp4|mkv|avi|mov)$""", RegexOption.IGNORE_CASE)
private val EPISODE_FILE = Regex("""\.(mp4|mkv|avi)$""", RegexOption.IGNORE_CASE)
private val QUOTED = Regex("\"[^\"]*\"")

class Playlist(val items: List<Item>, val episodes: Map<String, List<Item>>, val epgUrl: String)

fun parseM3u(lines: Sequence<String>): Playlist {
    val items = mutableListOf<Item>()
    val episodes = LinkedHashMap<String, MutableList<Item>>()
    var epgUrl = ""
    var info = ""
    var group = ""
    for (raw in lines) {
        val line = raw.trim().trimStart('\uFEFF')
        if (line.startsWith("#EXTM3U")) epgUrl = Regex("(?:url-tvg|x-tvg-url)=\"([^\",]+)").find(line)?.groupValues?.get(1).orEmpty()
        else if (line.startsWith("#EXTINF")) info = line
        else if (line.startsWith("#EXTGRP:")) group = line.drop(8).trim()
        else if (line.isNotEmpty() && !line.startsWith("#") && info.isNotEmpty()) {
            fun attr(n: String) = Regex("$n=\"([^\"]*)\"").find(info)?.groupValues?.get(1).orEmpty()
            // il nome segue la prima virgola fuori dalle virgolette
            val name = info.replace(QUOTED, "\"\"").substringAfter(',', "").trim().ifEmpty { attr("tvg-name") }.ifEmpty { "Senza nome" }
            val category = attr("group-title").ifEmpty { group }.ifEmpty { "Altro" }
            val ep = EPISODE.find(name)
            val path = line.substringBefore('?')
            val lower = path.lowercase()
            val kind = when {
                "/series/" in lower || (ep != null && EPISODE_FILE.containsMatchIn(path)) -> "series"
                "/movie/" in lower || VIDEO.containsMatchIn(path) -> "vod"
                else -> "live"
            }
            val item = Item("$kind:${hash(line)}", kind, name, attr("tvg-logo"), category, attr("tvg-id"), line)
            if (kind == "series") {
                val show = ep?.groupValues?.get(1)?.trim().orEmpty().ifEmpty { name }
                val id = "series:${hash(show)}"
                episodes.getOrPut(id) {
                    items.add(Item(id, kind, show, item.logo, category))
                    mutableListOf()
                }.add(item.copy(id = "ep:${hash(line)}"))
            } else items.add(item)
            info = ""
            group = ""
        }
    }
    return Playlist(items, episodes, epgUrl)
}

class M3uProvider(private val m3uUrl: String, private val epgUrl: String) : Provider {
    private val playlist by lazy { open(m3uUrl).bufferedReader().useLines { parseM3u(it) } }
    private val guide by lazy {
        val url = epgUrl.ifEmpty { playlist.epgUrl }
        if (url.isEmpty()) emptyMap() else parseXmltv(open(url))
    }

    private fun of(kind: String) = playlist.items.filter { it.kind == kind }
    override fun categories(kind: String) = of(kind).map { it.category }.distinct().map { Category(it, it) }
    override fun items(kind: String, category: String, page: Int) = slicePage(of(kind), category, page)
    override fun search(kind: String, q: String) = matching(of(kind), q)
    override fun episodes(seriesId: String): List<Item> = playlist.episodes[seriesId].orEmpty()
    override fun stream(id: String) =
        (playlist.items.find { it.id == id } ?: playlist.episodes.values.asSequence().flatten().find { it.id == id })
            ?.url?.takeIf { it.isNotEmpty() } ?: error("Questo elemento non è più presente nella playlist")
    override fun epg(item: Item) = if (item.tvg.isEmpty()) emptyList() else guide[item.tvg].orEmpty()
}
