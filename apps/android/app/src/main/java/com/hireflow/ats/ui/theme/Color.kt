package com.hireflow.ats.ui.theme

import androidx.compose.material3.lightColorScheme
import androidx.compose.ui.graphics.Color

/*
 * The website's Coral tokens exactly (apps/web/src/styles/tokens.css, design.md), mapped onto
 * Material roles the way the web uses them: board for primary buttons, cotton cards on paper, paper-3
 * for selected items, the coral accent for highlights and the deep coral for links. Pairs measured at
 * WCAG AA or better (ink on paper 16.3:1, board type on board 15.7:1, muted on cotton 6.6:1).
 */
object Web {
    val Paper = Color(0xFFF8F4F1); val Paper2 = Color(0xFFF1ECE8); val Paper3 = Color(0xFFE8E1DD); val Desk = Color(0xFFF0EBE7)
    val Cotton = Color(0xFFFDFBF8); val Ink = Color(0xFF1D1614); val Ink2 = Color(0xFF312926); val Muted = Color(0xFF615955)
    val Rule = Color(0xFFD9D3CF); val Rule2 = Color(0xFFC7BFBA); val Accent = Color(0xFFEF8B7B); val Accent2 = Color(0xFFBB3D31)
    val Board = Color(0xFF1F1917); val BoardType = Color(0xFFF6F3EF); val Error = Color(0xFFBE2323); val Success = Color(0xFF21763C)
    val Paid = Color(0xFFBA4A34)
}

internal val BrandLight = lightColorScheme(
    primary = Web.Board, onPrimary = Web.BoardType,
    // Coral is never a fill behind text on the web (design.md): containers are paper tones.
    primaryContainer = Web.Paper3, onPrimaryContainer = Web.Ink,
    inversePrimary = Web.Accent,
    secondary = Web.Ink2, onSecondary = Web.Cotton,
    secondaryContainer = Web.Paper3, onSecondaryContainer = Web.Ink,
    tertiary = Web.Accent2, onTertiary = Web.Cotton,
    tertiaryContainer = Web.Paper2, onTertiaryContainer = Web.Ink,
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
