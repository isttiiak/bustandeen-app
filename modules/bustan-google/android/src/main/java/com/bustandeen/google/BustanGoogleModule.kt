package com.bustandeen.google

import android.app.Activity
import android.content.Context
import android.util.Log
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext

/**
 * "Sign in with Google" through Android Credential Manager (D44). It only hands Google's ID token to JavaScript, which
 * gives it to the Firebase SDK. The token is never kept or logged here.
 */
class BustanGoogleModule : Module() {
  /** The sheet on screen, if any. Only touched on the main thread. */
  private var pending: Deferred<String?>? = null

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("BustanGoogle")

    // False when Firebase's config file has no web client: then there is nothing to sign in to.
    Function("isConfigured") { webClientId() != null }

    // The ID token, or null when the person closed the sheet.
    AsyncFunction("getIdToken") Coroutine { ->
      val clientId = webClientId() ?: throw GoogleSignInException("google/not-configured")
      val activity = appContext.currentActivity ?: throw GoogleSignInException("google/interrupted")

      withContext(Dispatchers.Main) {
        if (pending?.isActive == true) throw GoogleSignInException("google/interrupted")
        val job = async { askGoogle(activity, clientId) }
        pending = job
        try {
          job.await()
        } catch (e: CancellationException) {
          // This whole call was cancelled (the app is closing), or only the sheet (OnNewIntent below).
          ensureActive()
          null
        } finally {
          pending = null
        }
      }
    }

    // Opening the app again from its icon, a reminder or a link while the sheet is up removes the sheet without any
    // answer (the main activity is `singleTask`), so the call would never end. It counts as closed by the person.
    OnNewIntent { pending?.cancel() }

    // After a sign-out, so that the next person on this phone is asked which account to use.
    AsyncFunction("clearState") Coroutine { ->
      CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest())
    }
  }

  private suspend fun askGoogle(activity: Activity, clientId: String): String? {
    val request = GetCredentialRequest.Builder()
      .addCredentialOption(GetSignInWithGoogleOption.Builder(clientId).build())
      .build()
    return try {
      val credential = CredentialManager.create(activity).getCredential(activity, request).credential
      if (credential !is CustomCredential ||
        credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
      ) {
        throw GoogleSignInException("google/failed")
      }
      GoogleIdTokenCredential.createFrom(credential.data).idToken
    } catch (e: GetCredentialCancellationException) {
      // Google can also say "cancelled" when it refused the app itself, e.g. a signing key that is not registered.
      // Older phones give no detail, so this is only a help: a Play-signed build has to be tried on Android 13.
      if (e.message?.contains("reauth failed", ignoreCase = true) == true) {
        throw GoogleSignInException("google/failed")
      }
      null
    } catch (e: GetCredentialProviderConfigurationException) {
      throw GoogleSignInException("google/no-play-services")
    } catch (e: GetCredentialException) {
      // The kind of failure only: the message can name the account.
      Log.w("BustanGoogle", "No credential: ${e.javaClass.simpleName}")
      throw GoogleSignInException("google/failed")
    } catch (e: GoogleIdTokenParsingException) {
      throw GoogleSignInException("google/failed")
    }
  }

  /** Written into the app's resources from Firebase's config file at build time. */
  private fun webClientId(): String? {
    val id = context.resources.getIdentifier("default_web_client_id", "string", context.packageName)
    return if (id == 0) null else context.getString(id).ifBlank { null }
  }
}

private class GoogleSignInException(code: String) :
  CodedException(code, "Google sign-in: $code", null)
