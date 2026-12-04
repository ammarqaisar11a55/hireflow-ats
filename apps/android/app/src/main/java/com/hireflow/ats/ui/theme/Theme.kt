package com.hireflow.ats.ui.theme

import android.os.Build
import android.provider.Settings
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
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
 * Material 3 theme. The HireFlow coral scheme by default; with [dynamic] on Android 12+, colours come
 * from the user's wallpaper (Material You), as in Google's own apps.
 */
@Composable
fun HireFlowTheme(dark: Boolean = isSystemInDarkTheme(), dynamic: Boolean = false, content: @Composable () -> Unit) {
    val context = LocalContext.current
    // Respect the system "remove animations" setting: animator scale 0 means snap to end states.
    val reduceMotion = remember {
        runCatching { Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }.getOrDefault(false)
    }
    val scheme = when {
        dynamic && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> if (dark) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        dark -> BrandDark
        else -> BrandLight
    }
    val colors = HfColors(
        paper = scheme.surface, paper2 = scheme.surfaceContainer, paper3 = scheme.surfaceContainerHighest, cotton = scheme.surfaceContainerLow,
        ink = scheme.onSurface, ink2 = scheme.onSurface, muted = scheme.onSurfaceVariant, rule = scheme.outlineVariant, error = scheme.error,
        success = if (dark) SuccessDark else SuccessLight,
        successContainer = if (dark) SuccessContainerDark else SuccessContainerLight,
        onSuccessContainer = if (dark) OnSuccessContainerDark else OnSuccessContainerLight,
    )
    CompositionLocalProvider(LocalHfTokens provides HfTokens(reduceMotion = reduceMotion), LocalHfColors provides colors) {
        MaterialTheme(colorScheme = scheme, typography = HireFlowTypography, shapes = HireFlowShapes, content = content)
    }
}

object Hf {
    val tokens: HfTokens @Composable get() = LocalHfTokens.current
    val colors: HfColors @Composable get() = LocalHfColors.current
}
