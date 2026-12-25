package com.royaljutt.app.ui.screens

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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.Group
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.WorkspacePremium
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.royaljutt.app.data.model.RankingEntry
import com.royaljutt.app.data.model.RankingsResponse
import com.royaljutt.app.data.model.RoomSummary
import com.royaljutt.app.data.model.UserProfile
import com.royaljutt.app.ui.theme.RoyalBorder
import com.royaljutt.app.ui.theme.RoyalGold
import com.royaljutt.app.ui.theme.RoyalGoldBright
import com.royaljutt.app.ui.theme.RoyalObsidian
import com.royaljutt.app.ui.theme.RoyalPurple
import com.royaljutt.app.ui.theme.RoyalSurface
import com.royaljutt.app.ui.theme.RoyalSurfaceElevated
import com.royaljutt.app.ui.theme.RoyalTextMuted
import com.royaljutt.app.ui.theme.RoyalTextPrimary
import java.text.NumberFormat
import java.util.Locale

@Composable
fun LobbyScreen(
    currentUser: UserProfile,
    rooms: List<RoomSummary>,
    rankings: RankingsResponse,
    isLoading: Boolean,
    resolveUrl: (String?) -> String?,
    onRefresh: (query: String) -> Unit,
    onJoinRoom: (RoomSummary) -> Unit,
    onCreateRoom: (name: String, topic: String, category: String, mode: String, seats: Int) -> Unit
) {
    var searchQuery by remember { mutableStateOf("") }
    var selectedCategory by remember { mutableStateOf("All") }
    var showCreateDialog by remember { mutableStateOf(false) }
    var showRankings by remember { mutableStateOf(false) }

    val categories = listOf("All", "Chill", "Music", "Gaming", "VIP Lounge", "Royal")
    val filteredRooms = remember(rooms, selectedCategory) {
        if (selectedCategory == "All") rooms
        else rooms.filter { it.category.equals(selectedCategory, ignoreCase = true) }
    }

    Scaffold(
        containerColor = RoyalObsidian,
        floatingActionButton = {
            FloatingActionButton(
                onClick = { showCreateDialog = true },
                containerColor = RoyalGold,
                contentColor = Color.Black
            ) {
                Icon(Icons.Rounded.Add, contentDescription = "Create Room")
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp)
        ) {
            Spacer(modifier = Modifier.height(10.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        modifier = Modifier
                            .size(38.dp)
                            .clip(CircleShape)
                            .background(Brush.linearGradient(listOf(RoyalGoldBright, RoyalPurple))),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            Icons.Rounded.WorkspacePremium,
                            contentDescription = null,
                            tint = Color.Black,
                            modifier = Modifier.size(22.dp)
                        )
                    }
                    Spacer(modifier = Modifier.width(10.dp))
                    Column {
                        Text(
                            "ROYAL JUTT",
                            color = RoyalGoldBright,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 18.sp
                        )
                        Text(
                            "Coins: ${NumberFormat.getInstance(Locale.US).format(currentUser.effectiveOwnCoins)}",
                            color = RoyalTextMuted,
                            fontSize = 12.sp
                        )
                    }
                }
                Row {
                    IconButton(onClick = { showRankings = !showRankings }) {
                        Icon(
                            Icons.Rounded.EmojiEvents,
                            contentDescription = "Rankings",
                            tint = if (showRankings) RoyalGoldBright else RoyalTextMuted
                        )
                    }
                    IconButton(onClick = { onRefresh(searchQuery) }) {
                        Icon(Icons.Rounded.Refresh, contentDescription = "Refresh", tint = RoyalGold)
                    }
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            OutlinedTextField(
                value = searchQuery,
                onValueChange = {
                    searchQuery = it
                    onRefresh(it)
                },
                leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                placeholder = { Text("Search Room Name or Room ID...") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            Spacer(modifier = Modifier.height(10.dp))

            if (showRankings) {
                RankingsPanel(
                    rankings = rankings,
                    resolveUrl = resolveUrl,
                    onBack = { showRankings = false }
                )
            } else {
                LazyRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    contentPadding = PaddingValues(vertical = 4.dp)
                ) {
                    items(categories) { cat ->
                        FilterChip(
                            selected = selectedCategory == cat,
                            onClick = { selectedCategory = cat },
                            label = { Text(cat) }
                        )
                    }
                }

                Spacer(modifier = Modifier.height(8.dp))

                if (isLoading && filteredRooms.isEmpty()) {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = RoyalGold)
                    }
                } else if (filteredRooms.isEmpty()) {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        Text(
                            "No live rooms found right now. Tap + to launch yours.",
                            color = RoyalTextMuted
                        )
                    }
                } else {
                    LazyColumn(
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                        contentPadding = PaddingValues(bottom = 90.dp)
                    ) {
                        items(filteredRooms, key = { it.id }) { room ->
                            RoomCard(
                                room = room,
                                resolveUrl = resolveUrl,
                                onClick = { onJoinRoom(room) }
                            )
                        }
                    }
                }
            }
        }
    }

    if (showCreateDialog) {
        CreateRoomDialog(
            onDismiss = { showCreateDialog = false },
            onConfirm = { name, topic, category, mode, seats ->
                showCreateDialog = false
                onCreateRoom(name, topic, category, mode, seats)
            }
        )
    }
}

@Composable
private fun RoomCard(
    room: RoomSummary,
    resolveUrl: (String?) -> String?,
    onClick: () -> Unit
) {
    Surface(
        color = RoyalSurface,
        shape = RoundedCornerShape(20.dp),
        border = BorderStroke(1.dp, RoyalBorder),
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            val cover = resolveUrl(room.coverUrl ?: room.resolvedHostAvatar)
            Box(
                modifier = Modifier
                    .size(64.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(RoyalSurfaceElevated),
                contentAlignment = Alignment.Center
            ) {
                if (!cover.isNullOrBlank()) {
                    AsyncImage(
                        model = cover,
                        contentDescription = room.name,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                } else {
                    Icon(Icons.Rounded.WorkspacePremium, contentDescription = null, tint = RoyalGold)
                }
            }
            Spacer(modifier = Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = room.name,
                    color = RoyalTextPrimary,
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = "ID: ${room.roomNumber ?: room.id.take(8)} • Host: ${room.hostName}",
                    color = RoyalTextMuted,
                    fontSize = 12.sp,
                    maxLines = 1
                )
                Spacer(modifier = Modifier.height(6.dp))
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Surface(
                        color = RoyalPurple.copy(alpha = 0.25f),
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Text(
                            text = if (room.roomMode == "video") "Video • Lv.${room.roomLevel}" else "${room.category} • Lv.${room.roomLevel}",
                            color = RoyalGoldBright,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                        )
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            Icons.Rounded.Group,
                            contentDescription = null,
                            tint = RoyalTextMuted,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(3.dp))
                        Text(
                            "${room.memberCount}",
                            color = RoyalTextMuted,
                            fontSize = 12.sp
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun RankingsPanel(
    rankings: RankingsResponse,
    resolveUrl: (String?) -> String?,
    onBack: () -> Unit
) {
    var tab by remember { mutableStateOf(0) }
    val items: List<RankingEntry> = when (tab) {
        0 -> rankings.byCoins
        1 -> rankings.byGifts
        else -> rankings.byWins
    }

    Column(modifier = Modifier.fillMaxSize()) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Royal Leaderboards", color = RoyalGoldBright, fontWeight = FontWeight.Bold, fontSize = 17.sp)
            TextButton(onClick = onBack) {
                Text("Back to Rooms", color = RoyalGold)
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("Top Rich", "Top Charms", "Top Wins").forEachIndexed { idx, label ->
                FilterChip(
                    selected = tab == idx,
                    onClick = { tab = idx },
                    label = { Text(label) }
                )
            }
        }
        Spacer(modifier = Modifier.height(8.dp))
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(items.size) { index ->
                val entry = items[index]
                val score = when (tab) {
                    0 -> "${NumberFormat.getInstance(Locale.US).format(entry.coins)} coins"
                    1 -> "${NumberFormat.getInstance(Locale.US).format(entry.giftsReceivedValue)} charm"
                    else -> "${entry.wins} wins"
                }
                Surface(
                    color = RoyalSurface,
                    shape = RoundedCornerShape(14.dp),
                    border = BorderStroke(1.dp, RoyalBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            "#${index + 1}",
                            color = if (index < 3) RoyalGoldBright else RoyalTextMuted,
                            fontWeight = FontWeight.ExtraBold,
                            modifier = Modifier.width(34.dp)
                        )
                        AsyncImage(
                            model = resolveUrl(entry.avatarUrl),
                            contentDescription = entry.displayName,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .size(40.dp)
                                .clip(CircleShape)
                                .background(RoyalSurfaceElevated)
                        )
                        Spacer(modifier = Modifier.width(10.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(entry.displayName, color = RoyalTextPrimary, fontWeight = FontWeight.Bold)
                            Text("ID Lv.${entry.idLevel}", color = RoyalTextMuted, fontSize = 11.sp)
                        }
                        Text(score, color = RoyalGoldBright, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    }
                }
            }
        }
    }
}

@Composable
private fun CreateRoomDialog(
    onDismiss: () -> Unit,
    onConfirm: (name: String, topic: String, category: String, mode: String, seats: Int) -> Unit
) {
    var name by remember { mutableStateOf("") }
    var topic by remember { mutableStateOf("Royal voice chat & music") }
    var mode by remember { mutableStateOf("voice") }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = RoyalSurface,
        title = { Text("Launch New Room", color = RoyalGoldBright, fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Room Name") },
                    singleLine = true
                )
                OutlinedTextField(
                    value = topic,
                    onValueChange = { topic = it },
                    label = { Text("Room Topic") },
                    singleLine = true
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = mode == "voice",
                        onClick = { mode = "voice" },
                        label = { Text("Voice Lounge") }
                    )
                    FilterChip(
                        selected = mode == "video",
                        onClick = { mode = "video" },
                        label = { Text("Video Cinema") }
                    )
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onConfirm(name, topic, "Chill", mode, 9) },
                enabled = name.trim().length >= 2,
                colors = ButtonDefaults.buttonColors(containerColor = RoyalGold, contentColor = Color.Black)
            ) {
                Text("Go Live")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel", color = RoyalTextMuted)
            }
        }
    )
}
