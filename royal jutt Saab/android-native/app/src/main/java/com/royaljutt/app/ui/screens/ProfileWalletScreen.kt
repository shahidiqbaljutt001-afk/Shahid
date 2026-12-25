package com.royaljutt.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.royaljutt.app.BuildConfig
import com.royaljutt.app.data.model.UserProfile
import com.royaljutt.app.data.model.WalletSummaryResponse
import com.royaljutt.app.data.remote.RoyalJuttApiClient
import com.royaljutt.app.data.remote.FirebaseInboxWalletRepository
import com.royaljutt.app.ui.theme.RoyalBorder
import com.royaljutt.app.ui.theme.RoyalDanger
import com.royaljutt.app.ui.theme.RoyalEmerald
import com.royaljutt.app.ui.theme.RoyalGold
import com.royaljutt.app.ui.theme.RoyalGoldBright
import com.royaljutt.app.ui.theme.RoyalObsidian
import com.royaljutt.app.ui.theme.RoyalPurple
import com.royaljutt.app.ui.theme.RoyalSurface
import com.royaljutt.app.ui.theme.RoyalSurfaceElevated
import com.royaljutt.app.ui.theme.RoyalTextMuted
import com.royaljutt.app.ui.theme.RoyalTextPrimary
import kotlinx.coroutines.launch
import kotlinx.coroutines.flow.catch
import java.text.NumberFormat
import java.util.Locale

@Composable
fun ProfileWalletScreen(
    currentUser: UserProfile,
    apiClient: RoyalJuttApiClient,
    repository: FirebaseInboxWalletRepository,
    onUserUpdated: (UserProfile) -> Unit,
    onLogout: () -> Unit,
    onAccountDeleted: () -> Unit
) {
    val scope = rememberCoroutineScope()
    var wallet by remember { mutableStateOf<WalletSummaryResponse?>(null) }
    var exchangeAmount by remember { mutableStateOf("1000") }
    var statusMessage by remember { mutableStateOf<String?>(null) }
    var showDeleteDialog by remember { mutableStateOf(false) }
    var deletePassword by remember { mutableStateOf("") }
    var username by remember(currentUser.id) { mutableStateOf(currentUser.username) }
    var displayName by remember(currentUser.id) { mutableStateOf(currentUser.displayName) }
    var bio by remember(currentUser.id) { mutableStateOf(currentUser.bio) }
    var avatarUrl by remember(currentUser.id) { mutableStateOf(currentUser.avatarUrl) }
    var savingProfile by remember { mutableStateOf(false) }
    val latestUser by rememberUpdatedState(currentUser)
    val nf = remember { NumberFormat.getInstance(Locale.US) }

    LaunchedEffect(repository, currentUser.id) {
        repository.observeWallet(currentUser)
            .catch { statusMessage = it.message ?: "Unable to load your Firebase wallet." }
            .collect { currentWallet ->
                wallet = currentWallet
                onUserUpdated(
                    latestUser.copy(
                        coins = currentWallet.ownCoins,
                        exchangeCoins = currentWallet.exchangeCoins,
                        lastDailyBonusAt = currentWallet.lastDailyBonusAt
                    )
                )
            }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(RoyalObsidian)
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Surface(
            color = RoyalSurface,
            shape = RoundedCornerShape(22.dp),
            border = BorderStroke(1.dp, RoyalBorder),
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier.padding(16.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                AsyncImage(
                    model = apiClient.resolveMediaUrl(currentUser.avatarUrl),
                    contentDescription = currentUser.displayName,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .size(66.dp)
                        .clip(CircleShape)
                        .background(RoyalSurfaceElevated)
                )
                Spacer(modifier = Modifier.width(14.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        currentUser.displayName,
                        color = RoyalTextPrimary,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 19.sp
                    )
                    Text(
                        "@${currentUser.username} • ${if (currentUser.hasOwnerAccess(BuildConfig.OWNER_EMAIL)) "OWNER" else currentUser.role.uppercase()}",
                        color = RoyalGoldBright,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                    Spacer(modifier = Modifier.height(6.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        LevelPill("ID Lv.${currentUser.idLevel}", RoyalPurple)
                        LevelPill("Gift Lv.${currentUser.giftingLevel}", RoyalGold)
                        LevelPill("Game Lv.${currentUser.gameLevel}", RoyalEmerald)
                    }
                }
            }
        }

        if (!statusMessage.isNullOrBlank()) {
            Surface(
                color = RoyalGold.copy(alpha = 0.14f),
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.dp, RoyalBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    statusMessage!!,
                    color = RoyalGoldBright,
                    fontSize = 13.sp,
                    modifier = Modifier.padding(12.dp)
                )
            }
        }

        // Dual Coin Wallet
        Surface(
            color = RoyalSurface,
            shape = RoundedCornerShape(22.dp),
            border = BorderStroke(1.dp, RoyalBorder),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.AccountBalanceWallet, contentDescription = null, tint = RoyalGold)
                    Spacer(modifier = Modifier.width(8.dp))
                    Text("Royal Dual Wallet", color = RoyalGoldBright, fontWeight = FontWeight.Bold, fontSize = 17.sp)
                }

                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(16.dp))
                            .background(Brush.linearGradient(listOf(Color(0xFF2B200B), RoyalSurfaceElevated)))
                            .padding(14.dp)
                    ) {
                        Column {
                            Text("Own Coins", color = RoyalTextMuted, fontSize = 12.sp)
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                nf.format(wallet?.ownCoins ?: currentUser.effectiveOwnCoins),
                                color = RoyalGoldBright,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 20.sp
                            )
                            Text("Gifts & Rooms", color = RoyalTextMuted, fontSize = 11.sp)
                        }
                    }

                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(16.dp))
                            .background(Brush.linearGradient(listOf(Color(0xFF1F1238), RoyalSurfaceElevated)))
                            .padding(14.dp)
                    ) {
                        Column {
                            Text("Exchange Coins", color = RoyalTextMuted, fontSize = 12.sp)
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                nf.format(wallet?.exchangeCoins ?: currentUser.exchangeCoins),
                                color = Color(0xFFD8B4FE),
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 20.sp
                            )
                            Text("Earned from Gifts", color = RoyalTextMuted, fontSize = 11.sp)
                        }
                    }
                }

                if (wallet?.canClaimDaily == true) {
                    Button(
                        onClick = {
                            scope.launch {
                                runCatching { repository.claimDailyBonus(currentUser) }
                                    .onSuccess {
                                        onUserUpdated(it)
                                        statusMessage = "Daily Royal Bonus claimed!"
                                    }
                                    .onFailure { statusMessage = it.message }
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = RoyalEmerald, contentColor = Color.Black),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Claim Daily +${nf.format(wallet?.dailyRewardAmount ?: 0)} Coins", fontWeight = FontWeight.Bold)
                    }
                }

                OutlinedTextField(
                    value = exchangeAmount,
                    onValueChange = { exchangeAmount = it.filter { ch -> ch.isDigit() } },
                    label = { Text("Exchange Coins to Convert -> Own Coins") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                )

                Button(
                    onClick = {
                        val amt = exchangeAmount.toLongOrNull() ?: 0L
                        if (amt <= 0L) return@Button
                        scope.launch {
                            runCatching { repository.exchangeCoins(currentUser, amt) }
                                .onSuccess {
                                    onUserUpdated(it)
                                    statusMessage = "Converted ${nf.format(amt)} Exchange Coins!"
                                }
                                .onFailure { statusMessage = it.message }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = RoyalGold, contentColor = Color.Black),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Rounded.SwapHoriz, contentDescription = null)
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Exchange to Own Coins", fontWeight = FontWeight.Bold)
                }
            }
        }

        // Stats Summary
        Surface(
            color = RoyalSurface,
            shape = RoundedCornerShape(22.dp),
            border = BorderStroke(1.dp, RoyalBorder),
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(16.dp),
                horizontalArrangement = Arrangement.SpaceEvenly
            ) {
                StatBlock("Gifts Sent", nf.format(currentUser.giftsSentValue))
                StatBlock("Gifts Received", nf.format(currentUser.giftsReceivedValue))
                StatBlock("Wins", "${currentUser.wins}")
            }
        }

        Surface(
            color = RoyalSurface,
            shape = RoundedCornerShape(22.dp),
            border = BorderStroke(1.dp, RoyalBorder),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("Profile Details", color = RoyalGoldBright, fontWeight = FontWeight.Bold, fontSize = 17.sp)
                OutlinedTextField(
                    value = username,
                    onValueChange = { username = it },
                    label = { Text("Username") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = displayName,
                    onValueChange = { displayName = it },
                    label = { Text("Display name") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = avatarUrl,
                    onValueChange = { avatarUrl = it },
                    label = { Text("Avatar URL") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = bio,
                    onValueChange = { bio = it },
                    label = { Text("Bio") },
                    modifier = Modifier.fillMaxWidth()
                )
                Button(
                    enabled = !savingProfile,
                    onClick = {
                        scope.launch {
                            savingProfile = true
                            runCatching {
                                repository.updateUserProfile(
                                    currentUser.copy(
                                        username = username,
                                        displayName = displayName,
                                        avatarUrl = avatarUrl,
                                        bio = bio
                                    )
                                )
                            }.onSuccess {
                                onUserUpdated(it)
                                statusMessage = "Profile updated."
                            }.onFailure {
                                statusMessage = it.message
                            }
                            savingProfile = false
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = RoyalGold, contentColor = Color.Black),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(if (savingProfile) "Saving..." else "Save Profile", fontWeight = FontWeight.Bold)
                }
            }
        }

        // Actions
        OutlinedButton(
            onClick = onLogout,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier
                .fillMaxWidth()
                .height(48.dp)
        ) {
            Text("Sign Out", color = RoyalTextPrimary, fontWeight = FontWeight.Bold)
        }

        TextButton(
            onClick = { showDeleteDialog = true },
            modifier = Modifier.fillMaxWidth()
        ) {
            Icon(Icons.Rounded.Delete, contentDescription = null, tint = RoyalDanger, modifier = Modifier.size(18.dp))
            Spacer(modifier = Modifier.width(6.dp))
            Text("Delete Account", color = RoyalDanger)
        }
        Spacer(modifier = Modifier.height(70.dp))
    }

    if (showDeleteDialog) {
        AlertDialog(
            onDismissRequest = { showDeleteDialog = false },
            containerColor = RoyalSurface,
            title = { Text("Delete Account Permanently?", color = RoyalDanger, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "Enter your account password to permanently remove your account.",
                        color = RoyalTextMuted,
                        fontSize = 13.sp
                    )
                    OutlinedTextField(
                        value = deletePassword,
                        onValueChange = { deletePassword = it },
                        label = { Text("Password") },
                        visualTransformation = PasswordVisualTransformation(),
                        singleLine = true
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        scope.launch {
                            runCatching { repository.deleteAccount(deletePassword) }
                                .onSuccess {
                                    showDeleteDialog = false
                                    onAccountDeleted()
                                }
                                .onFailure { statusMessage = it.message }
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = RoyalDanger, contentColor = Color.White)
                ) {
                    Text("Confirm Delete")
                }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteDialog = false }) {
                    Text("Cancel", color = RoyalTextMuted)
                }
            }
        )
    }
}

@Composable
private fun LevelPill(text: String, color: Color) {
    Surface(
        color = color.copy(alpha = 0.22f),
        shape = RoundedCornerShape(8.dp)
    ) {
        Text(
            text = text,
            color = color,
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(horizontal = 7.dp, vertical = 3.dp)
        )
    }
}

@Composable
private fun StatBlock(label: String, value: String) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(value, color = RoyalGoldBright, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
        Text(label, color = RoyalTextMuted, fontSize = 11.sp)
    }
}
