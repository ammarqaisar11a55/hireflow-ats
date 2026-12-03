package com.hireflow.ats.ui.theme

import android.provider.Settings
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext

private val LightScheme = lightColorScheme(
    primary = Coral.Board, onPrimary = Coral.BoardType,
    primaryContainer = Coral.Paper3, onPrimaryContainer = Coral.Ink,
    secondary = Coral.Ink2, onSecondary = Coral.Cotton,
    secondaryContainer = Coral.Paper2, onSecondaryContainer = Coral.Ink,
    tertiary = Coral.Accent2, onTertiary = Coral.Cotton,
    background = Coral.Paper, onBackground = Coral.Ink,
    surface = Coral.Paper, onSurface = Coral.Ink,
    surfaceVariant = Coral.Paper2, onSurfaceVariant = Coral.Muted,
    surfaceContainerLowest = Coral.Cotton, surfaceContainerLow = Coral.Cotton, surfaceContainer = Coral.Paper2,
    surfaceContainerHigh = Coral.Paper2, surfaceContainerHighest = Coral.Paper3,
    outline = Coral.Muted, outlineVariant = Coral.Rule,
    error = Coral.Error, onError = Coral.Cotton,
)

private val DarkScheme = darkColorScheme(
    primary = CoralDark.Ink, onPrimary = CoralDark.Paper,
    primaryContainer = CoralDark.Paper3, onPrimaryContainer = CoralDark.Ink,
    secondary = CoralDark.Ink2, onSecondary = CoralDark.Paper,
    secondaryContainer = CoralDark.Paper2, onSecondaryContainer = CoralDark.Ink,
    tertiary = CoralDark.Accent, onTertiary = CoralDark.Paper,
    background = CoralDark.Paper, onBackground = CoralDark.Ink,
    surface = CoralDark.Paper, onSurface = CoralDark.Ink,
    surfaceVariant = CoralDark.Paper2, onSurfaceVariant = CoralDark.Muted,
    surfaceContainerLowest = CoralDark.Cotton, surfaceContainerLow = CoralDark.Cotton, surfaceContainer = CoralDark.Paper2,
    surfaceContainerHigh = CoralDark.Paper2, surfaceContainerHighest = CoralDark.Paper3,
    outline = CoralDark.Muted, outlineVariant = CoralDark.Rule,
    error = CoralDark.Error, onError = CoralDark.Paper,
)

@Composable
fun HireFlowTheme(dark: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    val context = LocalContext.current
    // Respect the system "remove animations" setting: animator scale 0 means snap to end states.
    val reduceMotion = remember {
        runCatching { Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }.getOrDefault(false)
    }
    val colors = if (dark) {
        HfColors(CoralDark.Paper, CoralDark.Paper2, CoralDark.Paper3, CoralDark.Cotton, CoralDark.Ink, CoralDark.Ink2, CoralDark.Muted, CoralDark.Rule, CoralDark.Accent, CoralDark.Accent, CoralDark.Paid, CoralDark.Error, CoralDark.Success, CoralDark.Ink, CoralDark.Paper)
    } else {
        HfColors(Coral.Paper, Coral.Paper2, Coral.Paper3, Coral.Cotton, Coral.Ink, Coral.Ink2, Coral.Muted, Coral.Rule, Coral.Accent2, Coral.Focus, Coral.Paid, Coral.Error, Coral.Success, Coral.Board, Coral.BoardType)
    }
    CompositionLocalProvider(
        LocalHfTokens provides HfTokens(reduceMotion = reduceMotion),
        LocalHfColors provides colors,
    ) {
        MaterialTheme(colorScheme = if (dark) DarkScheme else LightScheme, typography = HireFlowTypography, content = content)
    }
}

object Hf {
    val tokens: HfTokens @Composable get() = LocalHfTokens.current
    val colors: HfColors @Composable get() = LocalHfColors.current
}
