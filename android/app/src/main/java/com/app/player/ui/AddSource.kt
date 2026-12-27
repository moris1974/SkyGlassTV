package com.app.player.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.app.player.data.Api
import kotlinx.coroutines.launch

private val TYPES = listOf("m3u" to "Playlist M3U", "xtream" to "Xtream Codes", "stalker" to "Stalker / MAC")

@Composable
fun AddSourceScreen(api: Api, mac: String, onDone: () -> Unit, onCancel: () -> Unit) {
    var type by remember { mutableStateOf("m3u") }
    val values = remember { mutableStateMapOf<String, String>() }
    var error by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    BackHandler(onBack = onCancel)

    val fields = listOf("name" to "Nome") + when (type) {
        "m3u" -> listOf("m3u_url" to "URL playlist M3U", "epg_url" to "URL guida TV (facoltativo)")
        "xtream" -> listOf("server_url" to "Server URL", "username" to "Username", "password" to "Password")
        else -> listOf("server_url" to "URL del portale")
    }

    Column(
        Modifier.fillMaxSize().safeDrawingPadding().imePadding().verticalScroll(rememberScrollState()).padding(24.dp),
        Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally,
    ) {
        Text("Aggiungi playlist", color = Color.White, fontSize = 24.sp, fontWeight = FontWeight.Bold)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            TYPES.forEach { (id, label) -> Chip(label, type == id) { type = id; error = "" } }
        }
        fields.forEach { (id, label) ->
            OutlinedTextField(
                value = values[id].orEmpty(),
                onValueChange = { values[id] = it },
                label = { Text(label) },
                singleLine = true,
                keyboardOptions = KeyboardOptions(
                    keyboardType = if (id.endsWith("url")) KeyboardType.Uri else if (id == "password") KeyboardType.Password else KeyboardType.Text,
                    autoCorrectEnabled = false,
                ),
                visualTransformation = if (id == "password") PasswordVisualTransformation() else VisualTransformation.None,
                modifier = Modifier.widthIn(max = 520.dp).fillMaxWidth(),
            )
        }
        if (type == "stalker") Text("Comunica al fornitore questo MAC: $mac", color = Color.LightGray)
        if (error.isNotEmpty()) Text(error, color = Color(0xFFFF8A80))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Chip(if (busy) "Salvataggio…" else "Salva", selected = true) {
                if (!busy) {
                    busy = true
                    error = ""
                    // solo i campi del tipo scelto
                    val body = fields.associate { (id, _) -> id to values[id].orEmpty().trim() } + ("source_type" to type)
                    scope.launch {
                        io { api.addSource(body) }.onSuccess { onDone() }.onFailure { error = it.message ?: "Salvataggio non riuscito" }
                        busy = false
                    }
                }
            }
            Chip("Annulla") { onCancel() }
        }
    }
}
