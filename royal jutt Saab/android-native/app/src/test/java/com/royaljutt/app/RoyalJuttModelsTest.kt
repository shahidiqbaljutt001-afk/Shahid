package com.royaljutt.app

import com.royaljutt.app.data.model.GiftItem
import com.royaljutt.app.data.model.RoomSummary
import com.royaljutt.app.data.model.UserProfile
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RoyalJuttModelsTest {
    private val json = Json { ignoreUnknownKeys = true }
    private val ownerEmail = "saabj7791@gmail.com"

    @Test
    fun ownerPermissionsGrantGiftAndAdminControl() {
        val owner = UserProfile(
            id = "u_owner",
            username = "royalowner",
            displayName = "ROYAL JUTT Owner",
            email = "SAABJ7791@gmail.com",
            role = "user",
            isOwner = true
        )
        assertTrue(owner.hasOwnerAccess(ownerEmail))
        assertTrue(owner.hasGiftControlAccess)
        assertTrue(owner.hasAdminControlAccess)
    }

    @Test
    fun regularUserCannotModifyCloudGiftsWithoutPermission() {
        val member = UserProfile(
            id = "u_member",
            username = "guest1",
            displayName = "Guest User",
            email = "guest@example.com",
            role = "user",
            canManageGifts = false,
            permissions = emptyList()
        )
        assertFalse(member.hasOwnerAccess(ownerEmail))
        assertFalse(member.hasGiftControlAccess)
        assertFalse(member.hasAdminControlAccess)
    }

    @Test
    fun authorizedGiftAdminCanManageGifts() {
        val giftAdmin = UserProfile(
            id = "u_gift_admin",
            username = "giftmod",
            displayName = "Gift Mod",
            email = "mod@example.com",
            role = "admin",
            permissions = listOf("manage_games_gifts")
        )
        assertFalse(giftAdmin.hasOwnerAccess(ownerEmail))
        assertTrue(giftAdmin.hasGiftControlAccess)
    }

    @Test
    fun giftAndRoomSerializationMatchesBackendPayload() {
        val rawRoom = """
            {"id":"r1","roomNumber":"10251974","name":"Royal Lounge","hostId":"u1","hostName":"King","hostAvatarUrl":"/api/avatars/a.jpg","resolvedHostAvatar":"/api/avatars/a.jpg","maxSeats":9,"roomLevel":4}
        """.trimIndent()
        val room = json.decodeFromString<RoomSummary>(rawRoom)
        assertEquals("10251974", room.roomNumber)
        assertEquals("/api/avatars/a.jpg", room.resolvedHostAvatar)

        val rawGift = """
            {"id":"g1","name":"Royal Falcon","category":"exclusive","cost":50000,"mediaType":"video","videoUrl":"/api/gift-media/falcon.mp4","enabled":true}
        """.trimIndent()
        val gift = json.decodeFromString<GiftItem>(rawGift)
        assertEquals("video", gift.mediaType)
        assertEquals(50000L, gift.cost)
    }
}
