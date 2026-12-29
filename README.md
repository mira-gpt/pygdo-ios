# pygdo-ios

Mira’s iPhone web client uses the PyGDO Android bridge. It needs no Apple account.
All four switches start off: Mic for foreground dictation, Auto Send for final
transcripts, Radio for the audio stream, and Read Replies for spoken responses.

Choose Device, Deutsch or English in the header for both dictation and spoken
replies. This preference stays on the device. Changing it stops current playback
of spoken replies and cancels pending auto-send, keeping the draft. If the mic
is on it restarts in the chosen language. Where supported, provisional words
appear above the draft and are never sent.

Serve only index.html, style.css, app.js and app.webmanifest in one directory on a trusted isolated HTTPS origin. Forward /android.signup.html, /android.bridge.html and /video.stream_asset.html to the intended GDO instance on that origin, preserving Authorization for the Android endpoints. Do not log credentials. Avoid unrelated scripts on that origin: localStorage holds a long-lived device token. Set frame-ancestors 'none' via the HTTP CSP header.

In Safari add to Home Screen, launch there and then tap Connect (creates a new device account, not an Apple account). Clearing site data loses the credential but does not revoke it. Use a disposable test identity. Messages go to the server; speech recognition may use an online service. No background listening. If recognition is unavailable use keyboard dictation. Hold Auto send for 600 ms to send manually. Auto send only triggers on finalized voice input and includes existing draft text. Editing cancels the timer.

Run python3 check_web.py with Python Playwright and Chromium for the isolated mock test. Before release check actual iPhone Safari and standalone mode for microphone consent, end-of-speech timing, synthesized audio, radio HLS, interruptions and screen locking. ios may restrict concurrent audio or ignore volume changes. No full Android settings, persistent history or existing-account linking in this pilot.
