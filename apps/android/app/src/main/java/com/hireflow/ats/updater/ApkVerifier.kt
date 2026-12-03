package com.hireflow.ats.updater

import android.content.Context
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.os.Build
import java.io.File
import java.security.MessageDigest

sealed interface VerificationResult {
    data object Valid : VerificationResult
    data class Invalid(val reason: String) : VerificationResult
}

object Checksums {
    fun sha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buffer = ByteArray(64 * 1024)
            while (true) {
                val n = input.read(buffer)
                if (n < 0) break
                digest.update(buffer, 0, n)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    fun sha256(bytes: ByteArray): String = MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }

    fun matches(actual: String, expected: String) = MessageDigest.isEqual(actual.lowercase().toByteArray(), expected.lowercase().toByteArray())
}

/**
 * Accepts a downloaded APK only if its bytes match the published SHA-256, it is this app
 * (same package), it is the version announced, and it is signed by the same certificate
 * as the installed app (Android would refuse the upgrade otherwise, after asking the user).
 */
class ApkVerifier(private val context: Context) {
    fun verify(apk: File, expectedSha256: String, expectedVersionCode: Int, expectedCertSha256: String?): VerificationResult {
        if (!apk.exists() || apk.length() == 0L) return VerificationResult.Invalid("The download is empty.")
        val actual = Checksums.sha256(apk)
        if (!Checksums.matches(actual, expectedSha256)) return VerificationResult.Invalid("The download does not match the published checksum.")
        val pm = context.packageManager
        val archive = archiveInfo(pm, apk) ?: return VerificationResult.Invalid("The file is not a valid Android package.")
        if (archive.packageName != context.packageName) return VerificationResult.Invalid("The package is not HireFlow (${archive.packageName}).")
        val archiveCode = if (Build.VERSION.SDK_INT >= 28) archive.longVersionCode.toInt() else @Suppress("DEPRECATION") archive.versionCode
        if (archiveCode != expectedVersionCode) return VerificationResult.Invalid("The package version does not match the release.")
        val archiveCerts = certDigests(archive)
        val installedCerts = certDigests(installedInfo(pm))
        if (archiveCerts.isEmpty()) return VerificationResult.Invalid("The package is not signed.")
        if (archiveCerts != installedCerts) return VerificationResult.Invalid("The package is signed by a different key than this app.")
        if (expectedCertSha256 != null && VersionPolicy.normalizeDigest(expectedCertSha256) !in archiveCerts) {
            return VerificationResult.Invalid("The signing certificate does not match the release manifest.")
        }
        return VerificationResult.Valid
    }

    @Suppress("DEPRECATION")
    private fun archiveInfo(pm: PackageManager, apk: File): PackageInfo? {
        val flags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
        return if (Build.VERSION.SDK_INT >= 33) pm.getPackageArchiveInfo(apk.path, PackageManager.PackageInfoFlags.of(flags.toLong()))
        else pm.getPackageArchiveInfo(apk.path, flags)
    }

    @Suppress("DEPRECATION")
    private fun installedInfo(pm: PackageManager): PackageInfo {
        val flags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
        return if (Build.VERSION.SDK_INT >= 33) pm.getPackageInfo(context.packageName, PackageManager.PackageInfoFlags.of(flags.toLong()))
        else pm.getPackageInfo(context.packageName, flags)
    }

    @Suppress("DEPRECATION")
    private fun certDigests(info: PackageInfo): Set<String> {
        val sigs = if (Build.VERSION.SDK_INT >= 28) {
            val s = info.signingInfo ?: return emptySet()
            if (s.hasMultipleSigners()) s.apkContentsSigners else s.signingCertificateHistory
        } else info.signatures
        return sigs.orEmpty().map { Checksums.sha256(it.toByteArray()) }.toSet()
    }
}
