package com.app.player.data

import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

// Fuori dai portali Stalker molti fornitori rifiutano chi si presenta come decoder MAG.
const val PLAYER_AGENT = "VLC/3.0.20 LibVLC/3.0.20"
const val MAG_AGENT = "Mozilla/5.0 (QtEmbedded; U; Linux; C) AppleWebKit/533.3 (KHTML, like Gecko) MAG200 stbapp ver: 2 rev: 250 Safari/533.3"

class HttpError(val status: Int, message: String) : IOException(message)

fun enc(v: String): String = URLEncoder.encode(v, "UTF-8").replace("+", "%20")

/** Richiesta con redirect seguiti a mano (anche da http a https). `headersFor` evita di passare segreti ad altri host. */
fun open(
    url: String, headersFor: (URL) -> Map<String, String> = { emptyMap() }, method: String = "GET", body: String? = null,
): InputStream {
    var target = URL(url)
    repeat(6) {
        val c = target.openConnection() as HttpURLConnection
        c.instanceFollowRedirects = false
        c.connectTimeout = 15_000
        c.readTimeout = 30_000
        c.requestMethod = method
        c.setRequestProperty("User-Agent", PLAYER_AGENT)
        headersFor(target).forEach { (k, v) -> c.setRequestProperty(k, v) }
        if (body != null) {
            c.doOutput = true
            c.setRequestProperty("Content-Type", "application/json")
            c.outputStream.use { it.write(body.toByteArray()) }
        }
        val code = c.responseCode
        if (code in 300..399) {
            target = URL(target, c.getHeaderField("Location") ?: throw HttpError(code, "Redirect senza destinazione"))
            return@repeat
        }
        if (code >= 400) {
            val error = c.errorStream?.use { it.readBytes().decodeToString() }.orEmpty()
            throw HttpError(code, Regex("\"error\":\"([^\"]*)\"").find(error)?.groupValues?.get(1) ?: "Il server ha rifiutato la richiesta (errore $code)")
        }
        return c.inputStream
    }
    throw IOException("Troppi redirect")
}

fun InputStream.text(): String = use { it.readBytes().decodeToString() }
