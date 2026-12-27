package com.app.player.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.app.player.MainActivity
import com.app.player.data.Api
import com.app.player.data.Category
import com.app.player.data.Item
import com.app.player.data.MAG_AGENT
import com.app.player.data.PLAYER_AGENT
import com.app.player.data.Source
import com.app.player.data.SyncRow
import com.app.player.data.provider
import com.app.player.player.PlayerScreen
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

data class Entry(val item: Item, val sourceId: String, val note: String = "")

private val TABS = listOf("live" to "Live TV", "vod" to "Film", "series" to "Serie TV", "favorite" to "Preferiti", "progress" to "Continua a guardare")

// I salvataggi devono finire anche se la schermata viene chiusa.
private val saver = CoroutineScope(SupervisorJob() + Dispatchers.IO)

@Composable
fun CatalogScreen(
    activity: MainActivity, api: Api, mac: String, sources: List<Source>, startTab: String, startSource: String, onSource: (String) -> Unit, onHome: () -> Unit,
    onRefresh: () -> Unit, onAddPlaylist: () -> Unit,
) {
    val providers = remember(sources) { sources.associate { it.id to provider(it, mac) } }
    var sourceId by remember { mutableStateOf(startSource) }
    var tab by remember { mutableStateOf(startTab) }
    var categories by remember { mutableStateOf(listOf<Category>()) }
    var category by remember { mutableStateOf("") }
    var page by remember { mutableIntStateOf(1) }
    var list by remember { mutableStateOf(listOf<Entry>()) }
    var more by remember { mutableStateOf(false) }
    var query by remember { mutableStateOf("") }
    var searchDialog by remember { mutableStateOf(false) }
    var series by remember { mutableStateOf<Entry?>(null) }
    var playing by remember { mutableStateOf<Entry?>(null) }
    var streamUrl by remember { mutableStateOf("") }
    var opening by remember { mutableStateOf<Entry?>(null) }
    var lastOpened by remember { mutableStateOf("") }
    var rows by remember { mutableStateOf(listOf<SyncRow>()) }
    var loading by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    val grid = rememberLazyGridState()
    val saved = tab == "favorite" || tab == "progress"

    fun find(type: String, e: Entry) = rows.find { it.type == type && it.sourceId == e.sourceId && it.itemId == e.item.id }

    fun sync(e: Entry, type: String, deleted: Boolean = false, progress: Int = 0, duration: Int = 0) {
        val row = SyncRow(e.sourceId, type, e.item.id, e.item.name, e.item.logo, e.item.kind, progress, duration)
        val rest = rows.filterNot { it.type == type && it.sourceId == e.sourceId && it.itemId == e.item.id }
        rows = if (deleted) rest else listOf(row) + rest
        saver.launch {
            runCatching { api.save(row, deleted) }.onFailure { message = "Sincronizzazione non riuscita: ${it.message}" }
        }
    }

    fun reset() {
        series = null
        query = ""
        category = ""
        page = 1
        list = emptyList()
        message = ""
    }

    LaunchedEffect(Unit) { io { api.syncRows() }.onSuccess { rows = it }.onFailure { message = it.message.orEmpty() } }

    LaunchedEffect(sourceId, tab, sources) {
        categories = emptyList()
        if (!saved) io { providers.getValue(sourceId).categories(tab) }.onSuccess { categories = it }
    }

    // Elenco: categoria, episodi di una serie, oppure ricerca su tutte le sorgenti.
    LaunchedEffect(sourceId, tab, category, page, query, series, sources) {
        val show = series
        if (saved && query.isEmpty() && show == null) return@LaunchedEffect
        loading = true
        message = ""
        if (page == 1) list = emptyList()
        if (query.isNotEmpty()) {
            val found = mutableListOf<Entry>()
            var failed = false
            for (s in sources) for (kind in listOf("live", "vod", "series")) {
                io { providers.getValue(s.id).search(kind, query) }
                    .onSuccess { r -> found += r.map { Entry(it, s.id, "${s.name} · ${TABS.first { t -> t.first == kind }.second}") } }
                    .onFailure { failed = true }
                list = found.toList()
            }
            more = false
            if (failed) message = "Alcune sorgenti non hanno risposto: risultati parziali."
        } else if (show != null) {
            io { providers.getValue(show.sourceId).episodes(show.item.id) }
                .onSuccess { eps -> list = eps.map { Entry(it.copy(name = "${show.item.name} – ${it.name}"), show.sourceId) }; more = false }
                .onFailure { message = it.message.orEmpty() }
        } else {
            io { providers.getValue(sourceId).items(tab, category, page) }
                .onSuccess { r ->
                    val entries = r.items.map { Entry(it, sourceId) }
                    list = if (page == 1) entries else list + entries
                    more = r.more
                }
                .onFailure { message = it.message.orEmpty() }
        }
        loading = false
    }

    // Recupera l'indirizzo del flusso (Stalker lo crea al momento).
    LaunchedEffect(opening) {
        val entry = opening ?: return@LaunchedEffect
        io { providers.getValue(entry.sourceId).stream(entry.item.id) }
            .onSuccess { streamUrl = it; playing = entry }
            .onFailure { message = it.message.orEmpty() }
        opening = null
    }

    val current = playing
    if (current != null) {
        PlayerScreen(
            activity, current, streamUrl,
            agent = if (sources.find { it.id == current.sourceId }?.type == "stalker") MAG_AGENT else PLAYER_AGENT,
            start = if (current.item.kind == "live") 0 else find("progress", current)?.progress ?: 0,
            epg = { providers.getValue(current.sourceId).epg(current.item) },
            onProgress = { at, duration ->
                if (current.item.kind != "live" && duration > 0 && at >= 10) {
                    if (at > duration * 0.95) {
                        if (find("progress", current) != null) sync(current, "progress", deleted = true)
                    } else sync(current, "progress", progress = at, duration = duration)
                }
            },
            onClose = { playing = null },
        )
        return
    }

    BackHandler(onBack = onHome)
    BackHandler(enabled = series != null || query.isNotEmpty()) { if (series != null) { series = null; list = emptyList() } else reset() }

    val shown = if (saved && query.isEmpty() && series == null) {
        rows.filter { it.type == tab && it.sourceId in providers }.map { r ->
            Entry(Item(r.itemId, r.kind, r.title, r.logo), r.sourceId, sources.first { it.id == r.sourceId }.name)
        }
    } else list
    val wide = activity.isTv || androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp >= 700
    val firstTab = remember { FocusRequester() }
    LaunchedEffect(Unit) { if (activity.isTv && lastOpened.isEmpty()) runCatching { firstTab.requestFocus() } }

    fun open(e: Entry) {
        lastOpened = e.item.id
        message = ""
        if (e.item.id.startsWith("series:")) {
            query = ""
            page = 1
            list = emptyList()
            series = e
        } else opening = e
    }

    val categoryChip: @Composable (Category) -> Unit = { c ->
        Chip(c.name, category == c.id) { category = c.id; page = 1; list = emptyList() }
    }
    val allCategories = if (categories.isEmpty()) emptyList() else listOf(Category("", "Tutte")) + categories
    val showCategories = !saved && query.isEmpty() && series == null && allCategories.isNotEmpty()

    // Sui televisori si lascia un margine: molti tagliano i bordi.
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().padding(if (activity.isTv) 32.dp else 8.dp),
        Arrangement.spacedBy(8.dp),
    ) {
        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            item { Chip("🏠 Home") { onHome() } }
            items(sources) { s -> Chip(s.name, s.id == sourceId) { sourceId = s.id; onSource(s.id); reset() } }
            item { Chip("🔍 Cerca", query.isNotEmpty()) { searchDialog = true } }
            item { Chip("+ Playlist") { onAddPlaylist() } }
            item { Chip("Aggiorna") { onRefresh() } }
            
        }
        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(TABS) { (id, label) ->
                Chip(label, tab == id && query.isEmpty(), if (id == startTab) Modifier.focusRequester(firstTab) else Modifier) { tab = id; reset() }
            }
        }
        series?.let { Chip("← ${it.item.name}") { series = null; list = emptyList() } }
        if (query.isNotEmpty()) Chip("✕ Ricerca: $query") { reset() }
        if (showCategories && !wide) LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) { items(allCategories) { categoryChip(it) } }
        if (message.isNotEmpty()) Text(message, color = Color(0xFFFF8A80))

        Row(Modifier.weight(1f), Arrangement.spacedBy(12.dp)) {
            if (showCategories && wide) LazyColumn(Modifier.width(200.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                items(allCategories) { categoryChip(it) }
            }
            LazyVerticalGrid(
                GridCells.Adaptive(280.dp), Modifier.weight(1f), grid,
                horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(shown, key = { "${it.sourceId}:${it.item.id}" }) { e ->
                    val requester = remember { FocusRequester() }
                    // Tornando dal player il telecomando riparte dall'elemento appena visto.
                    LaunchedEffect(Unit) { if (activity.isTv && e.item.id == lastOpened) runCatching { requester.requestFocus() } }
                    val favorite = find("favorite", e) != null
                    val done = find("progress", e)
                    Row(Modifier.fillMaxWidth().background(Panel), verticalAlignment = Alignment.CenterVertically) {
                        Row(
                            Modifier.weight(1f).focusRequester(requester).selectable { open(e) }.padding(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Box(Modifier.size(48.dp).background(Panel)) { AsyncImage(e.item.logo.ifEmpty { null }, null, Modifier.fillMaxSize()) }
                            Column(Modifier.padding(start = 10.dp)) {
                                Text(e.item.name, color = Color.White, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                if (e.note.isNotEmpty()) Text(e.note, color = Color.LightGray, fontSize = 12.sp, maxLines = 1)
                                if (done != null && done.duration > 0) LinearProgressIndicator(progress = { done.progress.toFloat() / done.duration })
                            }
                        }
                        if (!e.item.id.startsWith("ep:")) Chip(if (favorite) "★" else "☆", favorite) { sync(e, "favorite", deleted = favorite) }
                        if (tab == "progress" && query.isEmpty() && series == null) Chip("✕") { sync(e, "progress", deleted = true) }
                    }
                }
                item(span = { GridItemSpan(maxLineSpan) }) {
                    when {
                        loading || opening != null -> Text("Caricamento…", color = Color.LightGray)
                        more && series == null -> Chip("Mostra altri") { page++ }
                        shown.isEmpty() && message.isEmpty() -> Text("Niente da mostrare qui.", color = Color.LightGray)
                    }
                }
            }
        }
    }

    if (searchDialog) {
        var text by remember { mutableStateOf(query) }
        AlertDialog(
            onDismissRequest = { searchDialog = false },
            title = { Text("Cerca in tutte le sorgenti") },
            text = { OutlinedTextField(text, { text = it }, singleLine = true) },
            confirmButton = {
                TextButton({
                    searchDialog = false
                    if (text.trim().length >= 2) {
                        series = null
                        page = 1
                        query = text.trim()
                    }
                }) { Text("Cerca") }
            },
            dismissButton = { TextButton({ searchDialog = false }) { Text("Annulla") } },
        )
    }
}
