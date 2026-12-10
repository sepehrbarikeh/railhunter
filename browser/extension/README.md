# RailHunter Raja Handoff extension

This extension imports the Raja cookies and localStorage for the selected target into the user's own Chrome, then opens that target's Raja payment page. It never selects a bank or submits payment. The handoff remains reusable until the reservation's server-enforced ten-minute expiry.

## Install on a user's computer

A website running on a VPS cannot silently install a Chrome extension. Each user must install it once in their own Chrome.

### Development / private deployment
1. Set `http://localhost:3000/*` / `http://127.0.0.1:3000/*` in `manifest.json` to the exact RailHunter frontend origin. For production, add the real origin in **both** `host_permissions` and `content_scripts.matches` (for example `https://railhunter.example.com/*`). Do not add broad `<all_urls>` permissions.
2. Zip the `extension` folder or provide it as a download from the authenticated RailHunter site.
3. In Chrome open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the extracted `extension` folder. This is a one-time install/update step.

### Public distribution
Publish the extension to the Chrome Web Store (it can be unlisted) and link users to the store listing from RailHunter. Updates are then delivered by Chrome. A normal website cannot bypass Chrome's installation consent/security controls.

## Important
- The extension has access to Raja cookies and therefore must be distributed only over HTTPS and kept under version control with reviewed source.
- Use only the user's actual RailHunter origin in the manifest. The API must be same-origin/proxied and authenticated with the user's normal session.
- Never log or expose the `storage_state` payload.
