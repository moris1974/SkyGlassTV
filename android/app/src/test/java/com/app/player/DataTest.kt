package com.app.player

import com.app.player.data.daysLeft
import com.app.player.data.endpoints
import com.app.player.data.hash
import com.app.player.data.jsString
import com.app.player.data.parseM3u
import com.app.player.data.parseXmltv
import org.junit.Assert.assertEquals
import org.junit.Test

class DataTest {
    @Test fun idUgualiAlWeb() {
        assertEquals("12pke16dez3qs", hash("http://h/live/ü/1.ts")) // valore calcolato dal parser web
        assertEquals("\"ffmpeg http://x/\\\"a\\\"\"", jsString("ffmpeg http://x/\"a\""))
    }

    @Test fun playlist() {
        val p = parseM3u(
            """#EXTM3U url-tvg="http://g/epg.xml"
#EXTINF:-1 tvg-id="r1" group-title="Info, IT",Canale, Uno
http://h/u/p/1.ts
#EXTINF:-1 group-title="S",Show S01E01
http://h/series/u/p/3.mp4
#EXTINF:-1 group-title="S",Show S01E02
http://h/series/u/p/4.mp4""".lineSequence(),
        )
        assertEquals("http://g/epg.xml", p.epgUrl)
        assertEquals(listOf("Canale, Uno", "Show"), p.items.map { it.name })
        assertEquals(2, p.episodes.getValue(p.items[1].id).size)
    }

    @Test fun guidaAPezzi() {
        val one = """<programme start="20261226210000 +0100" stop="20261226220000 +0100" channel="r1"><title>Tg &amp; Meteo</title></programme>"""
        val now = 1798315200000L // 2026-12-26T20:00:00Z
        val xml = "<tv>" + " ".repeat(65_500) + one + "</tv>" // il programma sta a cavallo di due blocchi di lettura
        val p = parseXmltv(xml.byteInputStream(), now).getValue("r1").single()
        assertEquals("Tg & Meteo", p.title)
        assertEquals(now, p.start)
    }

    @Test fun giorniDiProva() {
        val now = 1798315200000L // 2026-12-26T20:00:00Z
        assertEquals(1, daysLeft("2026-12-27T10:00:00.123456+00:00", now))
        assertEquals(7, daysLeft("2027-01-02T20:00:00+00:00", now))
        assertEquals(0, daysLeft("2026-12-01T00:00:00+00:00", now))
        assertEquals(null, daysLeft("", now))
    }

    @Test fun portaleStalker() =
        assertEquals("http://h/stalker_portal/server/load.php", endpoints("http://h/stalker_portal/c/").first())
}
