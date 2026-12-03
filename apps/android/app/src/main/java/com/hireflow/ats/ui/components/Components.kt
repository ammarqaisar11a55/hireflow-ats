package com.hireflow.ats.ui.components

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.outlined.CloudOff
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.hireflow.ats.domain.Pipeline
import com.hireflow.ats.ui.theme.FigureStyle
import com.hireflow.ats.ui.theme.Hf

enum class ButtonKind { Primary, Secondary, Quiet, Danger }

/**
 * Letterpress button (Coral): ink-filled primary, cotton secondary. States: default, pressed
 * (sinks 2%), focused (Compose focus ring via indication), disabled (dimmed), loading (spinner,
 * label kept for screen readers), and Danger for destructive actions in every place they appear.
 */
@Composable
fun HfButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    kind: ButtonKind = ButtonKind.Primary,
    enabled: Boolean = true,
    loading: Boolean = false,
    small: Boolean = false,
) {
    val t = Hf.tokens
    val c = Hf.colors
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val (bg, fg, border) = when (kind) {
        ButtonKind.Primary -> Triple(c.board, c.boardType, null)
        ButtonKind.Secondary -> Triple(c.cotton, c.ink, BorderStroke(t.hairline, c.rule))
        ButtonKind.Quiet -> Triple(Color.Transparent, c.ink, null)
        ButtonKind.Danger -> Triple(c.cotton, c.error, BorderStroke(t.hairline, c.error.copy(alpha = 0.5f)))
    }
    Surface(
        onClick = { if (!loading) onClick() },
        enabled = enabled && !loading,
        shape = RoundedCornerShape(t.radiusCard),
        color = bg,
        contentColor = fg,
        border = border,
        shadowElevation = if (kind == ButtonKind.Primary || kind == ButtonKind.Secondary) 1.dp else 0.dp,
        interactionSource = interaction,
        modifier = modifier
            .heightIn(min = if (small) t.controlHeightSm else t.controlHeight)
            .scale(if (pressed && !t.reduceMotion) 0.98f else 1f)
            .alpha(if (enabled) 1f else t.opacityDisabled)
            .semantics {
                role = Role.Button
                if (loading) stateDescription = "Working"
            },
    ) {
        Row(
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.padding(horizontal = if (small) t.spaceSm else t.spaceLg, vertical = t.spaceXs),
        ) {
            if (loading) {
                CircularProgressIndicator(strokeWidth = t.focusRing, color = fg, modifier = Modifier.size(t.iconSm))
                Spacer(Modifier.width(t.spaceXs))
            }
            Text(text, style = MaterialTheme.typography.labelLarge)
        }
    }
}

/** Labelled field with a reserved help line; the error replaces the help text and is announced. */
@Composable
fun HfTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    help: String? = null,
    error: String? = null,
    keyboardType: KeyboardType = KeyboardType.Text,
    password: Boolean = false,
    singleLine: Boolean = true,
    minLines: Int = 1,
    enabled: Boolean = true,
) {
    val c = Hf.colors
    val t = Hf.tokens
    var visible by rememberSaveable { mutableStateOf(false) }
    Column(modifier) {
        OutlinedTextField(
            value = value,
            onValueChange = onValueChange,
            label = { Text(label) },
            isError = error != null,
            enabled = enabled,
            singleLine = singleLine,
            minLines = minLines,
            keyboardOptions = KeyboardOptions(keyboardType = if (password) KeyboardType.Password else keyboardType),
            visualTransformation = if (password && !visible) PasswordVisualTransformation() else VisualTransformation.None,
            trailingIcon = if (password) {
                {
                    IconButton(onClick = { visible = !visible }) {
                        Icon(if (visible) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility, contentDescription = if (visible) "Hide password" else "Show password")
                    }
                }
            } else null,
            shape = RoundedCornerShape(t.radiusInput),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = c.ink2, unfocusedBorderColor = c.muted, errorBorderColor = c.error,
                focusedContainerColor = c.cotton, unfocusedContainerColor = c.cotton, focusedLabelColor = c.ink2,
            ),
            modifier = Modifier.fillMaxWidth().semantics { if (error != null) error(error) },
        )
        Text(
            text = error ?: help ?: "",
            style = MaterialTheme.typography.bodySmall,
            color = if (error != null) c.error else c.muted,
            modifier = Modifier.padding(start = t.space2xs, top = t.space2xs).heightIn(min = 17.dp),
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DropdownField(label: String, value: String, options: List<Pair<String, String>>, onSelect: (String) -> Unit, modifier: Modifier = Modifier) {
    var open by remember { mutableStateOf(false) }
    val c = Hf.colors
    ExposedDropdownMenuBox(expanded = open, onExpandedChange = { open = it }, modifier = modifier) {
        OutlinedTextField(
            value = options.firstOrNull { it.first == value }?.second ?: "",
            onValueChange = {},
            readOnly = true,
            label = { Text(label) },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = open) },
            colors = OutlinedTextFieldDefaults.colors(focusedContainerColor = c.cotton, unfocusedContainerColor = c.cotton, unfocusedBorderColor = c.muted, focusedBorderColor = c.ink2),
            shape = RoundedCornerShape(Hf.tokens.radiusInput),
            modifier = Modifier.menuAnchor(MenuAnchorType.PrimaryNotEditable).fillMaxWidth(),
        )
        ExposedDropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            options.forEach { (v, l) -> DropdownMenuItem(text = { Text(l) }, onClick = { onSelect(v); open = false }) }
        }
    }
}

/** Stage as text in an ink outline; the hire is pressed in coral; closed stages are quiet. */
@Composable
fun StatusChip(status: String, modifier: Modifier = Modifier) {
    val c = Hf.colors
    val t = Hf.tokens
    if (status == "HIRED") {
        Text(
            "Hired",
            color = c.paid,
            fontWeight = FontWeight.SemiBold,
            style = MaterialTheme.typography.labelMedium,
            modifier = modifier
                .rotate(-4f)
                .border(t.stampBorder, c.paid, RoundedCornerShape(t.radiusSm))
                .padding(horizontal = t.spaceXs, vertical = t.space3xs),
        )
        return
    }
    val quiet = status == "REJECTED" || status == "WITHDRAWN"
    val strong = status == "OFFERED" || status == "SHORTLISTED"
    Text(
        Pipeline.label(status),
        style = MaterialTheme.typography.labelSmall,
        color = if (quiet) c.muted else c.ink,
        modifier = modifier
            .border(t.hairline, if (strong) c.ink2 else c.rule, RoundedCornerShape(50))
            .background(c.cotton, RoundedCornerShape(50))
            .padding(horizontal = t.spaceSm - t.space2xs, vertical = t.space3xs),
    )
}

/** A record on cotton stock: one level of card, never a card inside a card. */
@Composable
fun StockCard(modifier: Modifier = Modifier, onClick: (() -> Unit)? = null, content: @Composable ColumnScope.() -> Unit) {
    val t = Hf.tokens
    val c = Hf.colors
    val shape = RoundedCornerShape(t.radiusCard)
    val body: @Composable () -> Unit = { Column(Modifier.padding(t.spaceMd), verticalArrangement = Arrangement.spacedBy(t.spaceXs), content = content) }
    if (onClick != null) {
        Surface(onClick = onClick, shape = shape, color = c.cotton, border = BorderStroke(t.hairline, c.rule), shadowElevation = 1.dp, modifier = modifier.fillMaxWidth()) { body() }
    } else {
        Surface(shape = shape, color = c.cotton, border = BorderStroke(t.hairline, c.rule), modifier = modifier.fillMaxWidth()) { body() }
    }
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(text, style = MaterialTheme.typography.titleLarge, modifier = modifier.semantics { heading() })
}

@Composable
fun Figure(value: String, modifier: Modifier = Modifier) {
    Text(value, style = MaterialTheme.typography.headlineSmall.merge(FigureStyle), modifier = modifier)
}

@Composable
fun MetaText(text: String, modifier: Modifier = Modifier) {
    Text(text, style = MaterialTheme.typography.bodySmall, color = Hf.colors.muted, modifier = modifier)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SkillChips(skills: List<String>, modifier: Modifier = Modifier, matched: Collection<String> = emptyList()) {
    val t = Hf.tokens
    val c = Hf.colors
    val norm = matched.map { it.lowercase() }.toSet()
    if (skills.isEmpty()) { MetaText("None listed"); return }
    FlowRow(modifier = modifier, horizontalArrangement = Arrangement.spacedBy(t.spaceXs), verticalArrangement = Arrangement.spacedBy(t.spaceXs)) {
        skills.forEach { s ->
            val hit = s.lowercase() in norm
            Text(
                s, style = MaterialTheme.typography.labelSmall, color = c.ink2,
                modifier = Modifier
                    .border(t.hairline, if (hit) c.ink2 else c.rule, RoundedCornerShape(50))
                    .padding(horizontal = t.spaceSm - t.space2xs, vertical = t.space3xs)
                    .semantics { if (hit) stateDescription = "Required for this vacancy" },
            )
        }
    }
}

/** Skeleton in the shape of what is coming; holds still under reduced motion. */
@Composable
fun SkeletonBlock(height: androidx.compose.ui.unit.Dp, modifier: Modifier = Modifier) {
    val t = Hf.tokens
    val c = Hf.colors
    val alpha = if (t.reduceMotion) 0.8f else {
        val transition = rememberInfiniteTransition(label = "skeleton")
        transition.animateFloat(0.55f, 1f, infiniteRepeatable(tween(700), RepeatMode.Reverse), label = "pulse").value
    }
    Box(modifier.fillMaxWidth().height(height).alpha(alpha).background(c.paper3, RoundedCornerShape(t.radiusCard)).semantics { contentDescription = "Loading" })
}

fun LazyListScope.skeletonItems(count: Int = 4, height: androidx.compose.ui.unit.Dp = 88.dp) {
    items(count) { SkeletonBlock(height) }
}

@Composable
fun EmptyState(title: String, body: String, modifier: Modifier = Modifier, action: (@Composable () -> Unit)? = null) {
    val t = Hf.tokens
    Column(modifier.fillMaxWidth().padding(vertical = t.spaceXl, horizontal = t.space2xs), verticalArrangement = Arrangement.spacedBy(t.spaceXs)) {
        Text(title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.semantics { heading() })
        Text(body, style = MaterialTheme.typography.bodyMedium, color = Hf.colors.muted)
        if (action != null) { Spacer(Modifier.height(t.spaceXs)); action() }
    }
}

@Composable
fun ErrorState(message: String, onRetry: (() -> Unit)?, modifier: Modifier = Modifier, offline: Boolean = false) {
    val t = Hf.tokens
    val c = Hf.colors
    Surface(shape = RoundedCornerShape(t.radiusCard), color = c.cotton, border = BorderStroke(t.hairline, c.error.copy(alpha = 0.6f)), modifier = modifier.fillMaxWidth()) {
        Row(Modifier.padding(t.spaceMd), horizontalArrangement = Arrangement.spacedBy(t.spaceSm), verticalAlignment = Alignment.Top) {
            Icon(if (offline) Icons.Outlined.CloudOff else Icons.Outlined.ErrorOutline, contentDescription = null, tint = c.error)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(t.space2xs)) {
                Text(if (offline) "You are offline" else "This could not be loaded", style = MaterialTheme.typography.titleSmall)
                Text(message, style = MaterialTheme.typography.bodyMedium, color = c.muted)
            }
            if (onRetry != null) TextButton(onClick = onRetry) { Text("Try again") }
        }
    }
}

/** Standard screen: top bar, pull-to-refresh, padded lazy list. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HfScreen(
    title: String,
    onBack: (() -> Unit)? = null,
    refreshing: Boolean = false,
    onRefresh: (() -> Unit)? = null,
    actions: @Composable () -> Unit = {},
    bottomBar: @Composable () -> Unit = {},
    content: LazyListScope.() -> Unit,
) {
    val t = Hf.tokens
    val c = Hf.colors
    Scaffold(
        containerColor = c.paper,
        topBar = {
            TopAppBar(
                title = { Text(title, style = MaterialTheme.typography.titleLarge) },
                navigationIcon = { if (onBack != null) IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back") } },
                actions = { actions() },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = c.paper, scrolledContainerColor = c.paper2),
            )
        },
        bottomBar = bottomBar,
    ) { padding ->
        val list = @Composable {
            LazyColumn(
                contentPadding = PaddingValues(start = t.spaceMd, end = t.spaceMd, top = t.spaceXs, bottom = t.spaceXl),
                verticalArrangement = Arrangement.spacedBy(t.spaceSm),
                modifier = Modifier.fillMaxSize(),
                content = content,
            )
        }
        Box(Modifier.padding(padding).fillMaxSize()) {
            if (onRefresh != null) PullToRefreshBox(isRefreshing = refreshing, onRefresh = onRefresh, modifier = Modifier.fillMaxSize()) { list() } else list()
        }
    }
}

/** Decision or confirmation with a written reason kept in the audit trail; required for final decisions. */
@Composable
fun ReasonDialog(
    title: String,
    body: String,
    confirm: String,
    destructive: Boolean,
    reasonLabel: String?,
    busy: Boolean,
    error: String?,
    onConfirm: (String) -> Unit,
    onDismiss: () -> Unit,
    reasonRequired: Boolean = false,
) {
    var reason by rememberSaveable { mutableStateOf("") }
    var reasonError by rememberSaveable { mutableStateOf<String?>(null) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(Hf.tokens.spaceSm)) {
                Text(body, style = MaterialTheme.typography.bodyMedium)
                if (reasonLabel != null) {
                    HfTextField(
                        reason,
                        { reason = it; if (reasonError != null && it.trim().length >= MIN_REASON) reasonError = null },
                        reasonLabel,
                        singleLine = false,
                        minLines = 3,
                        help = "Kept in the history and audit log.",
                        error = reasonError,
                    )
                }
                if (error != null) Text(error, color = Hf.colors.error, style = MaterialTheme.typography.bodySmall)
            }
        },
        confirmButton = {
            HfButton(confirm, {
                if (reasonRequired && reason.trim().length < MIN_REASON) {
                    reasonError = "Write the evidence behind this decision (at least $MIN_REASON characters)"
                } else {
                    onConfirm(reason.trim())
                }
            }, kind = if (destructive) ButtonKind.Danger else ButtonKind.Primary, loading = busy, small = true)
        },
        dismissButton = { HfButton("Cancel", onDismiss, kind = ButtonKind.Quiet, small = true) },
        containerColor = Hf.colors.cotton,
    )
}

/** Minimum length the API accepts for a decision justification. */
const val MIN_REASON = 5

@Composable
fun KeyValue(label: String, value: String) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Hf.tokens.spaceSm)) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = Hf.colors.muted, modifier = Modifier.width(112.dp))
        Text(value, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
    }
}

@Composable
fun ClickableRow(onClick: () -> Unit, content: @Composable () -> Unit) {
    Box(Modifier.fillMaxWidth().heightIn(min = Hf.tokens.hitTarget).clickable(onClick = onClick), contentAlignment = Alignment.CenterStart) { content() }
}

/** Renders a data region's loading, error or ready state inside a lazy list. */
fun <T> LazyListScope.loadContent(state: com.hireflow.ats.ui.common.Load<T>, onRetry: () -> Unit, content: LazyListScope.(T) -> Unit) {
    when (state) {
        com.hireflow.ats.ui.common.Load.Loading -> skeletonItems()
        is com.hireflow.ats.ui.common.Load.Failed -> item { ErrorState(state.error.message, onRetry, offline = state.error.offline) }
        is com.hireflow.ats.ui.common.Load.Ready -> content(state.data)
    }
}
