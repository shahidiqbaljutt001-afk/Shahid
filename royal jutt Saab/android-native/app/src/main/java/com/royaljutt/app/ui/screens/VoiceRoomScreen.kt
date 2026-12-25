package com.royaljutt.app.ui.screens

import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.OptIn
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.CardGiftcard
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.MicOff
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PhotoLibrary
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Send
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.WorkspacePremium
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import coil.compose.AsyncImage
import com.royaljutt.app.data.model.GiftCelebrationEvent
import com.royaljutt.app.data.model.GiftItem
import com.royaljutt.app.data.model.LuckyBackupEvent
import com.royaljutt.app.data.model.RoomGalleryTier
import com.royaljutt.app.data.model.RoomSummary
import com.royaljutt.app.data.model.UserProfile
import com.royaljutt.app.data.remote.RoomRealtimeClient
import com.royaljutt.app.data.remote.RoyalJuttApiClient
import com.royaljutt.app.ui.theme.RoyalBorder
import com.royaljutt.app.ui.theme.RoyalDanger
import com.royaljutt.app.ui.theme.RoyalEmerald
import com.royaljutt.app.ui.theme.RoyalGold
import com.royaljutt.app.ui.theme.RoyalGoldBright
import com.royaljutt.app.ui.theme.RoyalObsidian
import com.royaljutt.app.ui.theme.RoyalPink
import com.royaljutt.app.ui.theme.RoyalPurple
import com.royaljutt.app.ui.theme.RoyalSurface
import com.royaljutt.app.ui.theme.RoyalSurfaceElevated
import com.royaljutt.app.ui.theme.RoyalTextMuted
import com.royaljutt.app.ui.theme.RoyalTextPrimary
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.NumberFormat
import java.util.Locale

@kotlin.OptIn(ExperimentalMaterial3Api::class)
@Composable
fun VoiceRoomScreen(
    room: RoomSummary,
    token: String,
    currentUser: UserProfile,
    allGifts: List<GiftItem>,
    effectsEnabled: Boolean,
    chatVisible: Boolean,
    apiClient: RoyalJuttApiClient,
    realtime: RoomRealtimeClient,
    onToggleEffects: (Boolean) -> Unit,
    onToggleChatVisible: (Boolean) -> Unit,
    onUserUpdated: (UserProfile) -> Unit,
    onLeaveRoom: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val members by realtime.members.collectAsState()
    val messages by realtime.messages.collectAsState()
    val music by realtime.music.collectAsState()
    val maxSeats by realtime.maxSeats.collectAsState()
    val stageLocked by realtime.stageLocked.collectAsState()
    val lockedSeats by realtime.lockedSeats.collectAsState()
    val roomMode by realtime.roomMode.collectAsState()
    val roomName by realtime.roomName.collectAsState()
    val announcement by realtime.announcement.collectAsState()
    val celebration by realtime.activeCelebration.collectAsState()
    val luckyBackup by realtime.luckyBackup.collectAsState()
    val lastError by realtime.lastError.collectAsState()

    var chatTab by remember { mutableStateOf("all") }
    var chatDraft by remember { mutableStateOf("") }
    var showGiftSheet by remember { mutableStateOf(false) }
    var showToolsSheet by remember { mutableStateOf(false) }
    var showGalleryDialog by remember { mutableStateOf(false) }
    var showSettingsDialog by remember { mutableStateOf(false) }
    var selectedRecipientId by remember { mutableStateOf(room.hostId) }
    var selectedGiftQty by remember { mutableIntStateOf(1) }

    val myMember = members.find { it.userId == currentUser.id }
    val isRoomOwnerOrAdmin = currentUser.id == room.hostId ||
        room.roomAdminIds.contains(currentUser.id) ||
        myMember?.isHost == true ||
        currentUser.role == "super_admin"

    LaunchedEffect(celebration?.eventId) {
        if (celebration != null) {
            delay(4800)
            realtime.clearCelebration()
        }
    }

    LaunchedEffect(luckyBackup?.eventId) {
        if (luckyBackup != null) {
            delay(3200)
            realtime.clearLuckyBackup()
        }
    }

    val filteredMessages = remember(messages, chatTab) {
        when (chatTab) {
            "chat" -> messages.filter { it.type == "chat" }
            "gift" -> messages.filter { it.type == "gift" }
            else -> messages
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Brush.verticalGradient(listOf(Color(0xFF1D1132), RoyalObsidian, Color(0xFF060508))))
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 12.dp, vertical = 8.dp)
        ) {
            // Top Room Header
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = onLeaveRoom) {
                    Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Leave Room", tint = RoyalGold)
                }
                AsyncImage(
                    model = apiClient.resolveMediaUrl(room.coverUrl ?: room.resolvedHostAvatar),
                    contentDescription = roomName,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .size(40.dp)
                        .clip(CircleShape)
                        .background(RoyalSurfaceElevated)
                )
                Spacer(modifier = Modifier.width(8.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        roomName,
                        color = RoyalTextPrimary,
                        fontWeight = FontWeight.Bold,
                        fontSize = 15.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        "ID: ${room.roomNumber ?: room.id.take(8)} • Lv.${room.roomLevel} • ${members.size} online",
                        color = RoyalGoldBright,
                        fontSize = 11.sp
                    )
                }
                IconButton(onClick = { showGalleryDialog = true }) {
                    Icon(Icons.Rounded.PhotoLibrary, contentDescription = "Gallery", tint = RoyalGoldBright)
                }
                IconButton(onClick = {
                    val shareIntent = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(
                            Intent.EXTRA_TEXT,
                            "Join me in ROYAL JUTT room \"$roomName\" (ID: ${room.roomNumber ?: room.id})"
                        )
                    }
                    context.startActivity(Intent.createChooser(shareIntent, "Share Room"))
                }) {
                    Icon(Icons.Rounded.Share, contentDescription = "Share", tint = RoyalTextPrimary)
                }
                IconButton(onClick = { showToolsSheet = true }) {
                    Icon(Icons.Rounded.Settings, contentDescription = "Room Tools", tint = RoyalGold)
                }
            }

            if (announcement.isNotBlank()) {
                Surface(
                    color = RoyalSurface.copy(alpha = 0.85f),
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, RoyalBorder),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 4.dp)
                ) {
                    Text(
                        text = announcement,
                        color = RoyalGoldBright,
                        fontSize = 11.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                    )
                }
            }

            // Active Music / YouTube Bar
            if (!music.youtubeVideoId.isNullOrBlank() || music.isPlaying) {
                Surface(
                    color = RoyalPurple.copy(alpha = 0.25f),
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, RoyalBorder),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 6.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = if (!music.youtubeVideoId.isNullOrBlank()) {
                                "🎬 YouTube: ${music.customTitle ?: music.youtubeVideoId}"
                            } else {
                                "🎵 ${music.customTitle ?: music.trackId}"
                            },
                            color = RoyalTextPrimary,
                            fontSize = 12.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        IconButton(
                            onClick = { realtime.controlMusic(if (music.isPlaying) "pause" else "play") },
                            modifier = Modifier.size(28.dp)
                        ) {
                            Icon(
                                if (music.isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                                contentDescription = "Toggle Playback",
                                tint = RoyalGoldBright
                            )
                        }
                    }
                }
            }

            if (!lastError.isNullOrBlank()) {
                Surface(
                    color = RoyalDanger.copy(alpha = 0.2f),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 4.dp)
                        .clickable { realtime.clearError() }
                ) {
                    Text(
                        lastError!!,
                        color = Color(0xFFFCA5A5),
                        fontSize = 12.sp,
                        modifier = Modifier.padding(8.dp)
                    )
                }
            }

            // Mic Seats Grid
            val seatColumns = if (maxSeats > 8) 4 else 4
            LazyVerticalGrid(
                columns = GridCells.Fixed(seatColumns),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(if (chatVisible) 186.dp else 320.dp)
            ) {
                items(maxSeats) { seatIdx ->
                    val occupant = members.find { it.seatIndex == seatIdx }
                    val isLocked = stageLocked || lockedSeats.contains(seatIdx)
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier
                            .clip(RoundedCornerShape(14.dp))
                            .clickable {
                                if (occupant == null) {
                                    realtime.takeSeat(seatIdx)
                                } else if (occupant.userId == currentUser.id) {
                                    realtime.leaveSeat()
                                } else {
                                    selectedRecipientId = occupant.userId
                                    showGiftSheet = true
                                }
                            }
                            .padding(vertical = 4.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(54.dp)
                                .clip(CircleShape)
                                .background(RoyalSurfaceElevated)
                                .border(
                                    width = if (occupant != null && !occupant.isMuted) 2.dp else 1.dp,
                                    color = when {
                                        occupant != null && !occupant.isMuted -> RoyalEmerald
                                        occupant != null -> RoyalGold
                                        else -> RoyalBorder
                                    },
                                    shape = CircleShape
                                ),
                            contentAlignment = Alignment.Center
                        ) {
                            if (occupant != null) {
                                AsyncImage(
                                    model = apiClient.resolveMediaUrl(occupant.avatarUrl),
                                    contentDescription = occupant.displayName,
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier.fillMaxSize()
                                )
                            } else if (isLocked) {
                                Icon(Icons.Rounded.Lock, contentDescription = "Locked Seat", tint = RoyalTextMuted, modifier = Modifier.size(20.dp))
                            } else {
                                Icon(Icons.Rounded.Mic, contentDescription = "Open Seat", tint = RoyalGold, modifier = Modifier.size(20.dp))
                            }
                        }
                        Spacer(modifier = Modifier.height(3.dp))
                        Text(
                            text = occupant?.displayName ?: "Seat ${seatIdx + 1}",
                            color = if (occupant != null) RoyalTextPrimary else RoyalTextMuted,
                            fontSize = 11.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(6.dp))

            // Room Chat Feed + Tabs
            if (chatVisible) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("all" to "All", "chat" to "Chat", "gift" to "Gift").forEach { (key, label) ->
                        FilterChip(
                            selected = chatTab == key,
                            onClick = { chatTab = key },
                            label = { Text(label, fontSize = 11.sp) }
                        )
                    }
                }

                LazyColumn(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                    contentPadding = PaddingValues(vertical = 4.dp)
                ) {
                    items(filteredMessages, key = { it.id }) { msg ->
                        val bg = when (msg.type) {
                            "gift" -> RoyalGold.copy(alpha = 0.16f)
                            "system" -> RoyalPurple.copy(alpha = 0.16f)
                            else -> RoyalSurface.copy(alpha = 0.78f)
                        }
                        Surface(
                            color = bg,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = "${msg.displayName}: ${msg.text}",
                                color = if (msg.type == "gift") RoyalGoldBright else RoyalTextPrimary,
                                fontSize = 12.sp,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                            )
                        }
                    }
                }
            } else {
                Spacer(modifier = Modifier.weight(1f))
            }

            // Bottom Room Control Bar
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                IconButton(
                    onClick = {
                        if (myMember?.seatIndex != null) {
                            realtime.toggleMute(!myMember.isMuted)
                        } else {
                            realtime.takeSeat(0)
                        }
                    },
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(RoyalSurfaceElevated)
                ) {
                    Icon(
                        imageVector = if (myMember?.isMuted == false) Icons.Rounded.Mic else Icons.Rounded.MicOff,
                        contentDescription = "Mic",
                        tint = if (myMember?.isMuted == false) RoyalEmerald else RoyalGold
                    )
                }

                OutlinedTextField(
                    value = chatDraft,
                    onValueChange = { chatDraft = it },
                    placeholder = { Text("Say hi...", fontSize = 13.sp) },
                    singleLine = true,
                    shape = RoundedCornerShape(22.dp),
                    modifier = Modifier.weight(1f)
                )

                IconButton(
                    onClick = {
                        if (chatDraft.isNotBlank()) {
                            realtime.sendChat(chatDraft)
                            chatDraft = ""
                        }
                    },
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(RoyalGold)
                ) {
                    Icon(Icons.Rounded.Send, contentDescription = "Send Chat", tint = Color.Black)
                }

                IconButton(
                    onClick = { showGiftSheet = true },
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(Brush.linearGradient(listOf(RoyalPink, RoyalPurple)))
                ) {
                    Icon(Icons.Rounded.CardGiftcard, contentDescription = "Gifts", tint = Color.White)
                }
            }
        }

        // Full-Screen Gift / Video Gift Overlay
        AnimatedVisibility(
            visible = effectsEnabled && celebration != null,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier.fillMaxSize()
        ) {
            celebration?.let { event ->
                GiftCelebrationOverlay(
                    event = event,
                    resolveUrl = apiClient::resolveMediaUrl,
                    onClose = { realtime.clearCelebration() }
                )
            }
        }

        // Small Centered Frosted-Glass Lucky Backup Orb
        AnimatedVisibility(
            visible = effectsEnabled && luckyBackup != null,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier.align(Alignment.Center)
        ) {
            luckyBackup?.let { lb ->
                LuckyBackupOrb(event = lb)
            }
        }
    }

    if (showGiftSheet) {
        ModalBottomSheet(
            onDismissRequest = { showGiftSheet = false },
            containerColor = RoyalSurface
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Send Gift", color = RoyalGoldBright, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    Text(
                        "Coins: ${NumberFormat.getInstance(Locale.US).format(currentUser.effectiveOwnCoins)}",
                        color = RoyalTextMuted,
                        fontSize = 12.sp
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(1, 5, 10, 66).forEach { qty ->
                        FilterChip(
                            selected = selectedGiftQty == qty,
                            onClick = { selectedGiftQty = qty },
                            label = { Text("x$qty") }
                        )
                    }
                }

                LazyVerticalGrid(
                    columns = GridCells.Fixed(3),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.height(270.dp)
                ) {
                    items(allGifts.filter { it.enabled }, key = { it.id }) { gift ->
                        Surface(
                            color = RoyalSurfaceElevated,
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.dp, RoyalBorder),
                            modifier = Modifier.clickable {
                                val target = members.firstOrNull { it.userId == selectedRecipientId }?.userId
                                    ?: members.firstOrNull { it.userId != currentUser.id }?.userId
                                    ?: room.hostId
                                realtime.sendGift(gift.id, target, selectedGiftQty)
                                showGiftSheet = false
                            }
                        ) {
                            Column(
                                modifier = Modifier.padding(10.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Text(gift.emoji, fontSize = 28.sp)
                                Text(
                                    gift.name,
                                    color = RoyalTextPrimary,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    "${NumberFormat.getInstance(Locale.US).format(gift.cost)}",
                                    color = RoyalGoldBright,
                                    fontSize = 11.sp
                                )
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(14.dp))
            }
        }
    }

    if (showToolsSheet) {
        ModalBottomSheet(
            onDismissRequest = { showToolsSheet = false },
            containerColor = RoyalSurface
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text("Room Tools", color = RoyalGoldBright, fontWeight = FontWeight.Bold, fontSize = 18.sp)

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Gift & Lucky Effects", color = RoyalTextPrimary)
                    Switch(checked = effectsEnabled, onCheckedChange = onToggleEffects)
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Show Room Chat Feed", color = RoyalTextPrimary)
                    Switch(checked = chatVisible, onCheckedChange = onToggleChatVisible)
                }

                if (isRoomOwnerOrAdmin) {
                    OutlinedButton(
                        onClick = {
                            realtime.cleanChat()
                            showToolsSheet = false
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Clean Room Chat", color = RoyalGoldBright)
                    }

                    OutlinedButton(
                        onClick = {
                            realtime.toggleStageLock(!stageLocked)
                            showToolsSheet = false
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(if (stageLocked) "Unlock Stage Mics" else "Lock Stage Mics", color = RoyalTextPrimary)
                    }

                    OutlinedButton(
                        onClick = {
                            realtime.setRoomMode(if (roomMode == "video") "voice" else "video")
                            showToolsSheet = false
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            if (roomMode == "video") "Switch to Voice Lounge" else "Switch to Video Cinema",
                            color = RoyalTextPrimary
                        )
                    }

                    Button(
                        onClick = {
                            showToolsSheet = false
                            showSettingsDialog = true
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = RoyalGold, contentColor = Color.Black),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Room Settings", fontWeight = FontWeight.Bold)
                    }
                }
                Spacer(modifier = Modifier.height(16.dp))
            }
        }
    }

    if (showSettingsDialog) {
        RoomSettingsDialog(
            initialName = roomName,
            initialAnnouncement = announcement,
            initialMode = roomMode,
            initialSeats = maxSeats,
            onDismiss = { showSettingsDialog = false },
            onSave = { newName, newAnn, newMode, newSeats ->
                scope.launch {
                    apiClient.updateRoomSettings(token, room.id, newName, newAnn, newMode, newSeats)
                        .onSuccess { showSettingsDialog = false }
                }
            }
        )
    }

    if (showGalleryDialog) {
        RoomGalleryDialog(
            roomId = room.id,
            token = token,
            isOwner = isRoomOwnerOrAdmin,
            apiClient = apiClient,
            onUserUpdated = onUserUpdated,
            onDismiss = { showGalleryDialog = false }
        )
    }
}

@OptIn(UnstableApi::class)
@Composable
private fun GiftCelebrationOverlay(
    event: GiftCelebrationEvent,
    resolveUrl: (String?) -> String?,
    onClose: () -> Unit
) {
    val context = LocalContext.current
    val videoUrl = resolveUrl(event.gift.videoUrl)
    val safeVideoUrl = videoUrl.orEmpty()

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = if (event.gift.mediaType == "video" && safeVideoUrl.isNotBlank()) 0.72f else 0.4f))
    ) {
        if (event.gift.mediaType == "video" && safeVideoUrl.isNotBlank()) {
            val exoPlayer = remember(safeVideoUrl) {
                ExoPlayer.Builder(context).build().apply {
                    setMediaItem(MediaItem.fromUri(safeVideoUrl))
                    repeatMode = Player.REPEAT_MODE_ONE
                    prepare()
                    playWhenReady = true
                }
            }
            DisposableEffect(exoPlayer) {
                onDispose { exoPlayer.release() }
            }
            AndroidView(
                factory = { ctx ->
                    PlayerView(ctx).apply {
                        useController = false
                        player = exoPlayer
                    }
                },
                modifier = Modifier.fillMaxSize()
            )
        }

        Column(
            modifier = Modifier
                .align(Alignment.TopCenter)
                .padding(top = 64.dp, start = 20.dp, end = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Surface(
                color = RoyalSurface.copy(alpha = 0.88f),
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.dp, RoyalGold)
            ) {
                Column(
                    modifier = Modifier.padding(horizontal = 18.dp, vertical = 10.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        "${event.gift.emoji} ${event.gift.name} ×${event.quantity}",
                        color = RoyalGoldBright,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 16.sp
                    )
                    Text(
                        "${event.senderName} -> ${event.receiverName} • Combo ×${event.comboCount}",
                        color = RoyalTextPrimary,
                        fontSize = 12.sp
                    )
                }
            }
        }

        IconButton(
            onClick = onClose,
            modifier = Modifier
                .align(Alignment.TopEnd)
                .padding(top = 18.dp, end = 12.dp)
                .clip(CircleShape)
                .background(Color.Black.copy(alpha = 0.55f))
        ) {
            Icon(Icons.Rounded.Close, contentDescription = "Dismiss Effect", tint = Color.White)
        }
    }
}

@Composable
private fun LuckyBackupOrb(event: LuckyBackupEvent) {
    Box(
        modifier = Modifier
            .size(104.dp)
            .clip(CircleShape)
            .background(
                Brush.radialGradient(
                    colors = listOf(
                        Color(0x66F3CF65),
                        Color(0x387C3AED),
                        Color(0x2209080D)
                    )
                )
            )
            .border(1.5.dp, RoyalGoldBright.copy(alpha = 0.85f), CircleShape),
        contentAlignment = Alignment.Center
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Icon(
                Icons.Rounded.WorkspacePremium,
                contentDescription = "Lucky Backup",
                tint = RoyalGoldBright,
                modifier = Modifier.size(20.dp)
            )
            Text(
                "+${NumberFormat.getInstance(Locale.US).format(event.coinsRecovered)}",
                color = Color.White,
                fontWeight = FontWeight.ExtraBold,
                fontSize = 13.sp
            )
            Text(
                "LUCKY",
                color = RoyalGoldBright,
                fontWeight = FontWeight.Bold,
                fontSize = 9.sp,
                letterSpacing = 1.sp
            )
        }
    }
}

@Composable
private fun RoomSettingsDialog(
    initialName: String,
    initialAnnouncement: String,
    initialMode: String,
    initialSeats: Int,
    onDismiss: () -> Unit,
    onSave: (name: String, announcement: String, mode: String, seats: Int) -> Unit
) {
    var name by remember { mutableStateOf(initialName) }
    var ann by remember { mutableStateOf(initialAnnouncement) }
    var mode by remember { mutableStateOf(initialMode) }
    var seats by remember { mutableIntStateOf(initialSeats) }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = RoyalSurface,
        title = { Text("Room Settings", color = RoyalGoldBright, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Room Name") })
                OutlinedTextField(value = ann, onValueChange = { ann = it }, label = { Text("Announcement") })
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(8, 9, 12).forEach { count ->
                        FilterChip(
                            selected = seats == count,
                            onClick = { seats = count },
                            label = { Text("$count Mics") }
                        )
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onSave(name, ann, mode, seats) },
                colors = ButtonDefaults.buttonColors(containerColor = RoyalGold, contentColor = Color.Black)
            ) {
                Text("Save")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel", color = RoyalTextMuted)
            }
        }
    )
}

@Composable
private fun RoomGalleryDialog(
    roomId: String,
    token: String,
    isOwner: Boolean,
    apiClient: RoyalJuttApiClient,
    onUserUpdated: (UserProfile) -> Unit,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var galleries by remember { mutableStateOf<List<RoomGalleryTier>>(emptyList()) }
    var targetGalleryId by remember { mutableStateOf<String?>(null) }
    var galleryError by remember { mutableStateOf<String?>(null) }

    val multiMediaPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickMultipleVisualMedia(maxItems = 10)
    ) { uris: List<Uri> ->
        val gid = targetGalleryId ?: return@rememberLauncherForActivityResult
        if (uris.isEmpty()) return@rememberLauncherForActivityResult
        scope.launch {
            uris.forEach { uri ->
                val mime = context.contentResolver.getType(uri) ?: "image/jpeg"
                val cursor = context.contentResolver.query(uri, null, null, null, null)
                val fn = cursor?.use { c ->
                    val idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (c.moveToFirst() && idx >= 0) c.getString(idx) else null
                } ?: "gallery_item.jpg"
                apiClient.uploadGalleryMedia(context, token, roomId, gid, uri, fn, mime)
                    .onSuccess { galleries = it }
                    .onFailure { galleryError = it.message }
            }
        }
    }

    LaunchedEffect(roomId) {
        apiClient.getRoomGalleries(token, roomId).onSuccess { galleries = it }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = RoyalSurface,
        title = { Text("Room Owner Galleries", color = RoyalGoldBright, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                if (!galleryError.isNullOrBlank()) {
                    Text(galleryError!!, color = Color(0xFFFCA5A5), fontSize = 12.sp)
                }
                if (isOwner && galleries.isEmpty()) {
                    Button(
                        onClick = {
                            scope.launch {
                                apiClient.createOrUpdateRoomGallery(token, roomId, "VIP Gallery", "vip", 500)
                                    .onSuccess { galleries = it }
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = RoyalGold, contentColor = Color.Black)
                    ) {
                        Text("Create VIP Gallery")
                    }
                }
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.height(300.dp)
                ) {
                    items(galleries, key = { it.id }) { gal ->
                        Surface(
                            color = RoyalSurfaceElevated,
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.dp, RoyalBorder),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        "${gal.title} (${gal.galleryType.uppercase()})",
                                        color = RoyalGoldBright,
                                        fontWeight = FontWeight.Bold
                                    )
                                    if (!gal.isUnlocked && !isOwner) {
                                        Button(
                                            onClick = {
                                                scope.launch {
                                                    apiClient.purchaseGallery(token, gal.id)
                                                        .onSuccess { user ->
                                                            user?.let(onUserUpdated)
                                                            apiClient.getRoomGalleries(token, roomId)
                                                                .onSuccess { galleries = it }
                                                        }
                                                        .onFailure { galleryError = it.message }
                                                }
                                            },
                                            colors = ButtonDefaults.buttonColors(containerColor = RoyalGold, contentColor = Color.Black)
                                        ) {
                                            Text("Unlock ${gal.coinPrice}", fontSize = 11.sp)
                                        }
                                    }
                                }
                                if (isOwner) {
                                    OutlinedButton(onClick = {
                                        targetGalleryId = gal.id
                                        multiMediaPicker.launch(
                                            PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageAndVideo)
                                        )
                                    }) {
                                        Text("Upload Photos/Videos from Phone", color = RoyalTextPrimary, fontSize = 12.sp)
                                    }
                                }
                                if (gal.isUnlocked || isOwner) {
                                    gal.items.take(4).forEach { media ->
                                        if (media.mediaType == "image") {
                                            AsyncImage(
                                                model = apiClient.resolveMediaUrl(media.mediaUrl),
                                                contentDescription = media.filename ?: "Gallery photo",
                                                contentScale = ContentScale.Crop,
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .aspectRatio(1.6f)
                                                    .clip(RoundedCornerShape(10.dp))
                                            )
                                        } else {
                                            Text(
                                                "🎬 Video: ${media.filename ?: "Clip"}",
                                                color = RoyalTextPrimary,
                                                fontSize = 12.sp
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) {
                Text("Close", color = RoyalGold)
            }
        }
    )
}
