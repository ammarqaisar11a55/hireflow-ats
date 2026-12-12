package com.hireflow.ats.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.outlined.Cancel
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Clear
import androidx.compose.material.icons.outlined.CloudOff
import androidx.compose.material.icons.outlined.EmojiEvents
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.EventAvailable
import androidx.compose.material.icons.outlined.Inbox
import androidx.compose.material.icons.outlined.MarkEmailUnread
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.StarOutline
import androidx.compose.material.icons.outlined.Undo
import androidx.compose.material.icons.outlined.Visibility
import androidx.compose.material.icons.outlined.VisibilityOff
import androidx.compose.material.icons.outlined.WorkOutline
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LargeTopAppBar
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuAnchorType
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.material3.rememberTopAppBarState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.hireflow.ats.domain.Pipeline
import com.hireflow.ats.ui.theme.FigureStyle
import com.hireflow.ats.ui.theme.Hf
import java.time.Instant
import java.time.ZoneId
import java.time.format.TextStyle as JTextStyle
import java.util.Locale

enum class ButtonKind { Primary, Secondary, Quiet, Danger }

/**
 * Material 3 buttons: Primary is a filled button, Secondary an outlined one, Quiet a text button and
 * Danger an outlined button in the error colour, used for every destructive action in every place it
 * appears (trigger and confirmation). Loading keeps the label for screen readers.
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
    icon: ImageVector? = null,
) {
    val t = Hf.tokens
    val height = Modifier.heightIn(min = if (small) t.controlHeightSm else t.controlHeight)
    val semantics = Modifier.semantics { if (loading) stateDescription = "Working" }
    val content: @Composable () -> Unit = {
        when {
            loading -> CircularProgressIndicator(strokeWidth = t.focusRing, modifier = Modifier.size(t.iconSm), color = androidx.compose.material3.LocalContentColor.current)
            icon != null -> Icon(icon, contentDescription = null, modifier = Modifier.size(t.iconSm))
        }
        if (loading || icon != null) Spacer(Modifier.width(t.spaceXs))
        Text(text, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
    val click = { if (!loading) onClick() }
    when (kind) {
        ButtonKind.Primary -> Button(click, modifier.then(height).then(semantics), enabled = enabled) { content() }
        ButtonKind.Secondary -> OutlinedButton(click, modifier.then(height).then(semantics), enabled = enabled) { content() }
        ButtonKind.Quiet -> TextButton(click, modifier.then(height).then(semantics), enabled = enabled) { content() }
        ButtonKind.Danger -> OutlinedButton(
            click, modifier.then(height).then(semantics), enabled = enabled,
            colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
            border = BorderStroke(t.hairline, if (enabled) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.outlineVariant),
        ) { content() }
    }
}

/** Outlined Material text field with a reserved help line; the error replaces the help and is announced. */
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
    leadingIcon: ImageVector? = null,
) {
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
            shape = MaterialTheme.shapes.medium,
            keyboardOptions = KeyboardOptions(keyboardType = if (password) KeyboardType.Password else keyboardType),
            visualTransformation = if (password && !visible) PasswordVisualTransformation() else VisualTransformation.None,
            leadingIcon = leadingIcon?.let { { Icon(it, contentDescription = null) } },
            trailingIcon = if (password) {
                {
                    IconButton(onClick = { visible = !visible }) {
                        Icon(if (visible) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility, contentDescription = if (visible) "Hide password" else "Show password")
                    }
                }
            } else null,
            modifier = Modifier.fillMaxWidth().semantics { if (error != null) error(error) },
        )
        val line = error ?: help
        if (line != null) {
            Text(
                line,
                style = MaterialTheme.typography.bodySmall,
                color = if (error != null) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(start = t.spaceMd, top = t.space2xs, end = t.spaceMd),
            )
        }
    }
}

/** A rounded search field that searches when the keyboard's search key is pressed. */
@Composable
fun SearchField(value: String, onValueChange: (String) -> Unit, placeholder: String, onSearch: () -> Unit, modifier: Modifier = Modifier) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        placeholder = { Text(placeholder, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
        trailingIcon = if (value.isNotEmpty()) { { IconButton(onClick = { onValueChange(""); onSearch() }) { Icon(Icons.Outlined.Clear, contentDescription = "Clear search") } } } else null,
        singleLine = true,
        shape = CircleShape,
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        keyboardActions = KeyboardActions(onSearch = { onSearch() }),
        colors = androidx.compose.material3.OutlinedTextFieldDefaults.colors(
            unfocusedContainerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
            focusedContainerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
            unfocusedBorderColor = Color.Transparent,
        ),
        modifier = modifier.fillMaxWidth(),
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DropdownField(label: String, value: String, options: List<Pair<String, String>>, onSelect: (String) -> Unit, modifier: Modifier = Modifier) {
    var open by remember { mutableStateOf(false) }
    ExposedDropdownMenuBox(expanded = open, onExpandedChange = { open = it }, modifier = modifier) {
        OutlinedTextField(
            value = options.firstOrNull { it.first == value }?.second ?: "",
            onValueChange = {},
            readOnly = true,
            label = { Text(label) },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = open) },
            shape = MaterialTheme.shapes.medium,
            modifier = Modifier.menuAnchor(MenuAnchorType.PrimaryNotEditable).fillMaxWidth(),
        )
        ExposedDropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            options.forEach { (v, l) -> DropdownMenuItem(text = { Text(l) }, onClick = { onSelect(v); open = false }) }
        }
    }
}

/** The website's chip: a pill outlined in rule 2 (ink 2 when strong, dashed-quiet when closed) on cotton. */
@Composable
fun WebChip(text: String, modifier: Modifier = Modifier, strong: Boolean = false, quiet: Boolean = false) {
    val t = Hf.tokens
    val s = MaterialTheme.colorScheme
    Surface(
        color = s.surfaceContainerLowest,
        contentColor = when { quiet -> s.onSurfaceVariant; strong -> s.onSurface; else -> s.secondary },
        border = BorderStroke(t.hairline, if (strong) s.secondary else Hf.colors.chipBorder),
        shape = CircleShape, modifier = modifier,
    ) {
        Text(text, style = MaterialTheme.typography.labelMedium, maxLines = 1, modifier = Modifier.padding(horizontal = t.spaceSm, vertical = t.space2xs))
    }
}

/** The website's pressed "Hired" stamp: coral text in a coral frame, set at a slight angle. */
@Composable
fun HiredStamp(modifier: Modifier = Modifier) {
    val t = Hf.tokens
    val paid = Hf.colors.paid
    Text(
        "Hired", color = paid, style = MaterialTheme.typography.labelLarge, fontWeight = androidx.compose.ui.text.font.FontWeight.SemiBold,
        modifier = modifier.graphicsLayer { rotationZ = -4f }.border(2.dp, paid, MaterialTheme.shapes.extraSmall).padding(horizontal = t.spaceXs, vertical = t.space3xs),
    )
}

/** Colours and icon for each pipeline stage, so the stage is told by text, colour and shape together. */
@Composable
fun stageStyle(status: String): Triple<Color, Color, ImageVector> {
    val s = MaterialTheme.colorScheme
    val c = Hf.colors
    return when (status) {
        "APPLIED" -> Triple(s.surfaceContainerHighest, s.onSurfaceVariant, Icons.Outlined.Inbox)
        "UNDER_REVIEW" -> Triple(s.secondaryContainer, s.onSecondaryContainer, Icons.Outlined.Visibility)
        "SHORTLISTED" -> Triple(s.secondaryContainer, s.onSecondaryContainer, Icons.Outlined.StarOutline)
        "INTERVIEW_SCHEDULED" -> Triple(s.tertiaryContainer, s.onTertiaryContainer, Icons.Outlined.Event)
        "INTERVIEW_COMPLETED" -> Triple(s.tertiaryContainer, s.onTertiaryContainer, Icons.Outlined.EventAvailable)
        "OFFERED" -> Triple(s.primaryContainer, s.onPrimaryContainer, Icons.Outlined.MarkEmailUnread)
        "HIRED" -> Triple(c.successContainer, c.onSuccessContainer, Icons.Outlined.EmojiEvents)
        "WITHDRAWN" -> Triple(s.surfaceContainerHigh, s.onSurfaceVariant, Icons.Outlined.Undo)
        else -> Triple(s.surfaceContainerHigh, s.onSurfaceVariant, Icons.Outlined.Cancel)
    }
}

/** Stage as a tonal pill: label, colour and icon. */
@Composable
fun StatusChip(status: String, modifier: Modifier = Modifier) {
    val t = Hf.tokens
    // The website's chips: text in an ink outline; the hire is pressed in coral; closed stages are quiet.
    if (status == "HIRED") { HiredStamp(modifier); return }
    WebChip(Pipeline.label(status), modifier, strong = status == "OFFERED" || status == "SHORTLISTED", quiet = status == "REJECTED" || status == "WITHDRAWN")
}

/** A Material card on a tonal surface: rounded, lightly elevated when it can be tapped. */
@Composable
fun StockCard(modifier: Modifier = Modifier, onClick: (() -> Unit)? = null, container: Color? = null, content: @Composable ColumnScope.() -> Unit) {
    val t = Hf.tokens
    val colors = CardDefaults.cardColors(containerColor = container ?: MaterialTheme.colorScheme.surfaceContainerLow)
    val shape = MaterialTheme.shapes.large
    val body: @Composable ColumnScope.() -> Unit = { Column(Modifier.padding(t.spaceMd), verticalArrangement = Arrangement.spacedBy(t.spaceXs), content = content) }
    if (onClick != null) {
        Card(onClick = onClick, shape = shape, colors = colors, elevation = CardDefaults.cardElevation(defaultElevation = 1.dp), modifier = modifier.fillMaxWidth(), content = body)
    } else {
        Card(shape = shape, colors = colors, modifier = modifier.fillMaxWidth(), content = body)
    }
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier, action: (@Composable () -> Unit)? = null) {
    Row(modifier.fillMaxWidth().padding(top = Hf.tokens.spaceXs), verticalAlignment = Alignment.CenterVertically) {
        Text(text, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f).semantics { heading() })
        action?.invoke()
    }
}

@Composable
fun Figure(value: String, modifier: Modifier = Modifier, color: Color = Color.Unspecified) {
    Text(value, style = MaterialTheme.typography.headlineMedium.merge(FigureStyle), color = color, modifier = modifier)
}

@Composable
fun MetaText(text: String, modifier: Modifier = Modifier, maxLines: Int = Int.MAX_VALUE) {
    Text(text, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = maxLines, overflow = TextOverflow.Ellipsis, modifier = modifier)
}

/** Skills as tonal chips; skills the vacancy asks for carry a check and a stronger tone. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SkillChips(skills: List<String>, modifier: Modifier = Modifier, matched: Collection<String> = emptyList()) {
    val t = Hf.tokens
    val s = MaterialTheme.colorScheme
    val norm = matched.map { it.lowercase() }.toSet()
    if (skills.isEmpty()) { MetaText("None listed"); return }
    FlowRow(modifier = modifier, horizontalArrangement = Arrangement.spacedBy(t.spaceXs), verticalArrangement = Arrangement.spacedBy(t.spaceXs)) {
        skills.forEach { skill ->
            val hit = skill.lowercase() in norm
            Surface(
                color = s.surfaceContainerLowest,
                contentColor = if (hit) s.onSurface else s.secondary,
                border = BorderStroke(t.hairline, if (hit) s.secondary else Hf.colors.chipBorder),
                shape = CircleShape,
                modifier = Modifier.semantics { if (hit) stateDescription = "Required for this vacancy" },
            ) {
                Row(Modifier.padding(horizontal = t.spaceSm - t.space2xs, vertical = t.space2xs + 2.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (hit) { Icon(Icons.Outlined.Check, contentDescription = null, modifier = Modifier.size(14.dp)); Spacer(Modifier.width(t.space2xs)) }
                    Text(skill, style = MaterialTheme.typography.labelLarge)
                }
            }
        }
    }
}

/** Initials in a circle: ink on paper 3, as on the website. */
@Composable
fun Avatar(name: String, modifier: Modifier = Modifier, size: Dp = Hf.tokens.avatar, hidden: Boolean = false) {
    val s = MaterialTheme.colorScheme
    val bg = s.surfaceContainerHighest
    val fg = if (hidden) s.onSurfaceVariant else s.onSurface
    Box(modifier.size(size).clip(CircleShape).background(bg), contentAlignment = Alignment.Center) {
        if (hidden) {
            Icon(Icons.Outlined.VisibilityOff, contentDescription = "Identity hidden", tint = fg, modifier = Modifier.size(size / 2))
        } else {
            val initials = name.split(Regex("\\s+")).filter { it.isNotBlank() }.take(2).joinToString("") { it.first().uppercase() }
            Text(initials.ifBlank { "?" }, color = fg, style = if (size >= 56.dp) MaterialTheme.typography.headlineSmall else MaterialTheme.typography.titleMedium)
        }
    }
}

/** A calendar tile: month above day, in the device's timezone. */
@Composable
fun DateTile(iso: String?, modifier: Modifier = Modifier) {
    val s = MaterialTheme.colorScheme
    val date = runCatching { Instant.parse(iso).atZone(ZoneId.systemDefault()) }.getOrNull()
    Column(
        modifier.width(56.dp).clip(MaterialTheme.shapes.medium).background(s.tertiaryContainer).padding(vertical = Hf.tokens.spaceXs),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(date?.month?.getDisplayName(JTextStyle.SHORT, Locale.getDefault())?.uppercase() ?: "", style = MaterialTheme.typography.labelSmall, color = s.onTertiaryContainer)
        Text(date?.dayOfMonth?.toString() ?: "?", style = MaterialTheme.typography.headlineSmall.merge(FigureStyle), color = s.onTertiaryContainer)
    }
}

/** A figure with its label on a tonal tile, for overview grids. */
@Composable
fun StatTile(label: String, value: String, icon: ImageVector, container: Color, onContainer: Color, modifier: Modifier = Modifier) {
    val t = Hf.tokens
    // Cotton tile with ink text, as the website's stat panels; container colours are not used as fills.
    Surface(
        color = MaterialTheme.colorScheme.surfaceContainerLowest,
        contentColor = MaterialTheme.colorScheme.onSurface,
        shape = MaterialTheme.shapes.large, shadowElevation = 1.dp,
        modifier = modifier.semantics(mergeDescendants = true) {},
    ) {
        Column(Modifier.padding(t.spaceMd), verticalArrangement = Arrangement.spacedBy(t.spaceXs)) {
            Icon(icon, contentDescription = null, modifier = Modifier.size(t.icon))
            Text(value, style = MaterialTheme.typography.headlineMedium.merge(FigureStyle))
            Text(label, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** An icon and a line of text, for facts such as location or time. */
@Composable
fun InfoRow(icon: ImageVector, text: String, modifier: Modifier = Modifier) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Hf.tokens.spaceXs)) {
        Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(Hf.tokens.iconSm))
        Text(text, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/** Skeleton in the shape of what is coming, with a shimmer that holds still under reduced motion. */
@Composable
fun SkeletonBlock(height: Dp, modifier: Modifier = Modifier) {
    val t = Hf.tokens
    val s = MaterialTheme.colorScheme
    val brush = if (t.reduceMotion) {
        Brush.linearGradient(listOf(s.surfaceContainerHigh, s.surfaceContainerHigh))
    } else {
        val x = rememberInfiniteTransition(label = "shimmer").animateFloat(0f, 1400f, infiniteRepeatable(tween(1100, easing = LinearEasing), RepeatMode.Restart), label = "x").value
        Brush.linearGradient(listOf(s.surfaceContainerHigh, s.surfaceContainerHighest, s.surfaceContainerHigh), start = androidx.compose.ui.geometry.Offset(x - 400f, 0f), end = androidx.compose.ui.geometry.Offset(x, 0f))
    }
    Box(modifier.fillMaxWidth().height(height).clip(MaterialTheme.shapes.large).background(brush).semantics { contentDescription = "Loading" })
}

fun LazyListScope.skeletonItems(count: Int = 4, height: Dp = 88.dp) {
    items(count) { SkeletonBlock(height) }
}

/** Centred zero state: an icon in a tonal circle, what belongs here, and the next step. */
@Composable
fun EmptyState(title: String, body: String, modifier: Modifier = Modifier, icon: ImageVector = Icons.Outlined.WorkOutline, action: (@Composable () -> Unit)? = null) {
    val t = Hf.tokens
    val s = MaterialTheme.colorScheme
    Column(modifier.fillMaxWidth().padding(vertical = t.spaceXl, horizontal = t.spaceLg), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(t.spaceSm)) {
        Box(Modifier.size(t.avatarLg).clip(CircleShape).background(s.secondaryContainer), contentAlignment = Alignment.Center) {
            Icon(icon, contentDescription = null, tint = s.onSecondaryContainer, modifier = Modifier.size(t.iconLg + 4.dp))
        }
        Text(title, style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() })
        Text(body, style = MaterialTheme.typography.bodyMedium, color = s.onSurfaceVariant, textAlign = TextAlign.Center)
        if (action != null) { Spacer(Modifier.height(t.space2xs)); action() }
    }
}

@Composable
fun ErrorState(message: String, onRetry: (() -> Unit)?, modifier: Modifier = Modifier, offline: Boolean = false) {
    val t = Hf.tokens
    val s = MaterialTheme.colorScheme
    Surface(shape = MaterialTheme.shapes.large, color = s.errorContainer, contentColor = s.onErrorContainer, modifier = modifier.fillMaxWidth()) {
        Row(Modifier.padding(t.spaceMd), horizontalArrangement = Arrangement.spacedBy(t.spaceSm), verticalAlignment = Alignment.Top) {
            Icon(if (offline) Icons.Outlined.CloudOff else Icons.Outlined.ErrorOutline, contentDescription = null)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(t.space2xs)) {
                Text(if (offline) "You are offline" else "Something went wrong", style = MaterialTheme.typography.titleSmall)
                Text(message, style = MaterialTheme.typography.bodyMedium)
            }
            if (onRetry != null) TextButton(onClick = onRetry, colors = ButtonDefaults.textButtonColors(contentColor = s.onErrorContainer)) { Text("Retry") }
        }
    }
}

/**
 * Standard screen. Top-level screens get a large title that collapses into the top bar as the list
 * scrolls; detail screens get a back arrow. Pull to refresh, an optional floating action button and a
 * snackbar host come with every screen.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HfScreen(
    title: String,
    onBack: (() -> Unit)? = null,
    refreshing: Boolean = false,
    onRefresh: (() -> Unit)? = null,
    actions: @Composable () -> Unit = {},
    bottomBar: @Composable () -> Unit = {},
    fab: @Composable () -> Unit = {},
    snackbar: SnackbarHostState? = null,
    largeTitle: Boolean = onBack == null,
    content: LazyListScope.() -> Unit,
) {
    val t = Hf.tokens
    val behavior = if (largeTitle) TopAppBarDefaults.exitUntilCollapsedScrollBehavior(rememberTopAppBarState()) else TopAppBarDefaults.pinnedScrollBehavior(rememberTopAppBarState())
    val back: @Composable () -> Unit = { if (onBack != null) IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back") } }
    Scaffold(
        modifier = Modifier.nestedScroll(behavior.nestedScrollConnection),
        topBar = {
            if (largeTitle) {
                LargeTopAppBar(title = { Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis) }, navigationIcon = back, actions = { actions() }, scrollBehavior = behavior)
            } else {
                TopAppBar(title = { Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis) }, navigationIcon = back, actions = { actions() }, scrollBehavior = behavior)
            }
        },
        bottomBar = bottomBar,
        floatingActionButton = fab,
        snackbarHost = { if (snackbar != null) SnackbarHost(snackbar) },
    ) { padding ->
        val list = @Composable {
            LazyColumn(
                contentPadding = PaddingValues(start = t.spaceMd, end = t.spaceMd, top = t.space2xs, bottom = 96.dp),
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
    icon: ImageVector? = null,
    reasonMissing: String = "Write the evidence behind this decision (at least $MIN_REASON characters)",
    reasonHelp: String = "Kept in the history and audit log.",
) {
    var reason by rememberSaveable { mutableStateOf("") }
    var reasonError by rememberSaveable { mutableStateOf<String?>(null) }
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = icon?.let { { Icon(it, contentDescription = null) } },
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
                        help = reasonHelp,
                        error = reasonError,
                    )
                }
                if (error != null) Text(error, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
            }
        },
        confirmButton = {
            HfButton(confirm, {
                if (reasonRequired && reason.trim().length < MIN_REASON) {
                    reasonError = reasonMissing
                } else {
                    onConfirm(reason.trim())
                }
            }, kind = if (destructive) ButtonKind.Danger else ButtonKind.Primary, loading = busy, small = true)
        },
        dismissButton = { HfButton("Cancel", onDismiss, kind = ButtonKind.Quiet, small = true) },
    )
}

/** Minimum length the API accepts for a decision justification. */
const val MIN_REASON = 5

@Composable
fun KeyValue(label: String, value: String) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Hf.tokens.spaceSm)) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.width(112.dp))
        Text(value, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
    }
}

@Composable
fun ClickableRow(onClick: () -> Unit, content: @Composable () -> Unit) {
    Box(Modifier.fillMaxWidth().heightIn(min = Hf.tokens.hitTarget).clip(MaterialTheme.shapes.medium).clickable(onClick = onClick), contentAlignment = Alignment.CenterStart) { content() }
}

/** Renders a data region's loading, error or ready state inside a lazy list. */
fun <T> LazyListScope.loadContent(state: com.hireflow.ats.ui.common.Load<T>, onRetry: () -> Unit, content: LazyListScope.(T) -> Unit) {
    when (state) {
        com.hireflow.ats.ui.common.Load.Loading -> skeletonItems()
        is com.hireflow.ats.ui.common.Load.Failed -> item { ErrorState(state.error.message, onRetry, offline = state.error.offline) }
        is com.hireflow.ats.ui.common.Load.Ready -> content(state.data)
    }
}

/** A large progress ring with the value in the middle, for completeness and match scores. */
@Composable
fun ScoreRing(percent: Int, modifier: Modifier = Modifier, size: Dp = 64.dp, label: String? = null, color: Color = Color.Unspecified, track: Color = Color.Unspecified) {
    val s = MaterialTheme.colorScheme
    Box(modifier.size(size).semantics(mergeDescendants = true) { contentDescription = "${label ?: "Score"} $percent%" }, contentAlignment = Alignment.Center) {
        androidx.compose.material3.CircularProgressIndicator(
            progress = { percent.coerceIn(0, 100) / 100f },
            modifier = Modifier.fillMaxSize(),
            strokeWidth = 6.dp,
            color = if (color == Color.Unspecified) s.primary else color,
            trackColor = if (track == Color.Unspecified) s.surfaceContainerHighest else track,
        )
        Text("$percent", style = MaterialTheme.typography.titleMedium.merge(FigureStyle))
    }
}

/** A filled circular icon, for list leading slots. */
@Composable
fun IconBadge(icon: ImageVector, container: Color, onContainer: Color, modifier: Modifier = Modifier, size: Dp = Hf.tokens.avatar) {
    Box(modifier.size(size).clip(CircleShape).background(container), contentAlignment = Alignment.Center) {
        Icon(icon, contentDescription = null, tint = onContainer, modifier = Modifier.size(size / 2))
    }
}

/** The tick used for a reached stage in a timeline. */
@Composable
fun StageNode(reached: Boolean, current: Boolean, modifier: Modifier = Modifier) {
    val s = MaterialTheme.colorScheme
    Box(
        modifier.size(24.dp).clip(CircleShape).background(if (reached) s.primary else s.surfaceContainerHighest),
        contentAlignment = Alignment.Center,
    ) {
        if (reached) Icon(if (current) Icons.Outlined.CheckCircle else Icons.Outlined.Check, contentDescription = null, tint = s.onPrimary, modifier = Modifier.size(16.dp))
    }
}

/** A title with a line of explanation and a switch; the whole row toggles. */
@Composable
fun SwitchRow(title: String, body: String, checked: Boolean, enabled: Boolean = true, onChange: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = Hf.tokens.hitTarget).toggleable(value = checked, enabled = enabled, role = Role.Switch, onValueChange = onChange),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(Hf.tokens.spaceSm),
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall)
            MetaText(body)
        }
        Switch(checked = checked, onCheckedChange = null, enabled = enabled)
    }
}

/** One bar: [value] sets its length, [text] is what is written beside it ("12", "3.5 days"). */
data class BarRow(val label: String, val value: Double, val text: String)

/** Horizontal bars from a zero baseline, the value written beside each bar. */
@Composable
fun ValueBars(rows: List<BarRow>, labelWidth: Dp = 140.dp, valueWidth: Dp = 32.dp) {
    val t = Hf.tokens
    val max = (rows.maxOfOrNull { it.value } ?: 0.0).takeIf { it > 0 } ?: 1.0
    StockCard {
        rows.forEach { r ->
            Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) { contentDescription = "${r.label}: ${r.text}" }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(t.spaceSm)) {
                Text(r.label, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.width(labelWidth), maxLines = 2)
                Box(Modifier.weight(1f).height(14.dp).clip(RoundedCornerShape(7.dp)).background(MaterialTheme.colorScheme.surfaceContainerHigh)) {
                    if (r.value > 0) Box(Modifier.fillMaxHeight().fillMaxWidth((r.value / max).toFloat().coerceIn(0.02f, 1f)).clip(RoundedCornerShape(7.dp)).background(Hf.colors.chart))
                }
                Text(r.text, style = MaterialTheme.typography.labelLarge.merge(FigureStyle), modifier = Modifier.width(valueWidth), maxLines = 1)
            }
        }
    }
}

/**
 * Opens a web link, a meeting or a resume in the phone's own app for it. False when nothing can open it.
 * Links can come from other people's profiles, so only web addresses are opened, never other kinds.
 */
fun openLink(context: android.content.Context, url: String): Boolean {
    val uri = android.net.Uri.parse(url.trim())
    if (uri.scheme?.lowercase() !in setOf("https", "http")) return false
    return try {
        context.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, uri))
        true
    } catch (_: android.content.ActivityNotFoundException) {
        false
    }
}

/** Shown when [openLink] returns false. */
const val NO_APP_FOR_LINK = "No app on this phone can open this link."

/** A form in a bottom sheet: heading, one line of help, the fields, then Cancel and the action. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FormSheet(
    title: String,
    body: String,
    confirm: String,
    busy: Boolean,
    error: String?,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
    kind: ButtonKind = ButtonKind.Primary,
    confirmEnabled: Boolean = true,
    content: @Composable ColumnScope.() -> Unit,
) {
    val t = Hf.tokens
    ModalBottomSheet(onDismissRequest = { if (!busy) onDismiss() }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).imePadding().navigationBarsPadding().padding(horizontal = t.spaceLg).padding(bottom = t.spaceLg),
            verticalArrangement = Arrangement.spacedBy(t.spaceSm),
        ) {
            Text(title, style = MaterialTheme.typography.titleLarge, modifier = Modifier.semantics { heading() })
            MetaText(body)
            content()
            error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium) }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(t.spaceSm, Alignment.End)) {
                HfButton("Cancel", onDismiss, kind = ButtonKind.Quiet, enabled = !busy)
                HfButton(confirm, onConfirm, kind = kind, loading = busy, enabled = confirmEnabled)
            }
        }
    }
}
