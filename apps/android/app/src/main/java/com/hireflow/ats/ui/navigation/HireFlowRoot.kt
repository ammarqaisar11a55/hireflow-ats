package com.hireflow.ats.ui.navigation

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Assignment
import androidx.compose.material.icons.filled.Work
import androidx.compose.material.icons.filled.Event
import androidx.compose.material.icons.filled.People
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.automirrored.outlined.Assignment
import androidx.compose.material.icons.outlined.Dashboard
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.MoreHoriz
import androidx.compose.material.icons.outlined.People
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Work
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.hireflow.ats.data.remote.MeDto
import com.hireflow.ats.data.remote.SyncState
import com.hireflow.ats.data.repo.AuthRepository
import com.hireflow.ats.data.repo.SessionState
import com.hireflow.ats.ui.auth.AccountSwitcherHandle
import com.hireflow.ats.ui.auth.AccountSwitcherSheet
import com.hireflow.ats.ui.auth.AuthNav
import com.hireflow.ats.ui.auth.LocalAccountSwitcher
import com.hireflow.ats.ui.candidate.ApplicationDetailScreen
import com.hireflow.ats.ui.candidate.CandidateApplicationsScreen
import com.hireflow.ats.ui.candidate.CandidateHomeScreen
import com.hireflow.ats.ui.candidate.JobDetailScreen
import com.hireflow.ats.ui.candidate.JobsScreen
import com.hireflow.ats.ui.candidate.ProfileScreen
import com.hireflow.ats.ui.manage.AnalyticsScreen
import com.hireflow.ats.ui.manage.AuditScreen
import com.hireflow.ats.ui.manage.MoreScreen
import com.hireflow.ats.ui.manage.OrganizationSettingsScreen
import com.hireflow.ats.ui.manage.TeamScreen
import com.hireflow.ats.ui.manage.canManageOrganization
import com.hireflow.ats.ui.manage.canSeeTeam
import com.hireflow.ats.ui.platform.OrganizationDetailScreen
import com.hireflow.ats.ui.platform.OrganizationsScreen
import com.hireflow.ats.ui.settings.NotificationsScreen
import com.hireflow.ats.ui.settings.SettingsScreen
import com.hireflow.ats.ui.staff.CandidateProfileScreen
import com.hireflow.ats.ui.staff.EvaluationScreen
import com.hireflow.ats.ui.staff.StaffApplicationDetailScreen
import com.hireflow.ats.ui.staff.StaffApplicationsScreen
import com.hireflow.ats.ui.staff.StaffHomeScreen
import com.hireflow.ats.ui.staff.StaffInterviewsScreen
import com.hireflow.ats.ui.staff.VacanciesScreen
import com.hireflow.ats.ui.staff.VacancyDetailScreen
import com.hireflow.ats.ui.staff.VacancyFormScreen
import com.hireflow.ats.ui.staff.canManageVacancies
import com.hireflow.ats.ui.theme.Hf
import com.hireflow.ats.updater.UpdateViewModel
import kotlinx.coroutines.flow.StateFlow

private data class Tab(val route: String, val label: String, val icon: ImageVector, val selectedIcon: ImageVector)

private val candidateTabs = listOf(
    Tab("home", "Home", Icons.Outlined.Home, Icons.Filled.Home),
    Tab("jobs", "Jobs", Icons.Outlined.Search, Icons.Filled.Search),
    Tab("applications", "Applications", Icons.AutoMirrored.Outlined.Assignment, Icons.AutoMirrored.Filled.Assignment),
    Tab("profile", "Profile", Icons.Outlined.Person, Icons.Filled.Person),
)
private val staffTabs = listOf(
    Tab("overview", "Overview", Icons.Outlined.Dashboard, Icons.Filled.Dashboard),
    Tab("candidates", "Candidates", Icons.Outlined.People, Icons.Filled.People),
    Tab("interviews", "Interviews", Icons.Outlined.Event, Icons.Filled.Event),
    Tab("vacancies", "Vacancies", Icons.Outlined.Work, Icons.Filled.Work),
    Tab("more", "More", Icons.Outlined.MoreHoriz, Icons.Filled.MoreHoriz),
)

/** Role-based navigation: candidates and staff get different graphs from the same backend session. */
@Composable
fun HireFlowRoot(auth: AuthRepository, updates: UpdateViewModel, syncState: StateFlow<SyncState>) {
    val session by auth.state.collectAsStateWithLifecycle()
    val reduce = Hf.tokens.reduceMotion
    AnimatedContent(
        targetState = session,
        // Animate only when the kind of session changes (restoring, signed out, signed in), not on
        // every refresh of the signed-in user; each frame renders the state it was given.
        // A different signed-in account gets a fresh navigation graph and fresh screens, so nothing from
        // the previous account is shown after a switch.
        contentKey = { if (it is SessionState.SignedIn) "account:${it.me.id}" else it::class },
        transitionSpec = { if (reduce) EnterTransition.None togetherWith ExitTransition.None else fadeIn(tween(220)) togetherWith fadeOut(tween(160)) },
        label = "session",
    ) { s ->
        when (s) {
            SessionState.Restoring -> Box(Modifier.fillMaxSize().background(androidx.compose.material3.MaterialTheme.colorScheme.surface), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            SessionState.SignedOut -> AuthNav(auth)
            is SessionState.AddingAccount -> AuthNav(auth, adding = true)
            is SessionState.SignedIn -> {
                var switcherOpen by rememberSaveable { mutableStateOf(false) }
                CompositionLocalProvider(LocalAccountSwitcher provides AccountSwitcherHandle(s.me.name) { switcherOpen = true }) {
                    if (s.me.role == "PLATFORM_ADMIN") PlatformNav(s.me, auth, updates) else SignedInNav(s.me, auth, updates, syncState)
                }
                if (switcherOpen) AccountSwitcherSheet(auth, currentId = s.me.id, onDismiss = { switcherOpen = false })
            }
        }
    }
}

/**
 * Platform administration: organizations and their HR admins, the same console as the website's
 * /platform pages. The API refuses platform admins on recruitment endpoints, so they get only this graph.
 */
@Composable
private fun PlatformNav(me: MeDto, auth: AuthRepository, updates: UpdateViewModel) {
    val nav = rememberNavController()
    val reduce = Hf.tokens.reduceMotion
    NavHost(
        navController = nav,
        startDestination = "organizations",
        enterTransition = { if (reduce) EnterTransition.None else slideInHorizontally(tween(260)) { it / 6 } + fadeIn(tween(220)) },
        exitTransition = { if (reduce) ExitTransition.None else fadeOut(tween(160)) },
        popEnterTransition = { if (reduce) EnterTransition.None else fadeIn(tween(220)) },
        popExitTransition = { if (reduce) ExitTransition.None else slideOutHorizontally(tween(220)) { it / 6 } + fadeOut(tween(160)) },
        modifier = Modifier.background(Hf.colors.paper),
    ) {
        composable("organizations") { OrganizationsScreen(me, onOpen = { nav.navigate("organization/$it") }, onSettings = { nav.navigate("settings") }) }
        composable("organization/{id}", arguments = listOf(navArgument("id") { type = NavType.StringType })) { OrganizationDetailScreen(onBack = nav::popBackStack) }
        composable("settings") { SettingsScreen(me, auth, updates, onBack = nav::popBackStack) }
    }
}

@Composable
private fun SignedInNav(me: MeDto, auth: AuthRepository, updates: UpdateViewModel, syncState: StateFlow<SyncState>) {
    val nav = rememberNavController()
    val candidate = me.role == "CANDIDATE"
    val tabs = if (candidate) candidateTabs else staffTabs
    val reduce = Hf.tokens.reduceMotion
    val enter: () -> EnterTransition = { if (reduce) EnterTransition.None else slideInHorizontally(tween(260)) { it / 6 } + fadeIn(tween(220)) }
    val exit: () -> ExitTransition = { if (reduce) ExitTransition.None else fadeOut(tween(160)) }
    val popEnter: () -> EnterTransition = { if (reduce) EnterTransition.None else fadeIn(tween(220)) }
    val popExit: () -> ExitTransition = { if (reduce) ExitTransition.None else slideOutHorizontally(tween(220)) { it / 6 } + fadeOut(tween(160)) }
    val bottomBar: @Composable () -> Unit = { BottomBar(nav, tabs) }
    NavHost(
        navController = nav,
        startDestination = tabs.first().route,
        enterTransition = { enter() }, exitTransition = { exit() }, popEnterTransition = { popEnter() }, popExitTransition = { popExit() },
        modifier = Modifier.background(Hf.colors.paper),
    ) {
        val settings: () -> Unit = { nav.navigate("settings") }
        val notifications: () -> Unit = { nav.navigate("notifications") }
        if (candidate) {
            composable("home") { CandidateHomeScreen(me, bottomBar, syncState, onOpenApplication = { nav.navigate("application/$it") }, onBrowse = { nav.switchTab("jobs") }, onProfile = { nav.switchTab("profile") }, onNotifications = notifications, onSettings = settings) }
            composable("jobs") { JobsScreen(bottomBar, onOpen = { nav.navigate("job/$it") }) }
            composable("job/{id}", arguments = listOf(navArgument("id") { type = NavType.StringType })) { JobDetailScreen(onBack = nav::popBackStack, onApplied = { nav.popBackStack(); nav.navigate("application/$it") }) }
            composable("applications") { CandidateApplicationsScreen(bottomBar, onOpen = { nav.navigate("application/$it") }) }
            composable("application/{id}", arguments = listOf(navArgument("id") { type = NavType.StringType })) { ApplicationDetailScreen(onBack = nav::popBackStack) }
            composable("profile") { ProfileScreen(bottomBar, onSettings = settings) }
        } else {
            composable("overview") { StaffHomeScreen(me, bottomBar, syncState, onOpenApplication = { nav.navigate("staff-application/$it") }, onNotifications = notifications, onSettings = settings) }
            composable("candidates") { StaffApplicationsScreen(me, bottomBar, onOpen = { nav.navigate("staff-application/$it") }) }
            composable("staff-application/{id}", arguments = listOf(navArgument("id") { type = NavType.StringType })) {
                StaffApplicationDetailScreen(me, onBack = nav::popBackStack, onOpenInterview = { nav.navigate("evaluate/$it") }, onOpenCandidate = { nav.navigate("candidate/$it") })
            }
            composable("interviews") { StaffInterviewsScreen(bottomBar, onOpen = { nav.navigate("evaluate/$it") }) }
            composable("evaluate/{id}", arguments = listOf(navArgument("id") { type = NavType.StringType })) { EvaluationScreen(onBack = nav::popBackStack) }
            composable("vacancies") { VacanciesScreen(me, bottomBar, onOpen = { nav.navigate("vacancy/$it") }, onCreate = { nav.navigate("vacancy-new") }) }
            composable("vacancy/{id}", arguments = listOf(navArgument("id") { type = NavType.StringType })) {
                VacancyDetailScreen(me, onBack = nav::popBackStack, onEdit = { nav.navigate("vacancy/$it/edit") }, onOpenApplication = { nav.navigate("staff-application/$it") })
            }
            composable("candidate/{id}", arguments = listOf(navArgument("id") { type = NavType.StringType })) {
                CandidateProfileScreen(onBack = nav::popBackStack, onOpenApplication = { nav.navigate("staff-application/$it") }, onOpenInterview = { nav.navigate("evaluate/$it") })
            }
            composable("more") { MoreScreen(me, bottomBar, onOpen = { nav.navigate(it) }) }
            composable("analytics") { AnalyticsScreen(onBack = nav::popBackStack, onOpenVacancy = { nav.navigate("vacancy/$it") }) }
            composable("organization-settings") { OrganizationSettingsScreen(me, onBack = nav::popBackStack) }
            if (canSeeTeam(me.role)) composable("team") { TeamScreen(me, onBack = nav::popBackStack) }
            if (canManageOrganization(me.role)) composable("audit") { AuditScreen(onBack = nav::popBackStack) }
            if (canManageVacancies(me.role)) {
                // A new vacancy opens on its own page, ready to publish; an edit returns to the page it came from.
                val saved: (com.hireflow.ats.data.remote.JobDto, Boolean) -> Unit = { job, created ->
                    if (created) nav.navigate("vacancy/${job.id}") { popUpTo("vacancies") } else nav.popBackStack()
                }
                composable("vacancy-new") { VacancyFormScreen(onBack = nav::popBackStack, onSaved = saved) }
                composable("vacancy/{id}/edit", arguments = listOf(navArgument("id") { type = NavType.StringType })) { VacancyFormScreen(onBack = nav::popBackStack, onSaved = saved) }
            }
        }
        composable("settings") { SettingsScreen(me, auth, updates, onBack = nav::popBackStack) }
        composable("notifications") { NotificationsScreen(onBack = nav::popBackStack) }
    }
}

private fun NavHostController.switchTab(route: String) = navigate(route) {
    popUpTo(graph.findStartDestination().id) { saveState = true }
    launchSingleTop = true
    restoreState = true
}

@Composable
private fun BottomBar(nav: NavHostController, tabs: List<Tab>) {
    val entry by nav.currentBackStackEntryAsState()
    val current = entry?.destination?.route
    NavigationBar {
        tabs.forEach { tab ->
            val selected = current == tab.route
            NavigationBarItem(
                selected = selected,
                onClick = { nav.switchTab(tab.route) },
                icon = { Icon(if (selected) tab.selectedIcon else tab.icon, contentDescription = null) },
                label = { Text(tab.label) },
            )
        }
    }
}

/** A small marker in the top bar when live updates are not connected. */
@Composable
fun SyncBadge(syncState: StateFlow<SyncState>) {
    val s by syncState.collectAsStateWithLifecycle()
    when (s) {
        SyncState.Reconnecting -> Text("Reconnecting", style = androidx.compose.material3.MaterialTheme.typography.labelSmall, color = Hf.colors.muted)
        SyncState.Offline -> Text("Offline", style = androidx.compose.material3.MaterialTheme.typography.labelSmall, color = Hf.colors.muted)
        else -> Unit
    }
}

