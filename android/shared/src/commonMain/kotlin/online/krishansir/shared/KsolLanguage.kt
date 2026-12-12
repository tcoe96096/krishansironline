package online.krishansir.shared

import androidx.compose.runtime.*

/** One language preference shared by the app shell and bilingual learning modules. */
internal val LocalKsolLanguage = compositionLocalOf<MutableState<String>> { mutableStateOf("en") }

@Composable
internal fun ksolText(en: String, hi: String): String = if(LocalKsolLanguage.current.value == "hi") hi else en
