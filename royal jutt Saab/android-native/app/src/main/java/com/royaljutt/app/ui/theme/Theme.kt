package com.royaljutt.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

val RoyalObsidian = Color(0xFF09080D)
val RoyalSurface = Color(0xFF130F1F)
val RoyalSurfaceElevated = Color(0xFF1E1730)
val RoyalGold = Color(0xFFD4AF37)
val RoyalGoldBright = Color(0xFFF3CF65)
val RoyalPurple = Color(0xFF7C3AED)
val RoyalPurpleLight = Color(0xFFA855F7)
val RoyalPink = Color(0xFFEC4899)
val RoyalEmerald = Color(0xFF10B981)
val RoyalDanger = Color(0xFFEF4444)
val RoyalTextPrimary = Color(0xFFF8FAFC)
val RoyalTextMuted = Color(0xFFA1A1AA)
val RoyalBorder = Color(0x33D4AF37)

private val RoyalDarkColors = darkColorScheme(
    primary = RoyalGold,
    onPrimary = Color(0xFF181102),
    secondary = RoyalPurple,
    onSecondary = Color.White,
    tertiary = RoyalPurpleLight,
    background = RoyalObsidian,
    onBackground = RoyalTextPrimary,
    surface = RoyalSurface,
    onSurface = RoyalTextPrimary,
    surfaceVariant = RoyalSurfaceElevated,
    onSurfaceVariant = RoyalTextMuted,
    error = RoyalDanger,
    outline = RoyalBorder
)

private val RoyalTypography = Typography(
    headlineMedium = TextStyle(
        fontWeight = FontWeight.ExtraBold,
        fontSize = 24.sp,
        letterSpacing = (-0.3).sp
    ),
    titleLarge = TextStyle(
        fontWeight = FontWeight.Bold,
        fontSize = 19.sp
    ),
    titleMedium = TextStyle(
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp
    ),
    bodyMedium = TextStyle(
        fontSize = 14.sp,
        lineHeight = 20.sp
    ),
    labelMedium = TextStyle(
        fontWeight = FontWeight.SemiBold,
        fontSize = 12.sp
    )
)

@Composable
fun RoyalJuttTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = RoyalDarkColors,
        typography = RoyalTypography,
        content = content
    )
}
