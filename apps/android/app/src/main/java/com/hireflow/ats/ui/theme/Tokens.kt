package com.hireflow.ats.ui.theme

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Non-colour tokens: spacing (4dp base), radius, sizes and motion, read through LocalHfTokens so no
 * screen hardcodes a value. Radii follow Material 3's shape scale.
 */
@Immutable
data class HfTokens(
    val space3xs: Dp = 2.dp, val space2xs: Dp = 4.dp, val spaceXs: Dp = 8.dp, val spaceSm: Dp = 12.dp,
    val spaceMd: Dp = 16.dp, val spaceLg: Dp = 24.dp, val spaceXl: Dp = 40.dp, val space2xl: Dp = 64.dp,
    val radiusXs: Dp = 4.dp, val radiusSm: Dp = 8.dp, val radiusInput: Dp = 12.dp, val radiusCard: Dp = 20.dp, val radiusSheet: Dp = 28.dp,
    val controlHeight: Dp = 52.dp, val controlHeightSm: Dp = 40.dp, val hitTarget: Dp = 48.dp,
    val iconSm: Dp = 18.dp, val icon: Dp = 24.dp, val iconLg: Dp = 28.dp,
    val avatar: Dp = 44.dp, val avatarLg: Dp = 72.dp,
    val hairline: Dp = 1.dp, val focusRing: Dp = 2.dp,
    val durMicro: Int = 120, val durShort: Int = 220, val durLong: Int = 420,
    val opacityDisabled: Float = 0.38f,
    val reduceMotion: Boolean = false,
)

/** Shorthand for scheme roles screens use often, plus success, which Material has no role for. */
@Immutable
data class HfColors(
    val paper: Color, val paper2: Color, val paper3: Color, val cotton: Color, val ink: Color, val ink2: Color,
    val muted: Color, val rule: Color, val error: Color, val success: Color, val successContainer: Color, val onSuccessContainer: Color,
    /** The pressed "Hired" stamp. */
    val paid: Color,
    /** Bars and lines in charts: the web's accent 2 in light mode. */
    val chart: Color,
    /** Default chip outline (the web's rule 2). */
    val chipBorder: Color,
)

val LocalHfTokens = staticCompositionLocalOf { HfTokens() }
val LocalHfColors = staticCompositionLocalOf<HfColors> { error("HireFlowTheme is not applied") }
