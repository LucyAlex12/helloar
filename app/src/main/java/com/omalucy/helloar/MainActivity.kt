package com.omalucy.helloar

import android.Manifest
import android.content.pm.PackageManager
import android.media.MediaPlayer
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.google.ar.core.Anchor
import com.google.ar.core.Frame
import com.google.ar.core.Plane
import io.github.sceneview.ar.ARSceneView
import io.github.sceneview.ar.arcore.createAnchorOrNull
import io.github.sceneview.ar.placementHit
import io.github.sceneview.rememberModelInstance
import io.github.sceneview.rememberOnGestureListener

private data class Character(
    val name: String,
    val modelUrl: String
)

private val characters = listOf(
    Character("Businesswoman", "https://helloar.helloar.workers.dev/models/characters/Business_Female_02.glb"),
    Character("Businessman", "https://helloar.helloar.workers.dev/models/characters/Business_Male_01.glb"),
    Character("Omalucy", "https://helloar.helloar.workers.dev/models/characters/omalucy.glb")
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = android.graphics.Color.TRANSPARENT
        window.navigationBarColor = android.graphics.Color.TRANSPARENT
        setContent {
            MaterialTheme {
                HelloArApp(
                    hasCameraPermission = ContextCompat.checkSelfPermission(
                        this, Manifest.permission.CAMERA
                    ) == PackageManager.PERMISSION_GRANTED
                )
            }
        }
    }
}

@Composable
private fun HelloArApp(hasCameraPermission: Boolean) {
    val context = LocalContext.current
    val screenView = LocalView.current
    var permissionGranted by remember { mutableStateOf(hasCameraPermission) }
    var permissionDenied by remember { mutableStateOf(false) }
    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        permissionGranted = granted
        permissionDenied = !granted
    }
    var selectedCharacter by remember { mutableIntStateOf(0) }
    var status by remember { mutableStateOf("Move your phone slowly to find the floor.") }
    var placedCount by remember { mutableIntStateOf(0) }
    var frame by remember { mutableStateOf<Frame?>(null) }
    val anchors = remember { mutableStateListOf<Anchor>() }
    val mediaPlayer = remember { MediaPlayer() }

    DisposableEffect(Unit) {
        onDispose {
            anchors.forEach { it.detach() }
            anchors.clear()
            runCatching { mediaPlayer.stop() }
            mediaPlayer.release()
        }
    }

    if (!permissionGranted) {
        Box(
            modifier = Modifier.fillMaxSize().background(Color(0xFFF2EFE9)),
            contentAlignment = Alignment.Center
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text("HELLO AR", fontSize = 13.sp, fontWeight = FontWeight.Bold, letterSpacing = 3.sp)
                Spacer(Modifier.height(12.dp))
                Text(
                    if (permissionDenied) "Camera access is needed for AR placement." else "Allow camera access to start ARCore.",
                    color = Color(0xFF5F665C)
                )
                Spacer(Modifier.height(18.dp))
                Button(onClick = { permissionLauncher.launch(Manifest.permission.CAMERA) }) {
                    Text("Enable camera")
                }
            }
        }
        return
    }

    Box(modifier = Modifier.fillMaxSize()) {
        ARSceneView(
            modifier = Modifier.fillMaxSize(),
            planeRenderer = true,
            onSessionUpdated = { _, updatedFrame -> frame = updatedFrame },
            onSessionPaused = { frame = null },
            onSessionFailure = { exception ->
                frame = null
                status = "ARCore could not start: ${exception.message ?: "Check Google Play Services for AR."}"
                anchors.forEach { it.detach() }
                anchors.clear()
            },
            onGestureListener = rememberOnGestureListener(
                onSingleTapConfirmed = { event, tappedNode ->
                    val currentFrame = frame ?: return@rememberOnGestureListener
                    if (tappedNode != null) return@rememberOnGestureListener
                    val hit = placementHit(
                        frame = currentFrame,
                        x = event.x,
                        y = event.y,
                        instantPlacement = false
                    )
                    val anchor = hit?.createAnchorOrNull()
                    if (anchor != null) {
                        anchors.forEach { it.detach() }
                        anchors.clear()
                        anchors.add(anchor)
                        placedCount += 1
                        status = "Placed! Your character is standing in your space."
                    } else {
                        status = "No floor found at that spot yet. Move the phone slowly, then tap the floor again."
                    }
                }
            )
        ) {
            // Real 3D cursor: it appears only when ARCore finds a horizontal floor.
            HitResultNode(
                xPx = screenView.width / 2f,
                yPx = screenView.height / 2f,
                planeTypes = setOf(Plane.Type.HORIZONTAL_UPWARD_FACING),
                point = false,
                depthPoint = false
            ) {
                SphereNode(radius = 0.025f)
            }
            anchors.forEach { anchor ->
                key(anchor) {
                    AnchorNode(anchor = anchor) {
                        val character = characters[selectedCharacter]
                        rememberModelInstance(modelLoader, character.modelUrl)?.let { instance ->
                            ModelNode(
                                modelInstance = instance,
                                scaleToUnits = 1.68f,
                                autoAnimate = true
                            )
                        }
                    }
                }
            }
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .align(Alignment.TopCenter)
                .statusBarsPadding()
                .padding(horizontal = 18.dp, vertical = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Surface(
                color = Color(0xDD202820),
                shape = RoundedCornerShape(18.dp)
            ) {
                Column(
                    modifier = Modifier.padding(horizontal = 18.dp, vertical = 12.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text("HELLO AR", color = Color(0xFFC4EF85), fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 2.sp)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        if (anchors.isEmpty()) "Tap the floor where you want them to stand" else status,
                        color = Color.White,
                        fontSize = 12.sp
                    )
                }
            }
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(9.dp)
        ) {
            Surface(color = Color(0xEFFFFFFF), shape = RoundedCornerShape(20.dp)) {
                Column(Modifier.padding(12.dp)) {
                    Text("Choose who joins you", color = Color(0xFF202820), fontWeight = FontWeight.SemiBold)
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(7.dp)
                    ) {
                        characters.forEachIndexed { index, character ->
                            Button(
                                onClick = {
                                    selectedCharacter = index
                                    status = "Selected ${character.name}. Tap the floor to place them."
                                },
                                modifier = Modifier.weight(1f),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = if (selectedCharacter == index) Color(0xFF273329) else Color(0xFFE7EADF),
                                    contentColor = if (selectedCharacter == index) Color.White else Color(0xFF273329)
                                ),
                                shape = RoundedCornerShape(13.dp)
                            ) {
                                Text(character.name, fontSize = 10.sp, maxLines = 1)
                            }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        Button(
                            onClick = {
                                anchors.forEach { it.detach() }
                                anchors.clear()
                                status = "Choose a spot and tap the floor to place your character."
                            },
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFE7EADF), contentColor = Color(0xFF273329))
                        ) { Text("Reposition") }
                        Button(
                            onClick = {
                                anchors.forEach { it.detach() }
                                anchors.clear()
                                status = "Character removed. Tap the floor to place them again."
                            },
                            modifier = Modifier.weight(1f),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFE7EADF), contentColor = Color(0xFF273329))
                        ) { Text("Remove") }
                        Button(
                            onClick = {
                                runCatching {
                                    mediaPlayer.reset()
                                    mediaPlayer.setDataSource("https://helloar.helloar.workers.dev/audio/greeting.mp3")
                                    mediaPlayer.setOnPreparedListener { player -> player.start() }
                                    mediaPlayer.prepareAsync()
                                }.onFailure {
                                    status = "Could not play the greeting. Check your internet connection."
                                }
                            },
                            modifier = Modifier.weight(1f)
                        ) { Text("Say hello") }
                    }
                }
            }
            Text(
                status,
                modifier = Modifier.align(Alignment.CenterHorizontally),
                color = Color.White,
                fontSize = 11.sp
            )
        }
    }
}
