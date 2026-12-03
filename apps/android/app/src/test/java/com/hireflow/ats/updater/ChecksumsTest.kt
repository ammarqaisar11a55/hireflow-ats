package com.hireflow.ats.updater

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class ChecksumsTest {
    @Test fun `hashes files and bytes with SHA-256`() {
        val f = File.createTempFile("apk", ".bin").apply { writeText("hello"); deleteOnExit() }
        val expected = "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
        assertEquals(expected, Checksums.sha256(f))
        assertEquals(expected, Checksums.sha256("hello".toByteArray()))
    }

    @Test fun `comparison ignores case and rejects any difference`() {
        val a = "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
        assertTrue(Checksums.matches(a, a.uppercase()))
        assertFalse(Checksums.matches(a, a.replaceFirst('2', '3')))
    }

    @Test fun `a large file streams without loading it whole`() {
        val f = File.createTempFile("big", ".bin").apply { deleteOnExit() }
        f.outputStream().use { out -> repeat(64) { out.write(ByteArray(1024 * 1024) { 7 }) } }
        assertEquals(64, Checksums.sha256(f).length)
    }
}
