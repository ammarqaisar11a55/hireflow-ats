package com.hireflow.ats.updater

/** Pure decisions about updates, kept separate so they are unit tested. */
object VersionPolicy {
    const val CHECK_INTERVAL_MS: Long = 6 * 60 * 60 * 1000L
    const val REMIND_LATER_MS: Long = 24 * 60 * 60 * 1000L

    fun isNewer(remoteCode: Int, installedCode: Int) = remoteCode > installedCode

    /** Installed builds below the release's minimum supported version must update. */
    fun isMandatory(minSupported: Int, installedCode: Int) = installedCode < minSupported

    fun isDue(lastCheckMs: Long, nowMs: Long, intervalMs: Long = CHECK_INTERVAL_MS) = nowMs - lastCheckMs >= intervalMs || lastCheckMs > nowMs

    /** v1.2.3 -> 10203; matches the release workflow's versionCode formula. */
    fun codeFromTag(tag: String): Int? {
        val m = Regex("^v(\\d+)\\.(\\d+)\\.(\\d+)$").find(tag) ?: return null
        val (major, minor, patch) = m.destructured
        return major.toInt() * 10000 + minor.toInt() * 100 + patch.toInt()
    }

    fun normalizeDigest(d: String) = d.replace(":", "").lowercase()
}
