package online.krishansir.shared

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Light-mode brand tokens mirror src/index.css; dark roles are accessible adaptations. */
internal object KsolBrand {
    val purple = Color(0xFF4C117E)
    val purpleDarkChrome = Color(0xFF2E124A)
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
    val navUnselected = Color(0xFFE5D3F4)
    val navIndicator = Color(0xFFFFDCC8)
    val navSelectedIconLight = purple
    val navSelectedIconDark = Color(0xFF3A0965)
    val dotActive = Color(0xFFFFB574)
    val dotInactive = Color(0xFFD8CDE4)
    val accentPeach = Color(0xFFFFDCC8)
    val scrimMid = Color(0xC91A1227)
    val scrimEnd = Color(0xED1A1227)
    val scrimBrandMid = Color(0xE64C117E)
    val scrimBrandEnd = Color(0xFF35104F)

    fun chromeContainer(darkMode: Boolean): Color = if (darkMode) purpleDarkChrome else purple
    fun navSelectedIcon(darkMode: Boolean): Color = if (darkMode) navSelectedIconDark else navSelectedIconLight
}

internal val LocalKsolDarkMode = compositionLocalOf { false }

internal object KsolSpace {
    val xs = 4.dp
    val sm = 8.dp
    val pageY = 10.dp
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
    error = Color(0xFFBA1A1A), onError = Color.White,
    errorContainer = Color(0xFFFFDAD6), onErrorContainer = Color(0xFF410002)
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
    outline = Color(0xFFA99AB9), outlineVariant = Color(0xFF52465F),
    error = Color(0xFFFFB4AB), onError = Color(0xFF690005),
    errorContainer = Color(0xFF93000A), onErrorContainer = Color(0xFFFFDAD6)
)

private val base = Typography()
// Generous line heights keep Devanagari (Hindi) matras clearly legible on Android and iOS.
private val type = base.copy(
    headlineMedium = base.headlineMedium.copy(fontSize = 24.sp, lineHeight = 32.sp, fontWeight = FontWeight.Bold),
    headlineSmall = base.headlineSmall.copy(fontSize = 20.sp, lineHeight = 28.sp, fontWeight = FontWeight.Bold),
    titleLarge = base.titleLarge.copy(fontSize = 19.sp, lineHeight = 27.sp, fontWeight = FontWeight.SemiBold),
    titleMedium = base.titleMedium.copy(fontSize = 16.sp, lineHeight = 24.sp, fontWeight = FontWeight.SemiBold),
    titleSmall = base.titleSmall.copy(fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold),
    bodyLarge = base.bodyLarge.copy(lineHeight = 24.sp),
    bodyMedium = base.bodyMedium.copy(lineHeight = 22.sp),
    bodySmall = base.bodySmall.copy(lineHeight = 18.sp),
    labelLarge = base.labelLarge.copy(fontWeight = FontWeight.SemiBold, lineHeight = 20.sp),
    labelMedium = base.labelMedium.copy(lineHeight = 17.sp),
    labelSmall = base.labelSmall.copy(lineHeight = 15.sp)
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
    CompositionLocalProvider(LocalKsolDarkMode provides darkMode) {
        MaterialTheme(colorScheme = if (darkMode) dark else light, typography = type, shapes = shapes, content = content)
    }
}

/** Compact section header shared across Home, Student Dashboard, News, and Video modules. */
@Composable
internal fun KsolSectionHeader(
    title: String,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)
    ) {
        Text(
            text = title,
            style = MaterialTheme.typography.titleLarge,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f).semantics { heading() }
        )
        trailing?.invoke()
        if (actionLabel != null && onAction != null) {
            TextButton(onClick = onAction, modifier = Modifier.heightIn(min = KsolSpace.touch)) {
                Text(actionLabel, style = MaterialTheme.typography.labelLarge)
            }
        }
    }
}

/** Inline status/disclosure banner for offline, stale, or recoverable error states. */
@Composable
internal fun KsolStatusBanner(
    message: String,
    isError: Boolean = false,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null
) {
    val scheme = MaterialTheme.colorScheme
    val container = if (isError) scheme.errorContainer else scheme.surfaceVariant
    val content = if (isError) scheme.onErrorContainer else scheme.onSurfaceVariant
    Surface(
        color = container,
        contentColor = content,
        shape = MaterialTheme.shapes.small,
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(horizontal = KsolSpace.md, vertical = KsolSpace.sm),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)
        ) {
            Text(message, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
            if (actionLabel != null && onAction != null) {
                TextButton(onClick = onAction) {
                    Text(actionLabel, color = content, style = MaterialTheme.typography.labelLarge)
                }
            }
        }
    }
}

/** Subtle static placeholder surface (respects reduced-motion; no infinite shimmer). */
@Composable
internal fun KsolPlaceholderBlock(modifier: Modifier = Modifier) {
    Box(modifier.background(MaterialTheme.colorScheme.surfaceVariant))
}

/** Compact vector-free magnifying glass icon rendered identically on Android and iOS. */
@Composable
internal fun KsolSearchIcon(color: Color = LocalContentColor.current, size: Dp = 20.dp) {
    Canvas(Modifier.size(size)) {
        val stroke = 1.9.dp.toPx()
        val radius = this.size.minDimension * 0.3f
        val center = Offset(this.size.width * 0.42f, this.size.height * 0.42f)
        drawCircle(color = color, radius = radius, center = center, style = Stroke(stroke))
        drawLine(
            color = color,
            start = Offset(center.x + radius * 0.72f, center.y + radius * 0.72f),
            end = Offset(this.size.width * 0.86f, this.size.height * 0.86f),
            strokeWidth = stroke
        )
    }
}

/** Crisp circular play badge overlaid on video thumbnails and previews. */
@Composable
internal fun KsolPlayBadge(modifier: Modifier = Modifier, size: Dp = 44.dp, contentDescription: String? = null) {
    val semanticsModifier = if (contentDescription != null) {
        modifier.semantics { this.contentDescription = contentDescription }
    } else modifier
    Box(
        modifier = semanticsModifier.size(size).clip(CircleShape).background(Color(0xD91A1227)),
        contentAlignment = Alignment.Center
    ) {
        Canvas(Modifier.size(size * 0.42f)) {
            val path = Path().apply {
                moveTo(this@Canvas.size.width * 0.22f, this@Canvas.size.height * 0.1f)
                lineTo(this@Canvas.size.width * 0.9f, this@Canvas.size.height * 0.5f)
                lineTo(this@Canvas.size.width * 0.22f, this@Canvas.size.height * 0.9f)
                close()
            }
            drawPath(path, color = Color.White)
        }
    }
}

/** Shared compact search input with drawn icon, keyboard Search action, and bilingual Clear button. */
@Composable
internal fun KsolSearchField(
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
    modifier: Modifier = Modifier,
    onSearch: (() -> Unit)? = null
) {
    val focus = LocalFocusManager.current
    val clearLabel = ksolText("Clear", "हटाएँ")
    OutlinedTextField(
        value = value,
        onValueChange = { onValueChange(it.take(150)) },
        modifier = modifier.fillMaxWidth(),
        singleLine = true,
        label = { Text(placeholder, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        leadingIcon = { KsolSearchIcon(color = MaterialTheme.colorScheme.onSurfaceVariant, size = 19.dp) },
        trailingIcon = {
            if (value.isNotEmpty()) {
                TextButton(
                    onClick = { onValueChange("") },
                    modifier = Modifier.semantics { contentDescription = clearLabel }
                ) {
                    Text(clearLabel, style = MaterialTheme.typography.labelMedium)
                }
            }
        },
        shape = MaterialTheme.shapes.medium,
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        keyboardActions = KeyboardActions(onSearch = {
            focus.clearFocus()
            onSearch?.invoke()
        })
    )
}

/** Compact empty-state card with optional direct action. */
@Composable
internal fun KsolEmptyState(
    title: String,
    message: String? = null,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null
) {
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier.padding(KsolSpace.lg),
            verticalArrangement = Arrangement.spacedBy(KsolSpace.sm)
        ) {
            Text(title, style = MaterialTheme.typography.titleSmall)
            if (!message.isNullOrBlank()) {
                Text(message, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (actionLabel != null && onAction != null) {
                OutlinedButton(onClick = onAction) { Text(actionLabel) }
            }
        }
    }
}

