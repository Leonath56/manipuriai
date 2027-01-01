# Manipuri AI Read Aloud

Keep this worker separate from the frontend. Copy server.mjs into ~/manipuri-voice alongside engine/ and models/ on the Ubuntu VM. Use Node 22. In that directory run:

    npm init -y
    npm pkg set type=module
    npm install --ignore-scripts onnxruntime-node@1.31.1
    export MEITEILON_TTS_TOKEN="$(openssl rand -hex 32)"
    node server.mjs

The temporary token lasts for this shell. For deployment save a persistent random secret in the worker service environment and the app server secret MEITEILON_TTS_TOKEN. Never expose it in VITE variables or chat. Set MEITEILON_TTS_URL on the app server to the full HTTPS URL ending in /generate. Use an HTTPS reverse proxy with request limits and a 90 second upstream timeout targeting 127.0.0.1:8787. Keep 8787 private. Check model permissions before publishing.

Test on the VM first with the same environment (run the worker in the background for this test):

    curl -f -H "Authorization: Bearer $MEITEILON_TTS_TOKEN" -H "Content-Type: application/json" -d '{"text":"ꯈꯨꯔꯨꯝꯖꯔꯤ꯫","steps":8}' http://127.0.0.1:8787/generate -o test.wav

Verify the male default and repeat with speaker F. Test both navigation links, mixed punctuation, Stop, WAV download and the chat speaker on a paid test account. Free accounts retain the existing chat browser fallback for non-Mayek text. Worker accepts one inference at a time and returns 429 while busy. Stop cancels playback and future chunks, not an inference already running.
