package online.krishansir.shared

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Light-mode brand tokens mirror src/index.css; dark roles are accessible adaptations. */
internal object KsolBrand {
    val purple = Color(0xFF4C117E)
    val orange = Color(0xFFC44708)
    val navy = Color(0xFF082D65)
    val blue = Color(0xFF12396F)
    val teal = Color(0xFF078A8D)
    val cyan = Color(0xFF22B8CF)
    val amber = Color(0xFFF5B82E)
    val surface = Color(0xFFF8F5FC)
    val headingSurface = Color(0xFFFAF7FF)
    val border = Color(0xFFDFD2EF)
    val text = Color(0xFF29233B)
}

internal object KsolSpace {
    val sm = 8.dp
    val md = 12.dp
    val lg = 16.dp
    val xl = 24.dp
    val touch = 48.dp
    val contentMax = 850.dp
}

private val light = lightColorScheme(
    primary = KsolBrand.purple, onPrimary = Color.White,
    primaryContainer = Color(0xFFEADCF9), onPrimaryContainer = Color(0xFF36075F),
    secondary = KsolBrand.orange, onSecondary = Color.White,
    secondaryContainer = Color(0xFFFFDCC8), onSecondaryContainer = Color(0xFF702800),
    tertiary = Color(0xFF00696B), onTertiary = Color.White,
    tertiaryContainer = Color(0xFFBCEFF0), onTertiaryContainer = Color(0xFF004F51),
    background = KsolBrand.surface, onBackground = KsolBrand.text,
    surface = Color.White, onSurface = KsolBrand.text,
    surfaceVariant = Color(0xFFEEE7F6), onSurfaceVariant = Color(0xFF514660),
    outline = Color(0xFF776786), outlineVariant = KsolBrand.border,
    error = Color(0xFFBA1A1A), onError = Color.White
)
private val dark = darkColorScheme(
    primary = Color(0xFFDAB8FF), onPrimary = Color(0xFF3A0965),
    primaryContainer = Color(0xFF572687), onPrimaryContainer = Color(0xFFF0DFFF),
    secondary = Color(0xFFFFB68C), onSecondary = Color(0xFF5B2100),
    secondaryContainer = Color(0xFF803300), onSecondaryContainer = Color(0xFFFFDCC8),
    tertiary = Color(0xFF80D7DA), onTertiary = Color(0xFF003738),
    tertiaryContainer = Color(0xFF005052), onTertiaryContainer = Color(0xFFBCEFF0),
    background = Color(0xFF191523), onBackground = Color(0xFFF0E7FA),
    surface = Color(0xFF241E31), onSurface = Color(0xFFF0E7FA),
    surfaceVariant = Color(0xFF342B43), onSurfaceVariant = Color(0xFFD4C8E3),
    outline = Color(0xFFA99AB9), outlineVariant = Color(0xFF52465F)
)

private val base = Typography()
private val type = base.copy(
    headlineMedium = base.headlineMedium.copy(fontSize = 26.sp, lineHeight = 34.sp, fontWeight = FontWeight.Bold),
    titleLarge = base.titleLarge.copy(fontSize = 20.sp, lineHeight = 28.sp, fontWeight = FontWeight.SemiBold),
    titleMedium = base.titleMedium.copy(fontWeight = FontWeight.SemiBold),
    bodyMedium = base.bodyMedium.copy(lineHeight = 22.sp),
    labelLarge = base.labelLarge.copy(fontWeight = FontWeight.SemiBold)
)
private val shapes = Shapes(
    extraSmall = RoundedCornerShape(6.dp),
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(14.dp),
    large = RoundedCornerShape(20.dp),
    extraLarge = RoundedCornerShape(28.dp)
)

@Composable
internal fun KsolTheme(darkMode: Boolean, content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = if (darkMode) dark else light, typography = type, shapes = shapes, content = content)
}
