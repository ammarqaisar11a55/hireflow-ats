package com.hireflow.ats.ui.theme

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Non-colour tokens, per the ux-ui-agent-skills Compose adapter: spacing (4dp base), radius,
 * sizes and motion, read through LocalHfTokens so no screen hardcodes a value.
 */
@Immutable
data class HfTokens(
    val space3xs: Dp = 2.dp, val space2xs: Dp = 4.dp, val spaceXs: Dp = 8.dp, val spaceSm: Dp = 12.dp,
    val spaceMd: Dp = 16.dp, val spaceLg: Dp = 24.dp, val spaceXl: Dp = 40.dp, val space2xl: Dp = 64.dp,
    val radiusXs: Dp = 2.dp, val radiusSm: Dp = 4.dp, val radiusInput: Dp = 6.dp, val radiusCard: Dp = 8.dp, val radiusSheet: Dp = 16.dp,
    val controlHeight: Dp = 48.dp, val controlHeightSm: Dp = 40.dp, val hitTarget: Dp = 48.dp,
    val iconSm: Dp = 16.dp, val icon: Dp = 20.dp, val iconLg: Dp = 24.dp,
    val hairline: Dp = 1.dp, val focusRing: Dp = 2.dp, val stampBorder: Dp = 2.dp,
    val durMicro: Int = 120, val durShort: Int = 220, val durLong: Int = 420,
    val opacityDisabled: Float = 0.55f,
    val reduceMotion: Boolean = false,
)

/** Colours that Material's ColorScheme has no role for. */
@Immutable
data class HfColors(
    val paper: Color, val paper2: Color, val paper3: Color, val cotton: Color, val ink: Color, val ink2: Color,
    val muted: Color, val rule: Color, val accent: Color, val focus: Color, val paid: Color, val error: Color, val success: Color,
    val board: Color, val boardType: Color,
)

val LocalHfTokens = staticCompositionLocalOf { HfTokens() }
val LocalHfColors = staticCompositionLocalOf {
    HfColors(Coral.Paper, Coral.Paper2, Coral.Paper3, Coral.Cotton, Coral.Ink, Coral.Ink2, Coral.Muted, Coral.Rule, Coral.Accent2, Coral.Focus, Coral.Paid, Coral.Error, Coral.Success, Coral.Board, Coral.BoardType)
}
