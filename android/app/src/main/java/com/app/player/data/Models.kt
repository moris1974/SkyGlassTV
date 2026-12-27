package com.app.player.data

import org.json.JSONArray
import org.json.JSONObject

data class Category(val id: String, val name: String)
/** `id` ha lo stesso formato del Web Player: preferiti e progressi si sincronizzano. kind: live, vod, series. */
data class Item(
    val id: String, val kind: String, val name: String, val logo: String = "", val category: String = "",
    val tvg: String = "", val url: String = "",
)
data class Programme(val start: Long, val end: Long, val title: String)
data class Page(val items: List<Item>, val more: Boolean)

interface Provider {
    fun categories(kind: String): List<Category>
    fun items(kind: String, category: String, page: Int): Page // category "" = tutte, page da 1
    fun search(kind: String, q: String): List<Item>
    fun episodes(seriesId: String): List<Item>
    fun stream(id: String): String
    fun epg(item: Item): List<Programme>
}

const val PAGE = 60
fun slicePage(all: List<Item>, category: String, page: Int): Page {
    val list = if (category.isEmpty()) all else all.filter { it.category == category }
    return Page(list.drop((page - 1) * PAGE).take(PAGE), list.size > page * PAGE)
}
fun matching(all: List<Item>, q: String) = all.filter { it.name.contains(q, ignoreCase = true) }.take(PAGE)

fun JSONObject.str(key: String) = if (isNull(key)) "" else opt(key).toString()
fun JSONArray?.objects(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }

/** Come JSON.stringify del web (org.json scrive "\/" e gli ID Stalker non coinciderebbero). */
fun jsString(s: String) = buildString {
    append('"')
    for (c in s) when (c) {
        '"' -> append("\\\"")
        '\\' -> append("\\\\")
        '\n' -> append("\\n")
        '\r' -> append("\\r")
        '\t' -> append("\\t")
        '\b' -> append("\\b")
        '\u000C' -> append("\\f")
        else -> if (c < ' ') append("\\u%04x".format(c.code)) else append(c)
    }
    append('"')
}
