package com.hireflow.ats.di

import com.hireflow.ats.BuildConfig
import com.hireflow.ats.data.local.AccountTokenStore
import com.hireflow.ats.data.local.SecureTokenStore
import com.hireflow.ats.data.local.TokenStore
import com.hireflow.ats.data.remote.AuthInterceptor
import com.hireflow.ats.data.remote.AuthRefreshApi
import com.hireflow.ats.data.remote.HireFlowApi
import com.hireflow.ats.data.remote.TokenAuthenticator
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import dagger.Binds
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import java.util.concurrent.TimeUnit
import javax.inject.Named
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
abstract class BindingsModule {
    @Binds abstract fun tokenStore(impl: SecureTokenStore): TokenStore
    @Binds abstract fun accountTokenStore(impl: SecureTokenStore): AccountTokenStore
}

@Module
@InstallIn(SingletonComponent::class)
object NetworkModule {
    @Provides @Singleton
    fun json(): Json = Json { ignoreUnknownKeys = true; explicitNulls = false; coerceInputValues = true; encodeDefaults = false }

    @Provides @Singleton @Named("bare")
    fun bareClient(auth: AuthInterceptor, server: com.hireflow.ats.data.local.ServerUrlInterceptor): OkHttpClient = OkHttpClient.Builder()
        .addInterceptor(server)
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .addInterceptor(auth)
        .build()

    @Provides @Singleton
    fun client(@Named("bare") bare: OkHttpClient, authenticator: TokenAuthenticator): OkHttpClient = bare.newBuilder()
        .authenticator(authenticator)
        .apply {
            if (BuildConfig.DEBUG) {
                // Headers only, and with credentials redacted: never log tokens or bodies.
                addInterceptor(HttpLoggingInterceptor().apply {
                    level = HttpLoggingInterceptor.Level.BASIC
                    redactHeader("Authorization")
                    redactHeader("Cookie")
                })
            }
        }
        .build()

    @Provides @Singleton
    fun api(client: OkHttpClient, json: Json): HireFlowApi = Retrofit.Builder()
        .baseUrl(BuildConfig.API_BASE_URL)
        .client(client)
        .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
        .build()
        .create(HireFlowApi::class.java)

    @Provides @Singleton
    fun refreshApi(@Named("bare") bare: OkHttpClient, json: Json): AuthRefreshApi = Retrofit.Builder()
        .baseUrl(BuildConfig.API_BASE_URL)
        .client(bare)
        .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
        .build()
        .create(AuthRefreshApi::class.java)

    /** Plain client for GitHub release metadata and APK downloads: no HireFlow credentials attached. */
    @Provides @Singleton @Named("github")
    fun githubClient(): OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .retryOnConnectionFailure(true)
        .build()
}
