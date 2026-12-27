package com.app.player.player

import android.view.ViewGroup.LayoutParams
import androidx.activity.compose.BackHandler
import androidx.annotation.OptIn
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.PlayerView
import com.app.player.MainActivity
import com.app.player.data.Programme
import com.app.player.data.USER_AGENT
import com.app.player.ui.Chip
import com.app.player.ui.Entry
import com.app.player.ui.io
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlinx.coroutines.delay

/** Media3 decodifica in hardware HLS, TS, MKV, 4K HDR; tracce audio e sottotitoli si scelgono dai controlli. */
@OptIn(UnstableApi::class)
@Composable
fun PlayerScreen(
    activity: MainActivity, entry: Entry, url: String, start: Int,
    epg: () -> List<Programme>, onProgress: (Int, Int) -> Unit, onClose: () -> Unit,
) {
    val live = entry.item.kind == "live"
    var error by remember { mutableStateOf("") }
    var programmes by remember { mutableStateOf(listOf<Programme>()) }
    var controls by remember { mutableStateOf(true) }
    val report by rememberUpdatedState(onProgress)

    val player = remember(url) {
        val http = DefaultHttpDataSource.Factory().setUserAgent(USER_AGENT).setAllowCrossProtocolRedirects(true)
        ExoPlayer.Builder(activity).setMediaSourceFactory(DefaultMediaSourceFactory(activity).setDataSourceFactory(http)).build()
    }

    fun save() {
        if (!live && player.duration > 0) report((player.currentPosition / 1000).toInt(), (player.duration / 1000).toInt())
    }

    DisposableEffect(player) {
        // Ripieghi: indirizzo così com'è, poi forzato come HLS, poi .ts per i pannelli Xtream senza HLS.
        val attempts = buildList {
            add(MediaItem.fromUri(url))
            add(MediaItem.Builder().setUri(url).setMimeType(MimeTypes.APPLICATION_M3U8).build())
            if (live && url.endsWith(".m3u8")) add(MediaItem.fromUri(url.removeSuffix(".m3u8") + ".ts"))
        }
        var index = 0
        fun play() {
            player.setMediaItem(attempts[index], if (start > 0) start * 1000L else androidx.media3.common.C.TIME_UNSET)
            player.prepare()
            player.playWhenReady = true
        }
        val listener = object : Player.Listener {
            override fun onPlayerError(e: PlaybackException) {
                if (++index < attempts.size) play() else error = "Impossibile riprodurre (${e.errorCodeName})"
            }
            override fun onIsPlayingChanged(isPlaying: Boolean) {
                activity.videoPlaying = isPlaying
                if (!isPlaying) save()
            }
        }
        player.addListener(listener)
        val observer = LifecycleEventObserver { _, event -> if (event == Lifecycle.Event.ON_STOP) player.pause() }
        activity.lifecycle.addObserver(observer)
        play()
        onDispose {
            activity.lifecycle.removeObserver(observer)
            player.removeListener(listener)
            activity.videoPlaying = false
            save()
            player.release()
        }
    }

    LaunchedEffect(player) {
        while (true) {
            delay(15_000)
            if (player.isPlaying) save()
        }
    }
    LaunchedEffect(entry) {
        if (live) io(epg).onSuccess { list -> programmes = list.filter { it.end > System.currentTimeMillis() }.take(2) }
    }

    BackHandler(onBack = onClose)

    Box(Modifier.fillMaxSize().background(Color.Black)) {
        AndroidView(
            factory = { context ->
                PlayerView(context).apply {
                    layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
                    this.player = player
                    keepScreenOn = true
                    setShowSubtitleButton(true)
                    setControllerVisibilityListener(PlayerView.ControllerVisibilityListener { controls = it == android.view.View.VISIBLE })
                    isFocusable = true
                    post { requestFocus() }
                }
            },
            update = { it.useController = !activity.inPip },
            modifier = Modifier.fillMaxSize(),
        )
        if (!activity.inPip && (controls || error.isNotEmpty())) {
            val time = SimpleDateFormat("HH:mm", Locale.ITALY)
            Column(Modifier.safeDrawingPadding().padding(16.dp), Arrangement.spacedBy(6.dp)) {
                Row(Modifier, Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                    // Col telecomando si esce con il tasto Indietro.
                    if (!activity.isTv) Chip("← Indietro") { onClose() }
                    if (activity.canPip) Chip("PiP") { activity.enterPip() }
                    Text(entry.item.name, color = Color.White)
                }
                programmes.forEach { Text("${time.format(Date(it.start))}–${time.format(Date(it.end))}  ${it.title}", color = Color.White) }
                if (error.isNotEmpty()) Text(error, color = Color(0xFFFF8A80))
            }
        }
    }
}
