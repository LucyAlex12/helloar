# Hello AR

Hello AR is a free-to-use web experience for previewing 3D characters and placing them in a real room using the device's supported AR viewer.

## Web AR implementation

The website uses Google's open-source [model-viewer](https://modelviewer.dev/) web component (Apache 2.0) with the official Google-hosted 4.4.0 browser build. It does not require a paid AR SDK, Snap account, API key, or subscription.

- Android: WebXR or Google Scene Viewer on ARCore-supported devices.
- iPhone/iPad: Apple AR Quick Look (the model-viewer component generates a USDZ from the GLB when Quick Look is launched).
- Unsupported browsers: the interactive 3D preview remains available, with a clear AR availability message.

The AR viewer is configured for floor placement. The exact AR experience depends on the phone, browser, AR services and camera permissions.

## Characters and audio

The character GLBs and greeting recording are served from this repository:

- `/models/characters/Business_Female_02.glb`
- `/models/characters/Business_Male_01.glb`
- `/models/characters/omalucy.glb`
- `/audio/greeting.mp3`

The character models currently have no embedded glTF animation clips. The website's Say hello control plays the supplied greeting recording; it does not claim that a waving animation is embedded in the GLBs.

## Local development

Requirements: Node.js 22+ and npm.

```bash
npm ci
npm run dev
```

Create a production build:

```bash
npm run build
npm run preview
```

## Device testing

For Android, use Chrome on an ARCore-supported device with Google Play Services for AR installed and updated. For iPhone, use Safari and allow camera/AR handoff. Test on physical devices: desktop browser automation can verify the website, model loading, controls and AR configuration, but cannot certify real-world floor tracking.

## Native Android experiment

The `app/` directory also contains an independent native ARCore Android project described in [README-ARCORE.md](README-ARCORE.md). It is separate from the web Model Viewer experience.
