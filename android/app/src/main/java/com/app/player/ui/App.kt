package com.app.player.ui

import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.app.player.BuildConfig
import com.app.player.MainActivity
import com.app.player.data.Api
import com.app.player.data.HttpError
import com.app.player.data.Status
import kotlinx.coroutines.delay

@Composable
fun App(activity: MainActivity) {
    MaterialTheme(colorScheme = darkColorScheme(primary = Blue)) {
        val prefs = remember { activity.getSharedPreferences("device", Context.MODE_PRIVATE) }
        var mac by remember { mutableStateOf(prefs.getString("mac", "")!!) }
        var key by remember { mutableStateOf(prefs.getString("key", "")!!) }
        var status by remember { mutableStateOf<Status?>(null) }
        var showCode by remember { mutableStateOf(true) }
        var error by remember { mutableStateOf("") }
        var rejected by remember { mutableStateOf(false) }
        var attempt by remember { mutableIntStateOf(0) }

        // Registra il dispositivo la prima volta, poi controlla finché non compaiono le sorgenti.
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
                    status = it
                    error = ""
                    if (it.sources.isNotEmpty()) showCode = false // appena arriva una playlist si apre il catalogo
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
            val current = status
            if (current != null && current.sources.isNotEmpty() && !showCode) {
                CatalogScreen(activity, Api(BuildConfig.API_URL, mac, key), mac, current.sources,
                    onShowCode = { showCode = true }, onRefresh = { status = null; attempt++ })
            } else {
                Column(
                    Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(32.dp),
                    Arrangement.spacedBy(14.dp, Alignment.CenterVertically), Alignment.CenterHorizontally,
                ) {
                    Text("SkyGlass TV", color = Color.White, fontSize = 28.sp, fontWeight = FontWeight.Bold)
                    Text("Mac Address", color = Color.LightGray)
                    Text(mac.ifEmpty { "…" }, color = Color.White, fontSize = 30.sp, fontFamily = FontFamily.Monospace)
                    Text("Device Key", color = Color.LightGray)
                    Text(key.ifEmpty { "…" }, color = Color.White, fontSize = 48.sp, fontFamily = FontFamily.Monospace)
                    Text(
                        "Aggiungi le playlist su ${BuildConfig.API_URL.trimEnd('/')}/manage\n" +
                            "Con lo stesso codice accedi anche al Web Player.",
                        color = Color.LightGray, textAlign = TextAlign.Center,
                    )
                    if (current?.status == "expired") Text("Licenza scaduta", color = Color(0xFFFF8A80))
                    if (error.isNotEmpty()) {
                        Text(error, color = Color(0xFFFF8A80), textAlign = TextAlign.Center)
                        Chip("Riprova") { attempt++ }
                    }
                    if (rejected) Chip("Genera un nuovo codice") {
                        prefs.edit().clear().apply()
                        status = null
                        key = ""
                        mac = ""
                    }
                    if (current != null && current.sources.isNotEmpty()) Chip("Vai al catalogo", selected = true) { showCode = false }
                }
            }
        }
    }
}
