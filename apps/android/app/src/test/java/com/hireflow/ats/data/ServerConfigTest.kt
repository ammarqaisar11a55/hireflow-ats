package com.hireflow.ats.data

import com.hireflow.ats.data.local.ServerConfig
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ServerConfigTest {
    private fun ok(input: String, lan: Boolean = true) = ServerConfig.normalize(input, allowLanHttp = lan).getOrThrow()
    private fun fails(input: String, lan: Boolean = true) = ServerConfig.normalize(input, allowLanHttp = lan).isFailure

    @Test fun `a bare local address becomes the http API base`() {
        assertEquals("http://10.174.252.90:4000/api/v1/", ok("10.174.252.90:4000"))
        assertEquals("http://192.168.1.20:4000/api/v1/", ok(" http://192.168.1.20:4000/ "))
        assertEquals("http://172.20.0.4:4000/api/v1/", ok("http://172.20.0.4:4000/api/v1"))
    }

    @Test fun `internet hosts default to https and refuse plain http`() {
        assertEquals("https://hr.example.com/api/v1/", ok("hr.example.com"))
        assertEquals("https://hr.example.com/hireflow/api/v1/", ok("https://hr.example.com/hireflow"))
        assertTrue(fails("http://hr.example.com"))
        assertTrue(fails("http://8.8.8.8:4000"))
    }

    @Test fun `builds for a deployed backend only accept https`() {
        assertTrue(fails("10.0.0.5:4000", lan = false))
        assertEquals("https://hr.example.com/api/v1/", ok("https://hr.example.com", lan = false))
    }

    @Test fun `rejects empty and malformed input`() {
        assertTrue(fails(""))
        assertTrue(fails("http://"))
    }

    @Test fun `knows which hosts are on a private network`() {
        listOf("localhost", "10.0.2.2", "127.0.0.1", "10.1.2.3", "192.168.0.10", "172.16.0.1", "172.31.255.255", "laptop.local").forEach { assertTrue(it, ServerConfig.isPrivateHost(it)) }
        listOf("172.32.0.1", "11.0.0.1", "example.com", "192.169.0.1", "300.1.1.1").forEach { assertFalse(it, ServerConfig.isPrivateHost(it)) }
    }
}
