package com.hireflow.ats.updater

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class VersionPolicyTest {
    @Test fun `newer version codes are detected and equal or older are not`() {
        assertTrue(VersionPolicy.isNewer(10100, 10000))
        assertFalse(VersionPolicy.isNewer(10000, 10000))
        assertFalse(VersionPolicy.isNewer(9900, 10000))
    }

    @Test fun `builds below the minimum supported version must update`() {
        assertTrue(VersionPolicy.isMandatory(minSupported = 10100, installedCode = 10000))
        assertFalse(VersionPolicy.isMandatory(minSupported = 10000, installedCode = 10000))
    }

    @Test fun `checks are due after the interval and when the clock went backwards`() {
        assertTrue(VersionPolicy.isDue(lastCheckMs = 0, nowMs = VersionPolicy.CHECK_INTERVAL_MS))
        assertFalse(VersionPolicy.isDue(lastCheckMs = 1_000, nowMs = 2_000))
        assertTrue(VersionPolicy.isDue(lastCheckMs = 5_000, nowMs = 1_000))
    }

    @Test fun `version codes follow the release workflow formula`() {
        assertEquals(10000, VersionPolicy.codeFromTag("v1.0.0"))
        assertEquals(10203, VersionPolicy.codeFromTag("v1.2.3"))
        assertEquals(20000, VersionPolicy.codeFromTag("v2.0.0"))
        assertNull(VersionPolicy.codeFromTag("v1.2.0-beta.1"))
        assertNull(VersionPolicy.codeFromTag("1.2.0"))
    }

    @Test fun `certificate digests compare without colons or case`() {
        assertEquals("ab12cd", VersionPolicy.normalizeDigest("AB:12:CD"))
    }
}
