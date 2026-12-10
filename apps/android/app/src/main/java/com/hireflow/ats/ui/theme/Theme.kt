package com.hireflow.ats.ui.theme

import android.provider.Settings
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp

private val HireFlowShapes = Shapes(
    extraSmall = RoundedCornerShape(4.dp),
    small = RoundedCornerShape(8.dp),
    medium = RoundedCornerShape(12.dp),
    large = RoundedCornerShape(20.dp),
    extraLarge = RoundedCornerShape(28.dp),
)

/**
 * Material 3 theme with the website's colours. The app has one theme, light, the same as the web app:
 * it does not follow the phone's dark mode or the wallpaper.
 */
@Composable
fun HireFlowTheme(content: @Composable () -> Unit) {
    val context = LocalContext.current
    // Respect the system "remove animations" setting: animator scale 0 means snap to end states.
    val reduceMotion = remember {
        runCatching { Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }.getOrDefault(false)
    }
    val scheme = BrandLight
    val colors = HfColors(
        paper = scheme.surface, paper2 = scheme.surfaceContainer, paper3 = scheme.surfaceContainerHighest, cotton = scheme.surfaceContainerLow,
        ink = scheme.onSurface, ink2 = scheme.onSurface, muted = scheme.onSurfaceVariant, rule = scheme.outlineVariant, error = scheme.error,
        success = Web.Success, successContainer = Web.Paper2, onSuccessContainer = Web.Success,
        paid = Web.Paid, chart = Web.Accent2, chipBorder = Web.Rule2,
    )
    CompositionLocalProvider(LocalHfTokens provides HfTokens(reduceMotion = reduceMotion), LocalHfColors provides colors) {
        MaterialTheme(colorScheme = scheme, typography = HireFlowTypography, shapes = HireFlowShapes, content = content)
    }
}

object Hf {
    val tokens: HfTokens @Composable get() = LocalHfTokens.current
    val colors: HfColors @Composable get() = LocalHfColors.current
}
