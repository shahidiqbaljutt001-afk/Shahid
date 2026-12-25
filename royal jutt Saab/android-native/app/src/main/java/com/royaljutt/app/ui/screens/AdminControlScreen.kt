package com.royaljutt.app.ui.screens

import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AdminPanelSettings
import androidx.compose.material.icons.rounded.CloudUpload
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.PhotoLibrary
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.royaljutt.app.BuildConfig
import com.royaljutt.app.data.model.GiftItem
import com.royaljutt.app.data.model.UserProfile
import com.royaljutt.app.data.remote.FirebaseCloudRepository
import com.royaljutt.app.data.remote.RoyalJuttApiClient
import com.royaljutt.app.ui.theme.RoyalBorder
import com.royaljutt.app.ui.theme.RoyalDanger
import com.royaljutt.app.ui.theme.RoyalEmerald
import com.royaljutt.app.ui.theme.RoyalGold
import com.royaljutt.app.ui.theme.RoyalGoldBright
import com.royaljutt.app.ui.theme.RoyalObsidian
import com.royaljutt.app.ui.theme.RoyalSurface
import com.royaljutt.app.ui.theme.RoyalTextMuted
import com.royaljutt.app.ui.theme.RoyalTextPrimary
import kotlinx.coroutines.launch
import java.text.NumberFormat
import java.util.Locale

@Composable
fun AdminControlScreen(
    token: String,
    currentUser: UserProfile,
    customGifts: List<GiftItem>,
    apiClient: RoyalJuttApiClient,
    firebaseRepo: FirebaseCloudRepository,
    onGiftsChanged: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val hasAccess = currentUser.hasGiftControlAccess

    var giftName by remember { mutableStateOf("") }
    var giftCost by remember { mutableStateOf("5000") }
    var giftCategory by remember { mutableStateOf("exclusive") }
    var giftEmoji by remember { mutableStateOf("👑") }
    var giftDesc by remember { mutableStateOf("Permanent Cloud Video Gift") }
    var selectedMediaUri by remember { mutableStateOf<Uri?>(null) }
    var selectedMediaName by remember { mutableStateOf<String?>(null) }
    var isBusy by remember { mutableStateOf(false) }
    var statusText by remember { mutableStateOf<String?>(null) }

    val giftMediaPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            selectedMediaUri = uri
            val cursor = context.contentResolver.query(uri, null, null, null, null)
            val resolvedName = cursor?.use { c ->
                val idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (c.moveToFirst() && idx >= 0) c.getString(idx) else null
            } ?: "gift_media.mp4"
            selectedMediaName = resolvedName
        }
    }

    if (!hasAccess) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(RoyalObsidian)
                .padding(24.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Icon(
                Icons.Rounded.AdminPanelSettings,
                contentDescription = null,
                tint = RoyalDanger,
                modifier = Modifier.size(56.dp)
            )
            Spacer(modifier = Modifier.height(12.dp))
            Text(
                "Owner / Authorized Gift Admin Only",
                color = RoyalGoldBright,
                fontWeight = FontWeight.Bold,
                fontSize = 18.sp
            )
            Spacer(modifier = Modifier.height(6.dp))
            Text(
                "Only the Owner (${BuildConfig.OWNER_EMAIL}) or explicitly authorized Gift Admins can add, delete, or backup permanent cloud gifts.",
                color = RoyalTextMuted,
                fontSize = 13.sp
            )
        }
        return
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(RoyalObsidian)
            .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        contentPadding = PaddingValues(top = 12.dp, bottom = 90.dp)
    ) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Rounded.AdminPanelSettings, contentDescription = null, tint = RoyalGoldBright)
                Spacer(modifier = Modifier.width(8.dp))
                Column {
                    Text("Owner Gift Studio", color = RoyalGoldBright, fontWeight = FontWeight.ExtraBold, fontSize = 19.sp)
                    Text("Permanent cloud gifts synced to Database & Firestore", color = RoyalTextMuted, fontSize = 12.sp)
                }
            }
        }

        if (!statusText.isNullOrBlank()) {
            item {
                Surface(
                    color = RoyalGold.copy(alpha = 0.16f),
                    shape = RoundedCornerShape(14.dp),
                    border = BorderStroke(1.dp, RoyalBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(statusText!!, color = RoyalGoldBright, fontSize = 13.sp, modifier = Modifier.padding(12.dp))
                }
            }
        }

        item {
            Surface(
                color = RoyalSurface,
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, RoyalBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Create Permanent Video / Image Gift", color = RoyalTextPrimary, fontWeight = FontWeight.Bold)
                    OutlinedTextField(
                        value = giftName,
                        onValueChange = { giftName = it },
                        label = { Text("Gift Title") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = giftCost,
                            onValueChange = { giftCost = it.filter { ch -> ch.isDigit() } },
                            label = { Text("Coin Cost") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = giftEmoji,
                            onValueChange = { giftEmoji = it },
                            label = { Text("Emoji") },
                            singleLine = true,
                            modifier = Modifier.width(96.dp)
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("classic", "lucky", "exclusive", "vip", "svip").forEach { cat ->
                            FilterChip(
                                selected = giftCategory == cat,
                                onClick = { giftCategory = cat },
                                label = { Text(cat.uppercase(), fontSize = 11.sp) }
                            )
                        }
                    }
                    OutlinedTextField(
                        value = giftDesc,
                        onValueChange = { giftDesc = it },
                        label = { Text("Description") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )

                    OutlinedButton(
                        onClick = {
                            giftMediaPicker.launch(
                                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageAndVideo)
                            )
                        },
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Rounded.PhotoLibrary, contentDescription = null, tint = RoyalGold)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            selectedMediaName ?: "Pick Video (MP4/WebM) or Image from Phone",
                            color = RoyalTextPrimary
                        )
                    }

                    Button(
                        onClick = {
                            val cleanCost = giftCost.toLongOrNull() ?: 0L
                            if (giftName.trim().length < 2 || cleanCost < 1L) return@Button
                            scope.launch {
                                isBusy = true
                                statusText = null
                                runCatching {
                                    var uploadedUrl: String? = null
                                    var uploadedType = "emoji"
                                    val uri = selectedMediaUri
                                    if (uri != null) {
                                        val mime = context.contentResolver.getType(uri) ?: "video/mp4"
                                        val fn = selectedMediaName ?: "gift_video.mp4"
                                        val (url, kind) = apiClient.uploadGiftMedia(
                                            context = context,
                                            token = token,
                                            uri = uri,
                                            fileName = fn,
                                            mimeType = mime
                                        ).getOrThrow()
                                        uploadedUrl = url
                                        uploadedType = kind
                                    }
                                    val created = apiClient.createGift(
                                        token = token,
                                        name = giftName,
                                        category = giftCategory,
                                        cost = cleanCost,
                                        emoji = giftEmoji,
                                        description = giftDesc,
                                        mediaUrl = uploadedUrl,
                                        mediaType = uploadedType
                                    ).getOrThrow()
                                    firebaseRepo.syncCustomGiftToCloud(created, currentUser)
                                    giftName = ""
                                    selectedMediaUri = null
                                    selectedMediaName = null
                                    statusText = "Saved permanent cloud gift: ${created.name}"
                                    onGiftsChanged()
                                }.onFailure {
                                    statusText = it.message ?: "Unable to save gift"
                                }
                                isBusy = false
                            }
                        },
                        enabled = !isBusy && giftName.trim().length >= 2,
                        colors = ButtonDefaults.buttonColors(containerColor = RoyalGold, contentColor = Color.Black),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp)
                    ) {
                        if (isBusy) {
                            CircularProgressIndicator(color = Color.Black, strokeWidth = 2.dp, modifier = Modifier.size(18.dp))
                        } else {
                            Icon(Icons.Rounded.CloudUpload, contentDescription = null)
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Publish Permanent Cloud Gift", fontWeight = FontWeight.Bold)
                        }
                    }

                    OutlinedButton(
                        onClick = {
                            scope.launch {
                                isBusy = true
                                apiClient.exportCustomGiftsJson(token).onSuccess { list ->
                                    list.forEach { firebaseRepo.syncCustomGiftToCloud(it, currentUser) }
                                    statusText = "Synced ${list.size} custom gifts to Firestore cloud backup."
                                }.onFailure { statusText = it.message }
                                isBusy = false
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        Text("Sync All Cloud Gifts to Firestore Backup", color = RoyalEmerald)
                    }
                }
            }
        }

        item {
            Text(
                "Saved Cloud Custom & Video Gifts (${customGifts.size})",
                color = RoyalTextPrimary,
                fontWeight = FontWeight.Bold,
                fontSize = 15.sp
            )
        }

        items(customGifts, key = { it.id }) { gift ->
            Surface(
                color = RoyalSurface,
                shape = RoundedCornerShape(16.dp),
                border = BorderStroke(1.dp, RoyalBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(gift.emoji, fontSize = 26.sp)
                    Spacer(modifier = Modifier.width(10.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(gift.name, color = RoyalTextPrimary, fontWeight = FontWeight.Bold)
                        Text(
                            "${(gift.mediaType ?: "image").uppercase()} • ${NumberFormat.getInstance(Locale.US).format(gift.cost)} coins • ${gift.category}",
                            color = RoyalGoldBright,
                            fontSize = 12.sp
                        )
                    }
                    IconButton(onClick = {
                        scope.launch {
                            apiClient.deleteGift(token, gift.id).onSuccess {
                                firebaseRepo.deleteGiftFromCloud(gift.id, currentUser)
                                statusText = "Deleted gift ${gift.name}"
                                onGiftsChanged()
                            }.onFailure { statusText = it.message }
                        }
                    }) {
                        Icon(Icons.Rounded.Delete, contentDescription = "Delete Gift", tint = RoyalDanger)
                    }
                }
            }
        }
    }
}
