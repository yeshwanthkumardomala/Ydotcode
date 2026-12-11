# GitHub Pages deployment

1. Repo → Settings → Pages → **Source: GitHub Actions** (one-time).
2. Push to `main` (or run the "Deploy to GitHub Pages" workflow). It runs tests, builds, and publishes `dist/`.
3. Open `https://<user>.github.io/<repo>/` on the phone (HTTPS, so the camera works). Chrome/Brave → menu → *Install app* / *Add to Home screen*.

The build uses `base: './'`, so it works under the repository sub-path. Pages hosting is public: the app code is visible to anyone who opens it, regardless of the licence notice.
No backend: the Registry is per-browser. A shared registry would need a real server (future work).
