package com.app.player.data

import java.io.BufferedInputStream
import java.io.InputStream
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.zip.GZIPInputStream

private val TIME = Regex("""^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?\s*([+-]\d{4})?""")

fun xmltvTime(v: String): Long {
    val g = TIME.find(v)?.groupValues ?: return -1
    val digits = g[1] + g[2] + g[3] + g[4] + g[5] + g[6].ifEmpty { "00" }
    val format = SimpleDateFormat("yyyyMMddHHmmss Z", Locale.US).apply { isLenient = false }
    return runCatching { format.parse("$digits ${g[7].ifEmpty { "+0000" }}")!!.time }.getOrDefault(-1)
}

private fun decode(s: String) = s.replace("<![CDATA[", "").replace("]]>", "")
    .replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'")
    .replace(Regex("&#(x?)([0-9a-fA-F]+);")) { String(Character.toChars(it.groupValues[2].toInt(if (it.groupValues[1] == "x") 16 else 10))) }
    .replace("&amp;", "&").trim()

/** Lettura a pezzi: le guide pesano decine di MB e una TV stick ha poca memoria. Tiene le prossime 24 ore. */
fun parseXmltv(input: InputStream, now: Long = System.currentTimeMillis()): Map<String, List<Programme>> {
    val buffered = BufferedInputStream(input)
    buffered.mark(2)
    val gzip = buffered.read() == 0x1f && buffered.read() == 0x8b
    buffered.reset()
    val reader = (if (gzip) GZIPInputStream(buffered) else buffered).reader()
    val guide = HashMap<String, MutableList<Programme>>()
    val pending = StringBuilder()
    val chunk = CharArray(64 * 1024)
    reader.use {
        while (true) {
            val n = it.read(chunk)
            if (n < 0) break
            pending.append(chunk, 0, n)
            var from = 0
            while (true) {
                val start = pending.indexOf("<programme ", from)
                if (start < 0) { from = maxOf(from, pending.length - 11); break }
                val end = pending.indexOf("</programme>", start)
                if (end < 0) { from = start; break }
                val block = pending.substring(start, end)
                from = end + 12
                val head = block.substringBefore('>')
                fun attr(name: String) = Regex("\\b$name=\"([^\"]*)\"").find(head)?.groupValues?.get(1).orEmpty()
                val begin = xmltvTime(attr("start"))
                val stop = xmltvTime(attr("stop"))
                if (stop <= now || begin >= now + 86_400_000) continue
                val title = block.substringAfter("<title", "").substringAfter('>', "").substringBefore("</title>")
                if (title.isNotEmpty()) guide.getOrPut(decode(attr("channel"))) { mutableListOf() }.add(Programme(begin, stop, decode(title)))
            }
            pending.delete(0, from.coerceAtLeast(0))
        }
    }
    guide.values.forEach { list -> list.sortBy { it.start } }
    return guide
}
