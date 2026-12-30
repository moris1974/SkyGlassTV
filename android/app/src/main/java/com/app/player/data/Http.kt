package com.app.player.data

import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

const val PLAYER_AGENT = "IPTVSmartersPlayer"
const val BROWSER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
const val FFMPEG_AGENT = "Lavf/60.16.100"
const val MAG_AGENT = "Mozilla/5.0 (QtEmbedded; U; Linux; C) AppleWebKit/533.3 (KHTML, like Gecko) MAG200 stbapp ver: 2 rev: 250 Safari/533.3"

class HttpError(val status: Int, message: String) : IOException(message)

fun enc(v: String): String = URLEncoder.encode(v, "UTF-8").replace("+", "%20")

fun open(
    url: String, headersFor: (URL) -> Map<String, String> = { emptyMap() }, method: String = "GET", body: String? = null,
): InputStream {
    val agents = listOf(PLAYER_AGENT, BROWSER_AGENT, FFMPEG_AGENT)
    var lastError: HttpError? = null

    for (ua in agents) {
        try {
            return openWithAgent(url, ua, headersFor, method, body)
        } catch (e: HttpError) {
            lastError = e
            if (e.status != 403) throw e
        }
    }
    throw lastError ?: IOException("Richiesta fallita")
}

private fun openWithAgent(
    url: String,
    defaultAgent: String,
    headersFor: (URL) -> Map<String, String>,
    method: String,
    body: String?,
): InputStream {
    var target = URL(url)
    repeat(6) {
        val c = target.openConnection() as HttpURLConnection
        c.instanceFollowRedirects = false
        c.connectTimeout = 15_000
        c.readTimeout = 30_000
        c.requestMethod = method
        c.setRequestProperty("User-Agent", defaultAgent)
        c.setRequestProperty("Accept", "*/*")
        c.setRequestProperty("Connection", "keep-alive")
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
