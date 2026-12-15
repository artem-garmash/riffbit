# RiffBit – offline guitar timing trainer
A dependency-free static Progressive Web App. Microphone audio is processed in memory on-device; practice results are stored locally. No account or network API is used by the app.

## Deploy using GitHub Pages
1. Create a GitHub repository (e.g. riffbit) and copy these files into its root, including .nojekyll.
2. Commit/push to the main branch.
3. Repository Settings → Pages → Build and deployment → Deploy from a branch → main / (root) → Save.
4. Open the deployed HTTPS project URL (https://artem-garmash.github.io/riffbit/).
5. In iPhone Safari, use Share → Add to Home Screen; open the installed app online once and wait until it says “Offline ready”. Start practice and allow microphone access. Then test with airplane mode. A permission prompt can appear again in the installed app.
6. Use Export progress periodically. The device/browser can remove website data; the cache and localStorage are not a backup.

Free GitHub Pages requires a public repository; published Pages websites are generally public. Audio and history are not uploaded.
No build or action workflow is needed. All resource URLs are relative, including the service worker and its cache scope, to support project sites below /riffbit/.
To deploy updates, increment the cache version in sw.js, commit and push. The worker activates as soon as the offline files are downloaded. Online launches revalidate the app files. The audio worklet loads from the versioned cache to keep practice startup fast.

## Local development
From this directory run `python3 -m http.server 8000 --bind 127.0.0.1`, then open http://localhost:8000/ in a desktop browser. Microphone access requires a secure context; an arbitrary HTTP LAN address will not work.

## Verification
The prototype's onset detection and progression calculations were tested with synthetic audio and simulated UI state. Real guitar microphone accuracy and installed offline playback on a physical iOS device still need testing.
