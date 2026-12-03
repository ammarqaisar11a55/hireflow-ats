package com.hireflow.ats.data.remote

import kotlinx.serialization.json.Json
import retrofit2.HttpException
import java.io.IOException

/** A user-facing failure: what happened and, where the API says, why. */
data class AppError(val message: String, val code: String = "UNKNOWN", val status: Int = 0, val offline: Boolean = false) {
    val isAuth get() = status == 401
    val isConflict get() = status == 409
}

private val errorJson = Json { ignoreUnknownKeys = true }

fun Throwable.toAppError(): AppError = when (this) {
    is HttpException -> {
        val body = runCatching { response()?.errorBody()?.string() }.getOrNull()
        val detail = body?.let { runCatching { errorJson.decodeFromString(ApiErrorBody.serializer(), it).error }.getOrNull() }
        AppError(detail?.message ?: "The server returned an error (${code()}).", detail?.code ?: "HTTP_${code()}", code())
    }
    is IOException -> AppError("No connection to HireFlow. Check your network and try again.", "OFFLINE", offline = true)
    else -> AppError(message ?: "Something went wrong. Please try again.")
}

suspend fun <T> apiCall(block: suspend () -> T): Result<T> =
    try { Result.success(block()) } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Throwable) { Result.failure(ApiFailure(e.toAppError())) }

class ApiFailure(val error: AppError) : Exception(error.message)

fun Throwable.appError(): AppError = (this as? ApiFailure)?.error ?: toAppError()
