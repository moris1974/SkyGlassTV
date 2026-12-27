package com.app.player.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

val Blue = Color(0xFF2538F5)
val Panel = Color(0x22FFFFFF)
val Background = Brush.linearGradient(listOf(Color(0xFF5C0A1E), Color(0xFF47104A), Color(0xFF171650), Color(0xFF070B26)))

/** Cliccabile con il dito o col telecomando: il bordo mostra dove si trova il focus del D-pad. */
@Composable
fun Modifier.selectable(onClick: () -> Unit): Modifier {
    var focused by remember { mutableStateOf(false) }
    val shape = RoundedCornerShape(10.dp)
    return onFocusChanged { focused = it.isFocused }
        .clip(shape)
        .border(3.dp, if (focused) Color.White else Color.Transparent, shape)
        .clickable(onClick = onClick)
}

@Composable
fun Chip(label: String, selected: Boolean = false, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Box(modifier.selectable(onClick).background(if (selected) Blue else Panel).padding(horizontal = 16.dp, vertical = 10.dp)) {
        Text(label, color = Color.White, fontWeight = FontWeight.SemiBold, maxLines = 1)
    }
}

/** Lavoro di rete fuori dal thread grafico, senza inghiottire l'annullamento. */
suspend fun <T> io(block: () -> T): Result<T> =
    runCatching { withContext(Dispatchers.IO) { block() } }.onFailure { if (it is CancellationException) throw it }
