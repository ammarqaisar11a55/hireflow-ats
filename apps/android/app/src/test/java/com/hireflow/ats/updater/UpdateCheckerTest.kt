package com.hireflow.ats.updater

import kotlinx.coroutines.test.runTest
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class UpdateCheckerTest {
    private lateinit var server: MockWebServer
    private val sha = "c".repeat(64)

    @Before fun setUp() { server = MockWebServer().apply { start() } }
    @After fun tearDown() { server.shutdown() }

    private fun base() = server.url("").toString().trimEnd('/')

    private fun release(tag: String = "v1.2.0", prerelease: Boolean = false, draft: Boolean = false, withManifest: Boolean = true) = """
        {"tag_name":"$tag","draft":$draft,"prerelease":$prerelease,"body":"notes","published_at":"2026-12-02T12:00:00Z","assets":[
          {"name":"hireflow-ats-1.2.0-universal.apk","browser_download_url":"${base()}/dl/app.apk","size":2048}
          ${if (withManifest) """,{"name":"release-manifest.json","browser_download_url":"${base()}/dl/manifest","size":300}""" else ""}
        ]}
    """.trimIndent()

    private fun manifestJson(code: Int = 10200, min: Int = 10000) =
        """{"schemaVersion":1,"versionName":"1.2.0","versionCode":$code,"minSupportedVersionCode":$min,"releaseNotes":"Faster pipeline","apkAssetName":"hireflow-ats-1.2.0-universal.apk","apkSize":2048,"sha256":"$sha"}"""

    private fun serve(release: String?, manifest: String = manifestJson(), failFirst: Int = 0) {
        var failures = failFirst
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                if (failures > 0) { failures--; return MockResponse().setResponseCode(503) }
                return when (request.path) {
                    "/repos/owner/repo/releases/latest" -> if (release == null) MockResponse().setResponseCode(404) else MockResponse().setBody(release)
                    "/dl/manifest" -> MockResponse().setBody(manifest)
                    else -> MockResponse().setResponseCode(404)
                }
            }
        }
    }

    private fun checker(installed: Int) = UpdateChecker(OkHttpClient(), null, base(), "owner", "repo", { installed })

    @Test fun `detects a newer stable release and reads its manifest`() = runTest {
        serve(release())
        val r = checker(installed = 10000).check(force = true)
        assertTrue(r is UpdateCheckResult.Available)
        val info = (r as UpdateCheckResult.Available).info
        assertEquals(10200, info.versionCode)
        assertEquals("Faster pipeline", info.releaseNotes)
        assertEquals("${base()}/dl/app.apk", info.apkUrl)
        assertEquals(sha, info.sha256)
        assertFalse(info.mandatory)
    }

    @Test fun `reports up to date when the installed version is current`() = runTest {
        serve(release())
        assertEquals(UpdateCheckResult.UpToDate, checker(installed = 10200).check(force = true))
    }

    @Test fun `ignores prereleases and drafts`() = runTest {
        serve(release(prerelease = true))
        assertEquals(UpdateCheckResult.UpToDate, checker(installed = 10000).check(force = true))
        serve(release(draft = true))
        assertEquals(UpdateCheckResult.UpToDate, checker(installed = 10000).check(force = true))
    }

    @Test fun `treats no published release as up to date`() = runTest {
        serve(null)
        assertEquals(UpdateCheckResult.UpToDate, checker(installed = 10000).check(force = true))
    }

    @Test fun `marks the update mandatory below the minimum supported version`() = runTest {
        serve(release(), manifest = manifestJson(min = 10100))
        val r = checker(installed = 10000).check(force = true) as UpdateCheckResult.Available
        assertTrue(r.info.mandatory)
    }

    @Test fun `fails safely when the manifest is missing or invalid`() = runTest {
        serve(release(withManifest = false))
        assertTrue(checker(10000).check(force = true) is UpdateCheckResult.Failed)
        serve(release(), manifest = """{"schemaVersion":1,"versionName":"x","versionCode":10200,"apkAssetName":"a.apk","sha256":"short"}""")
        assertTrue(checker(10000).check(force = true) is UpdateCheckResult.Failed)
    }

    @Test fun `retries transient network errors`() = runTest {
        serve(release(), failFirst = 2)
        assertTrue(checker(10000).check(force = true) is UpdateCheckResult.Available)
    }

    @Test fun `gives up with a readable message when the network stays down`() = runTest {
        serve(release(), failFirst = 10)
        val r = checker(10000).check(force = true)
        assertTrue(r is UpdateCheckResult.Failed)
    }
}
