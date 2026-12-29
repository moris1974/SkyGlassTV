package com.app.player.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.app.player.BuildConfig
import com.app.player.R
import com.app.player.data.Source

private val TileColor = Color(0x889B1B30)
private val TileBorder = BorderStroke(1.dp, Color.White.copy(alpha = 0.25f))
private val TileShape = RoundedCornerShape(12.dp)

@Composable
private fun Tile(icon: String, label: String, modifier: Modifier, big: Boolean = false, onClick: () -> Unit) {
    Column(
        modifier
            .clip(TileShape)
            .border(TileBorder, TileShape)
            .selectable(onClick)
            .background(TileColor)
            .padding(8.dp),
        Arrangement.Center,
        Alignment.CenterHorizontally,
    ) {
        Text(icon, fontSize = if (big) 68.sp else 34.sp)
        Spacer(Modifier.height(if (big) 14.dp else 6.dp))
        Text(
            label,
            color = Color.White,
            fontSize = if (big) 20.sp else 14.sp,
            fontWeight = FontWeight.SemiBold
        )
    }
}

@Composable
private fun SideButton(icon: String, label: String, modifier: Modifier, onClick: () -> Unit) {
    Row(
        modifier
            .clip(TileShape)
            .border(TileBorder, TileShape)
            .selectable(onClick)
            .background(TileColor)
            .padding(horizontal = 18.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(icon, color = Color.White, fontSize = 22.sp)
        Text(
            label,
            Modifier.padding(start = 14.dp),
            color = Color.White,
            fontSize = 14.sp,
            fontWeight = FontWeight.Medium
        )
    }
}

@Composable
fun HomeScreen(
    sources: List<Source>, sourceId: String, expiry: String,
    onOpen: (String) -> Unit, onSource: (String) -> Unit, onAccount: () -> Unit,
    onAddPlaylist: () -> Unit, onReload: () -> Unit, onExit: () -> Unit,
) {
    var choosing by remember { mutableStateOf(false) }
    var settings by remember { mutableStateOf(false) }
    val live = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { live.requestFocus() } }
    val screen = LocalConfiguration.current
    val wide = screen.screenWidthDp >= 780
    val scale = minOf(screen.screenWidthDp / 800f, screen.screenHeightDp / 480f).coerceAtLeast(1f)
    val density = LocalDensity.current
    val gap = Arrangement.spacedBy(12.dp)

    CompositionLocalProvider(LocalDensity provides Density(density.density * scale, density.fontScale)) {
        Column(
            Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(16.dp),
            Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally,
        ) {
            Text(expiry, Modifier.fillMaxWidth(), color = Color.White, fontSize = 13.sp, textAlign = androidx.compose.ui.text.style.TextAlign.End)
            Image(
                painter = painterResource(R.drawable.icona_disegno),
                contentDescription = "Logo",
                contentScale = ContentScale.Fit,
                modifier = Modifier.size(110.dp)
            )
            Text(sources.find { it.id == sourceId }?.name.orEmpty(), color = Color.White, fontWeight = FontWeight.Bold)

            val liveTile: @Composable (Modifier) -> Unit = { Tile("📺", "TV dal vivo", it.focusRequester(live), big = true) { onOpen("live") } }
            val tiles: @Composable (Modifier) -> Unit = { size ->
                Column(verticalArrangement = gap) {
                    Row(horizontalArrangement = gap) {
                        Tile("🎬", "I film", size) { onOpen("vod") }
                        Tile("🍿", "Le serie", size) { onOpen("series") }
                    }
                    Row(horizontalArrangement = gap) {
                        Tile("👤", "Account", size) { onAccount() }
                        Tile("🔁", "Cambia Playlist", size) { choosing = true }
                    }
                }
            }
            val side: @Composable (Modifier) -> Unit = { size ->
                Column(verticalArrangement = gap) {
                    SideButton("⚙", "Impostazioni", size) { settings = true }
                    SideButton("↻", "Ricarica il portale", size) { onReload() }
                    SideButton("⏏", "Uscita", size) { onExit() }
                }
            }

            if (wide) Row(horizontalArrangement = gap) {
                liveTile(Modifier.width(240.dp).height(220.dp))
                tiles(Modifier.width(134.dp).height(104.dp))
                side(Modifier.width(220.dp).height(65.dp))
            } else {
                liveTile(Modifier.width(272.dp).height(150.dp))
                tiles(Modifier.width(130.dp).height(104.dp))
                side(Modifier.width(272.dp).height(56.dp))
            }
            Text("v${BuildConfig.VERSION_NAME}", Modifier.fillMaxWidth(), color = Color.LightGray, fontSize = 12.sp, textAlign = androidx.compose.ui.text.style.TextAlign.End)
        }
    }

    if (choosing) AlertDialog(
        onDismissRequest = { choosing = false },
        title = { Text("Cambia Playlist") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                sources.forEach { s -> Chip(s.name, s.id == sourceId, Modifier.fillMaxWidth()) { onSource(s.id); choosing = false } }
                Chip("+ Aggiungi playlist", modifier = Modifier.fillMaxWidth()) { choosing = false; onAddPlaylist() }
            }
        },
        confirmButton = { TextButton({ choosing = false }) { Text("Chiudi") } },
    )
    if (settings) AlertDialog(
        onDismissRequest = { settings = false },
        title = { Text("Impostazioni") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                Chip("★ Preferiti", modifier = Modifier.fillMaxWidth()) { settings = false; onOpen("favorite") }
                Chip("▶ Continua a guardare", modifier = Modifier.fillMaxWidth()) { settings = false; onOpen("progress") }
                Chip("+ Aggiungi playlist", modifier = Modifier.fillMaxWidth()) { settings = false; onAddPlaylist() }
                Text("Per eliminare una playlist usa ${BuildConfig.API_URL.trimEnd('/')}/manage")
            }
        },
        confirmButton = { TextButton({ settings = false }) { Text("Chiudi") } },
    )
}
