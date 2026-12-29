package com.app.player.ui

import android.content.Context
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import com.app.player.BuildConfig
import com.app.player.MainActivity
import com.app.player.R
import com.app.player.data.Api
import com.app.player.data.HttpError
import com.app.player.data.Status
import com.app.player.data.daysLeft
import com.app.player.player.AutoUpdater
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun App(activity: MainActivity) {
    MaterialTheme(colorScheme = darkColorScheme(primary = Blue)) {
        val prefs = remember { activity.getSharedPreferences("device", Context.MODE_PRIVATE) }
        var mac by remember { mutableStateOf(prefs.getString("mac", "")!!) }
        var key by remember { mutableStateOf(prefs.getString("key", "")!!) }
        var status by remember { mutableStateOf<Status?>(null) }
        var started by remember { mutableStateOf(false) }
        var adding by remember { mutableStateOf(false) }
        var section by remember { mutableStateOf<String?>(null) }
        var chosen by remember { mutableStateOf("") }
        var error by remember { mutableStateOf("") }
        var rejected by remember { mutableStateOf(false) }
        var attempt by remember { mutableIntStateOf(0) }

        var splashDone by remember { mutableStateOf(false) }
        var updateAvailable by remember { mutableStateOf<AutoUpdater.UpdateInfo?>(null) }
        var downloadingUpdate by remember { mutableStateOf(false) }
        val scope = rememberCoroutineScope()

        LaunchedEffect(Unit) {
            delay(2000)
            splashDone = true
            updateAvailable = AutoUpdater.checkUpdate(BuildConfig.VERSION_NAME)
        }

        LaunchedEffect(mac, key, attempt) {
            error = ""
            rejected = false
            if (mac.isEmpty()) {
                io { Api(BuildConfig.API_URL).register(if (activity.isTv) "android_tv" else "android_mobile") }
                    .onSuccess { (m, k) ->
                        prefs.edit().putString("mac", m).putString("key", k).apply()
                        key = k
                        mac = m
                    }
                    .onFailure { error = it.message ?: "Registrazione non riuscita" }
                return@LaunchedEffect
            }
            while (true) {
                val result = io { Api(BuildConfig.API_URL, mac, key).status() }
                result.onSuccess {
                    if (status?.sources?.isEmpty() == true && it.sources.isNotEmpty() && !adding) started = true
                    status = it
                    error = ""
                }.onFailure { error = it.message ?: "Server non raggiungibile" }
                val failure = result.exceptionOrNull()
                if (failure is HttpError && failure.status == 401) {
                    rejected = true
                    break
                }
                if (status?.sources?.isNotEmpty() == true) break
                delay(5_000)
            }
        }

        Box(Modifier.fillMaxSize().background(Background)) {
            Image(
                painter = painterResource(R.drawable.bg_glass),
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize()
            )
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.Black.copy(alpha = 0.35f))
            )

            if (!splashDone) {
                Column(
                    modifier = Modifier.fillMaxSize(),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Image(
                        painter = painterResource(R.drawable.icona_disegno),
                        contentDescription = "Logo",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier.size(160.dp)
                    )
                    Spacer(Modifier.height(24.dp))
                    CircularProgressIndicator(
                        color = Color(0xFFFF6D00),
                        strokeWidth = 4.dp,
                        modifier = Modifier.size(36.dp)
                    )
                }
            } else {
                val current = status
                val api = Api(BuildConfig.API_URL, mac, key)
                val reload = { status = null; attempt++; Unit }
                when {
                    adding -> AddSourceScreen(api, mac, onDone = { adding = false; started = true; reload() }, onCancel = { adding = false })
                    started && current != null && current.sources.isNotEmpty() -> {
                        val sources = current.sources
                        val sourceId = (sources.find { it.id == chosen } ?: sources.find { it.isDefault } ?: sources.first()).id
                        val open = section
                        if (open == null) HomeScreen(
                            sources, sourceId,
                            expiry = when (current.status) {
                                "trial" -> "La prova scade: ${current.trialEndsAt.take(10)}"
                                "active" -> "Licenza attiva"
                                else -> "Licenza scaduta"
                            },
                            onOpen = { section = it }, onSource = { chosen = it }, onAccount = { started = false },
                            onAddPlaylist = { adding = true }, onReload = reload, onExit = { activity.finish() },
                        ) else CatalogScreen(
                            activity, api, mac, sources, startTab = open, startSource = sourceId,
                            onSource = { chosen = it }, onHome = { section = null },
                            onRefresh = reload, onAddPlaylist = { adding = true },
                        )
                    }
                    else -> StartScreen(
                        site = BuildConfig.API_URL.trimEnd('/'), mac = mac, key = key,
                        expired = current?.status == "expired",
                        days = if (current?.status == "trial") daysLeft(current.trialEndsAt) else null,
                        error = error,
                        canContinue = current != null && current.status != "expired",
                        onContinue = { if (current?.sources?.isNotEmpty() == true) started = true else adding = true },
                        onAdd = { adding = true },
                        onClose = { activity.finish() },
                        onRetry = { attempt++ },
                        onNewCode = if (!rejected) null else {
                            {
                                prefs.edit().clear().apply()
                                status = null
                                key = ""
                                mac = ""
                            }
                        },
                    )
                }
            }

            updateAvailable?.let { info ->
                AlertDialog(
                    onDismissRequest = { if (!downloadingUpdate) updateAvailable = null },
                    title = { Text("Aggiornamento disponibile (v${info.version})") },
                    text = {
                        Text(
                            if (downloadingUpdate) "Download in corso, attendi..."
                            else "È disponibile una nuova versione dell'app. Vuoi scaricarla e installarla ora?"
                        )
                    },
                    confirmButton = {
                        if (!downloadingUpdate) {
                            TextButton(onClick = {
                                downloadingUpdate = true
                                scope.launch {
                                    AutoUpdater.downloadAndInstall(activity, info.apkUrl)
                                    downloadingUpdate = false
                                    updateAvailable = null
                                }
                            }) {
                                Text("Aggiorna ora")
                            }
                        }
                    },
                    dismissButton = {
                        if (!downloadingUpdate) {
                            TextButton(onClick = { updateAvailable = null }) {
                                Text("Più tardi")
                            }
                        }
                    }
                )
            }
        }
    }
}
