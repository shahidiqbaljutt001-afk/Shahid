package com.royaljutt.app

import android.app.Application
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreSettings
import com.google.firebase.firestore.PersistentCacheSettings

class RoyalJuttApplication : Application() {

    lateinit var firestore: FirebaseFirestore
        private set

    override fun onCreate() {
        super.onCreate()
        instance = this

        if (FirebaseApp.getApps(this).isEmpty()) {
            val options = FirebaseOptions.Builder()
                .setProjectId(BuildConfig.FIREBASE_PROJECT_ID)
                .setApplicationId("1:95267832383:android:da58737717b4cf0aefee8a")
                .setApiKey("AIzaSyB5jIvPRuTk-T7tANj6QwIquEOaDwuqZuU")
                .setStorageBucket("oceanic-source-3pjks.firebasestorage.app")
                .setGcmSenderId("95267832383")
                .build()
            FirebaseApp.initializeApp(this, options)
        }

        val app = FirebaseApp.getInstance()
        firestore = FirebaseFirestore.getInstance(app, FIRESTORE_DATABASE_ID).apply {
            firestoreSettings = FirebaseFirestoreSettings.Builder()
                .setLocalCacheSettings(PersistentCacheSettings.newBuilder().build())
                .build()
        }
        firestoreInstance = firestore
    }

    companion object {
        const val FIRESTORE_DATABASE_ID = "ai-studio-royaljutt-7155de6b-6a50-474c-a49f-5e73d87418d5"

        lateinit var instance: RoyalJuttApplication
            private set

        var firestoreInstance: FirebaseFirestore? = null
            private set
    }
}
