package com.royaljutt.app.ui.screens

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.PhotoLibrary
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Send
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.royaljutt.app.data.model.DirectMessageItem
import com.royaljutt.app.data.model.InboxNotification
import com.royaljutt.app.data.model.InboxThreadSummary
import com.royaljutt.app.data.model.UserProfile
import com.royaljutt.app.data.remote.FirebaseInboxWalletRepository
import com.royaljutt.app.data.remote.RoyalJuttApiClient
import com.royaljutt.app.ui.theme.RoyalBorder
import com.royaljutt.app.ui.theme.RoyalGold
import com.royaljutt.app.ui.theme.RoyalGoldBright
import com.royaljutt.app.ui.theme.RoyalObsidian
import com.royaljutt.app.ui.theme.RoyalPurple
import com.royaljutt.app.ui.theme.RoyalSurface
import com.royaljutt.app.ui.theme.RoyalSurfaceElevated
import com.royaljutt.app.ui.theme.RoyalTextMuted
import com.royaljutt.app.ui.theme.RoyalTextPrimary
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.launch

@Composable
fun MessagesScreen(
    currentUser: UserProfile,
    apiClient: RoyalJuttApiClient,
    repository: FirebaseInboxWalletRepository
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var threads by remember { mutableStateOf<List<InboxThreadSummary>>(emptyList()) }
    var notifications by remember { mutableStateOf<List<InboxNotification>>(emptyList()) }
    var refreshKey by remember { mutableStateOf(0) }
    var supportPeer by remember { mutableStateOf<UserProfile?>(null) }
    var activePeerId by remember { mutableStateOf<String?>(null) }
    var activePeer by remember { mutableStateOf<UserProfile?>(null) }
    var messages by remember { mutableStateOf<List<DirectMessageItem>>(emptyList()) }
    var composerText by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var statusError by remember { mutableStateOf<String?>(null) }

    fun openThread(peerId: String) {
        activePeerId = peerId
    }

    val mediaPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri: Uri? ->
        val peer = activePeerId ?: return@rememberLauncherForActivityResult
        if (uri == null) return@rememberLauncherForActivityResult
        val mime = context.contentResolver.getType(uri) ?: "image/jpeg"
        scope.launch {
            loading = true
            runCatching {
                val (url, kind) = repository.uploadMessageMedia(context, peer, uri, mime)
                repository.sendMessage(peer, "", url, kind)
            }.onSuccess {
                statusError = null
            }.onFailure {
                statusError = it.message
            }
            loading = false
        }
    }

    LaunchedEffect(repository, refreshKey) {
        loading = true
        repository.observeInbox()
            .catch { statusError = it.message }
            .collect {
                threads = it.conversations
                notifications = it.notifications
                supportPeer = it.supportPeer
                statusError = null
                loading = false
            }
    }

    LaunchedEffect(repository, activePeerId) {
        val peerId = activePeerId ?: return@LaunchedEffect
        repository.observeThread(peerId)
            .catch { statusError = it.message }
            .collect { thread ->
                activePeer = thread.peer
                messages = thread.messages
                statusError = null
                runCatching { repository.markThreadRead(peerId) }
                    .onFailure { statusError = it.message }
            }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(RoyalObsidian)
            .padding(horizontal = 14.dp)
    ) {
        if (activePeerId == null) {
            Spacer(modifier = Modifier.height(10.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    "Royal Inbox",
                    color = RoyalGoldBright,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 20.sp
                )
                IconButton(onClick = {
                    statusError = null
                    refreshKey += 1
                }) {
                    Icon(Icons.Rounded.Refresh, contentDescription = "Refresh Inbox", tint = RoyalGold)
                }
            }

            if (!statusError.isNullOrBlank()) {
                Text(statusError!!, color = Color(0xFFFCA5A5), fontSize = 12.sp)
            }

            supportPeer?.let { sup ->
                Spacer(modifier = Modifier.height(8.dp))
                Surface(
                    color = RoyalPurple.copy(alpha = 0.2f),
                    shape = RoundedCornerShape(16.dp),
                    border = BorderStroke(1.dp, RoyalBorder),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { openThread(sup.id) }
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        AsyncImage(
                            model = apiClient.resolveMediaUrl(sup.avatarUrl),
                            contentDescription = sup.displayName,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .size(44.dp)
                                .clip(CircleShape)
                                .background(RoyalSurfaceElevated)
                        )
                        Spacer(modifier = Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                "ROYAL JUTT Support (${sup.displayName})",
                                color = RoyalGoldBright,
                                fontWeight = FontWeight.Bold,
                                fontSize = 14.sp
                            )
                            Text("Tap to message Owner / Official Support", color = RoyalTextMuted, fontSize = 12.sp)
                        }
                    }
                }
            }

            val unreadNotifications = notifications.count { !it.isRead }
            if (notifications.isNotEmpty()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        "Notifications${if (unreadNotifications > 0) " ($unreadNotifications new)" else ""}",
                        color = RoyalGoldBright,
                        fontWeight = FontWeight.Bold,
                        fontSize = 14.sp
                    )
                    if (unreadNotifications > 0) {
                        TextButton(onClick = {
                            scope.launch {
                                runCatching { repository.markNotificationsRead() }
                                    .onFailure { statusError = it.message }
                            }
                        }) {
                            Text("Mark read", color = RoyalGold)
                        }
                    }
                }
                notifications.take(3).forEach { item ->
                    Surface(
                        color = if (item.isRead) RoyalSurface else RoyalPurple.copy(alpha = 0.2f),
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, RoyalBorder),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(top = 6.dp)
                    ) {
                        Column(modifier = Modifier.padding(10.dp)) {
                            Text(item.title, color = RoyalTextPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text(item.body, color = RoyalTextMuted, fontSize = 12.sp)
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            if (loading && threads.isEmpty()) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = RoyalGold)
                }
            } else if (threads.isEmpty()) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text("No direct messages yet.", color = RoyalTextMuted)
                }
            } else {
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    contentPadding = PaddingValues(bottom = 80.dp)
                ) {
                    items(threads, key = { it.peerId }) { thread ->
                        Surface(
                            color = RoyalSurface,
                            shape = RoundedCornerShape(16.dp),
                            border = BorderStroke(1.dp, RoyalBorder),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { openThread(thread.peerId) }
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                AsyncImage(
                                    model = apiClient.resolveMediaUrl(thread.avatarUrl),
                                    contentDescription = thread.displayName,
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier
                                        .size(46.dp)
                                        .clip(CircleShape)
                                        .background(RoyalSurfaceElevated)
                                )
                                Spacer(modifier = Modifier.width(12.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        thread.displayName,
                                        color = RoyalTextPrimary,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 15.sp
                                    )
                                    Text(
                                        thread.lastText.ifBlank { "[Media]" },
                                        color = RoyalTextMuted,
                                        fontSize = 13.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                if (thread.unreadCount > 0) {
                                    Box(
                                        modifier = Modifier
                                            .clip(CircleShape)
                                            .background(RoyalGold)
                                            .padding(horizontal = 8.dp, vertical = 2.dp)
                                    ) {
                                        Text(
                                            "${thread.unreadCount}",
                                            color = Color.Black,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 11.sp
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        } else {
            Spacer(modifier = Modifier.height(6.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = {
                    activePeerId = null
                }) {
                    Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back", tint = RoyalGold)
                }
                Text(
                    activePeer?.displayName ?: "Direct Chat",
                    color = RoyalGoldBright,
                    fontWeight = FontWeight.Bold,
                    fontSize = 17.sp,
                    modifier = Modifier.weight(1f)
                )
            }

            if (!statusError.isNullOrBlank()) {
                Text(statusError!!, color = Color(0xFFFCA5A5), fontSize = 12.sp)
            }

            LazyColumn(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                contentPadding = PaddingValues(vertical = 8.dp)
            ) {
                items(messages, key = { it.id }) { msg ->
                    val isMine = msg.senderId == currentUser.id
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = if (isMine) Arrangement.End else Arrangement.Start
                    ) {
                        Surface(
                            color = if (isMine) RoyalPurple else RoyalSurfaceElevated,
                            shape = RoundedCornerShape(16.dp),
                            modifier = Modifier.widthIn(max = 270.dp)
                        ) {
                            Column(modifier = Modifier.padding(10.dp)) {
                                if (!msg.mediaUrl.isNullOrBlank() && msg.messageType == "image") {
                                    AsyncImage(
                                        model = apiClient.resolveMediaUrl(msg.mediaUrl),
                                        contentDescription = "Photo",
                                        contentScale = ContentScale.Crop,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(160.dp)
                                            .clip(RoundedCornerShape(10.dp))
                                    )
                                    if (msg.text.isNotBlank()) Spacer(modifier = Modifier.height(6.dp))
                                } else if (!msg.mediaUrl.isNullOrBlank() && msg.messageType == "video") {
                                    Text(
                                        "🎬 Video attachment",
                                        color = RoyalGoldBright,
                                        fontWeight = FontWeight.SemiBold,
                                        fontSize = 12.sp
                                    )
                                }
                                if (msg.text.isNotBlank()) {
                                    Text(msg.text, color = RoyalTextPrimary, fontSize = 14.sp)
                                }
                            }
                        }
                    }
                }
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = {
                    mediaPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageAndVideo))
                }) {
                    Icon(Icons.Rounded.PhotoLibrary, contentDescription = "Send Photo or Video", tint = RoyalGold)
                }
                OutlinedTextField(
                    value = composerText,
                    onValueChange = { composerText = it },
                    placeholder = { Text("Write private message...") },
                    singleLine = true,
                    shape = RoundedCornerShape(22.dp),
                    modifier = Modifier.weight(1f)
                )
                Spacer(modifier = Modifier.width(6.dp))
                IconButton(
                    onClick = {
                        val peer = activePeerId ?: return@IconButton
                        val clean = composerText.trim()
                        if (clean.isEmpty()) return@IconButton
                        composerText = ""
                        scope.launch {
                            runCatching { repository.sendMessage(peer, clean) }
                                .onFailure { statusError = it.message }
                        }
                    }
                ) {
                    Icon(Icons.Rounded.Send, contentDescription = "Send", tint = RoyalGoldBright)
                }
            }
        }
    }
}
