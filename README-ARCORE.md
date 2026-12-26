# Hello AR — Native Android ARCore

This repository now includes a native Android app in `app/`. It uses Google's ARCore through SceneView/Filament, not browser WebXR.

## What it does

- Opens the live AR camera through ARCore.
- Detects real horizontal planes.
- Places the selected GLB character at the exact screen position tapped by the user.
- Uses a persistent ARCore anchor so the character stays in the same real-world position as the phone moves.
- Supports changing characters, repositioning, removing, and playing the existing greeting audio.

## Requirements

- Android 7.0 / API 24 or newer.
- An ARCore-supported Android phone with Google Play Services for AR installed and updated.
- Camera permission.
- Internet access to load the existing character GLBs and greeting audio from the Hello AR website.

## Build

Open the repository in Android Studio (JDK 21, Android SDK 37), sync Gradle, then run the `app` configuration on a physical ARCore-supported phone.

A GitHub Actions workflow also builds a debug APK and uploads it as the `hello-ar-arcore-debug` artifact.

The existing Vite website remains available separately. This native app is the direct ARCore implementation; it is not a WebXR browser wrapper.
