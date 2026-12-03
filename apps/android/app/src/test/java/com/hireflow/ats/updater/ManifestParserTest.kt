package com.hireflow.ats.updater

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class ManifestParserTest {
    private val sha = "a".repeat(64)
    private fun manifest(extra: String = "", schema: Int = 1, code: Int = 10200, min: Int = 10000, apk: String = "hireflow-ats-1.2.0-universal.apk", digest: String = sha) = """
        {"schemaVersion":$schema,"versionName":"1.2.0","versionCode":$code,"minSupportedVersionCode":$min,
         "releaseNotes":"Bug fixes and improvements","apkAssetName":"$apk","sha256":"$digest",
         "publishedAt":"2026-12-02T12:00:00Z"$extra}
    """.trimIndent()

    @Test fun `parses a valid manifest`() {
        val m = ManifestParser.parse(manifest(""","apkSize":123,"signingCertSha256":"${"B".repeat(64)}""""))
        assertEquals(10200, m.versionCode)
        assertEquals("hireflow-ats-1.2.0-universal.apk", m.apkAssetName)
        assertEquals(123L, m.apkSize)
    }

    @Test fun `ignores unknown fields`() {
        assertEquals("1.2.0", ManifestParser.parse(manifest(""","futureField":true""")).versionName)
    }

    @Test fun `rejects malformed or unsafe manifests`() {
        assertThrows(InvalidManifestException::class.java) { ManifestParser.parse("not json") }
        assertThrows(InvalidManifestException::class.java) { ManifestParser.parse(manifest(schema = 2)) }
        assertThrows(InvalidManifestException::class.java) { ManifestParser.parse(manifest(digest = "1234")) }
        assertThrows(InvalidManifestException::class.java) { ManifestParser.parse(manifest(apk = "../evil.apk")) }
        assertThrows(InvalidManifestException::class.java) { ManifestParser.parse(manifest(apk = "notes.txt")) }
        assertThrows(InvalidManifestException::class.java) { ManifestParser.parse(manifest(min = 20000)) }
        assertThrows(InvalidManifestException::class.java) { ManifestParser.parse(manifest(code = 0)) }
    }
}
