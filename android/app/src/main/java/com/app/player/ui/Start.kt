package com.app.player.ui

import android.graphics.Bitmap
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.zxing.BarcodeFormat
import com.google.zxing.qrcode.QRCodeWriter

private val Yellow = Color(0xFFFFE066)
private val Red = Color(0xFFFF8A80)

@Composable
private fun Qr(text: String) {
    val image = remember(text) {
        val side = 480
        val matrix = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, side, side)
        val pixels = IntArray(side * side) { if (matrix.get(it % side, it / side)) android.graphics.Color.BLACK else android.graphics.Color.WHITE }
        Bitmap.createBitmap(pixels, side, side, Bitmap.Config.ARGB_8888).asImageBitmap()
    }
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Image(image, "QR code per aggiungere una playlist", Modifier.size(180.dp))
        Text("Inquadra il QR per aggiungere la playlist", color = Yellow, fontSize = 13.sp)
    }
}

/** Schermata iniziale: codice del dispositivo, scadenza, QR e pulsante Continua. */
@Composable
fun StartScreen(
    site: String, mac: String, key: String, expired: Boolean, days: Int?, error: String,
    canContinue: Boolean, onContinue: () -> Unit, onAdd: () -> Unit, onClose: () -> Unit,
    onRetry: () -> Unit, onNewCode: (() -> Unit)?,
) {
    val wide = LocalConfiguration.current.screenWidthDp >= 700
    val main = remember { FocusRequester() }
    LaunchedEffect(canContinue) { if (canContinue) runCatching { main.requestFocus() } }

    val info: @Composable () -> Unit = {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("SkyGlass TV", color = Color.White, fontSize = 26.sp, fontWeight = FontWeight.Bold)
            if (expired) Text("La licenza è scaduta", color = Red, fontSize = 18.sp)
            else if (days != null) Text("La prova scade tra $days ${if (days == 1) "giorno" else "giorni"}", color = Color.White, fontSize = 18.sp)
            Text("Aggiungi o gestisci le playlist dall'app o dal sito.", color = Color.LightGray, textAlign = TextAlign.Center)
            Text(site, color = Yellow, fontSize = 20.sp, textAlign = TextAlign.Center)
            Text("Indirizzo MAC", color = Color.White)
            Text(mac.ifEmpty { "…" }, color = Yellow, fontSize = 24.sp)
            Text("Chiave del dispositivo", color = Color.White)
            Text(key.ifEmpty { "…" }, color = Yellow, fontSize = 26.sp)
            if (error.isNotEmpty()) {
                Text(error, color = Red, textAlign = TextAlign.Center)
                Chip("Riprova") { onRetry() }
            }
            if (onNewCode != null) Chip("Genera un nuovo codice") { onNewCode() }
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                if (canContinue) Chip("Continua", selected = true, modifier = Modifier.focusRequester(main)) { onContinue() }
                if (canContinue && !expired) Chip("Aggiungi playlist") { onAdd() }
                Chip("Chiudi") { onClose() }
            }
        }
    }
    val qr: @Composable () -> Unit = { if (mac.isNotEmpty() && !expired) Qr("$site/manage#mac=$mac&key=$key") }

    Column(
        Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(24.dp),
        Arrangement.spacedBy(20.dp, Alignment.CenterVertically), Alignment.CenterHorizontally,
    ) {
        if (wide) Row(horizontalArrangement = Arrangement.spacedBy(48.dp), verticalAlignment = Alignment.CenterVertically) {
            info()
            qr()
        } else {
            info()
            qr()
        }
    }
}
