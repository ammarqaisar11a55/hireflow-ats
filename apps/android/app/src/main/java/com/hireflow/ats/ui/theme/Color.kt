package com.hireflow.ats.ui.theme

import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.ui.graphics.Color

/*
 * Dark: a Material 3 colour scheme generated from the HireFlow brand coral (#BB3D31, design.md accent 2) with
 * Google's material-color-utilities (SchemeContent, spec 2021), so every role (primary, containers,
 * surfaces) is a tone of the same family, the way native Android apps are themed. The brand coral
 * itself is the primary container. Regenerate rather than hand-edit.
 */
/*
 * Light: the website's Coral tokens exactly (apps/web/src/styles/tokens.css, design.md), mapped onto
 * Material roles the way the web uses them: board for primary buttons, cotton cards on paper, paper-3
 * for selected items, the coral accent for highlights and the deep coral for links. Pairs measured at
 * WCAG AA or better (ink on paper 16.3:1, board type on board 15.7:1, muted on cotton 6.6:1).
 */
object Web {
    val Paper = Color(0xFFF8F4F1); val Paper2 = Color(0xFFF1ECE8); val Paper3 = Color(0xFFE8E1DD); val Desk = Color(0xFFF0EBE7)
    val Cotton = Color(0xFFFDFBF8); val Ink = Color(0xFF1D1614); val Ink2 = Color(0xFF312926); val Muted = Color(0xFF615955)
    val Rule = Color(0xFFD9D3CF); val Rule2 = Color(0xFFC7BFBA); val Accent = Color(0xFFEF8B7B); val Accent2 = Color(0xFFBB3D31)
    val Board = Color(0xFF1F1917); val BoardType = Color(0xFFF6F3EF); val Error = Color(0xFFBE2323); val Success = Color(0xFF21763C)
}

internal val BrandLight = lightColorScheme(
    primary = Web.Board, onPrimary = Web.BoardType,
    primaryContainer = Web.Accent, onPrimaryContainer = Web.Ink,
    inversePrimary = Web.Accent,
    secondary = Web.Ink2, onSecondary = Web.Cotton,
    secondaryContainer = Web.Paper3, onSecondaryContainer = Web.Ink,
    tertiary = Web.Accent2, onTertiary = Web.Cotton,
    tertiaryContainer = Web.Paper2, onTertiaryContainer = Web.Accent2,
    background = Web.Paper, onBackground = Web.Ink,
    surface = Web.Paper, onSurface = Web.Ink,
    surfaceVariant = Web.Paper2, onSurfaceVariant = Web.Muted,
    surfaceTint = Web.Paper,
    inverseSurface = Web.Board, inverseOnSurface = Web.BoardType,
    error = Web.Error, onError = Web.Cotton,
    errorContainer = Web.Paper2, onErrorContainer = Web.Error,
    outline = Web.Muted, outlineVariant = Web.Rule,
    scrim = Color(0xFF000000),
    surfaceBright = Web.Cotton, surfaceDim = Web.Paper3,
    surfaceContainerLowest = Web.Cotton, surfaceContainerLow = Web.Cotton, surfaceContainer = Web.Paper2,
    surfaceContainerHigh = Web.Desk, surfaceContainerHighest = Web.Paper3,
)

internal val BrandDark = darkColorScheme(
    primary = Color(0xFFFFB4A9),
    onPrimary = Color(0xFF690002),
    primaryContainer = Color(0xFFBB3D31),
    onPrimaryContainer = Color(0xFFFFE4E0),
    inversePrimary = Color(0xFFAC3228),
    secondary = Color(0xFFFFB4A9),
    onSecondary = Color(0xFF551F19),
    secondaryContainer = Color(0xFF74372F),
    onSecondaryContainer = Color(0xFFF7A397),
    tertiary = Color(0xFFF8BC5D),
    onTertiary = Color(0xFF442B00),
    tertiaryContainer = Color(0xFF8F6000),
    onTertiaryContainer = Color(0xFFFFE7C8),
    background = Color(0xFF1C100F),
    onBackground = Color(0xFFF5DDDA),
    surface = Color(0xFF1C100F),
    onSurface = Color(0xFFF5DDDA),
    surfaceVariant = Color(0xFF58413E),
    onSurfaceVariant = Color(0xFFE0BFBA),
    surfaceTint = Color(0xFFFFB4A9),
    inverseSurface = Color(0xFFF5DDDA),
    inverseOnSurface = Color(0xFF3B2D2B),
    error = Color(0xFFFFB4AB),
    onError = Color(0xFF690005),
    errorContainer = Color(0xFF93000A),
    onErrorContainer = Color(0xFFFFDAD6),
    outline = Color(0xFFA78A86),
    outlineVariant = Color(0xFF58413E),
    scrim = Color(0xFF000000),
    surfaceBright = Color(0xFF453633),
    surfaceContainer = Color(0xFF291C1B),
    surfaceContainerHigh = Color(0xFF352725),
    surfaceContainerHighest = Color(0xFF40312F),
    surfaceContainerLow = Color(0xFF251817),
    surfaceContainerLowest = Color(0xFF160B0A),
    surfaceDim = Color(0xFF1C100F),
)

/** Success has no Material role; these are the design.md success greens, AA on the matching surfaces. */
internal val SuccessLight = Color(0xFF21763C)
internal val SuccessContainerLight = Web.Paper2
internal val OnSuccessContainerLight = Web.Success
internal val SuccessDark = Color(0xFF8BD89C)
internal val SuccessContainerDark = Color(0xFF0D5227)
internal val OnSuccessContainerDark = Color(0xFFC9EFD0)
