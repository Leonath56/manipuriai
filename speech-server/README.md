# Direct AI4Bharat speech pilot (no Bhashini account)

This is an experimental server for local testing on a Linux machine (or WSL2), not a hosted public API. Use separate Python environments because the two checkpoints have different dependency stacks. The server binds to loopback and loads one model once before accepting requests. Existing Manipuri AI Gemini replies are untouched.

## 1. Models

- ASR: [AI4Bharat IndicConformer 600M](https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual) (MIT, Manipuri language ID mni). Sign in to Hugging Face and accept the model access conditions. No Bhashini account is needed. The model uses custom Python code; inspect it and download a pinned reviewed revision. Use a read-only HF token via the local HF CLI, never commit it or send it to the speech worker.
- TTS: [AI4Bharat Indic-TTS release](https://github.com/AI4Bharat/Indic-TTS/releases), asset mni.zip (approx 1.41 GB). Extract in a private directory so that the chosen model directory directly contains fastpitch/ and hifigan/. The official inference code uses Bengali script for this checkpoint, so the worker converts Meitei Mayek with Aksharamukha. Verify pronunciation with native speakers; do not assume conversion is lossless. The release uses older serialized checkpoints; only load the original trusted release after verifying it, in an isolated inference environment with no unrelated secrets. Review model and upstream licenses before production use.
- Newer Indic-Transcribe and Indic-Speak are also worth testing, but they are larger/gated and Manipuri is listed as preview for Indic-Speak. This pilot instead uses the established AI4Bharat checkpoints above.

## 2. Install (Linux or WSL2)

The shell commands below are a starting compatibility recipe, **not a verified model install in this environment**. Python 3.10 is recommended for both, in separate virtual environments. Install git, ffmpeg, libsndfile1, and build tools through your Linux distribution. For a GPU, select a PyTorch build compatible with its driver. Start on CPU; timing may not be suitable for voice chat. No GPU or paid cloud host is provisioned by these instructions.

From the repository root:

```sh
python3.10 -m venv .venv-asr
. .venv-asr/bin/activate
pip install torch torchaudio transformers 'onnxruntime==1.20.1' 'onnx==1.20.1' huggingface-hub numpy
hf auth login
# Replace REVIEWED_REVISION with the actual reviewed Hugging Face commit hash.
hf download ai4bharat/indic-conformer-600m-multilingual --revision REVIEWED_REVISION --local-dir ./models/indic-conformer
deactivate

python3.10 -m venv .venv-tts
. .venv-tts/bin/activate
# Legacy Coqui checkpoint compatibility: isolated pilot only.
pip install 'torch<2.6' 'torchaudio<2.6' 'TTS==0.22.0' 'aksharamukha==1.9.7'
deactivate
```

The downloaded models are not in this repository. Do not commit model blobs, .venv directories, environment files or API tokens.

## 3. Start locally

Generate a random shared token once (e.g. python -c 'import secrets; print(secrets.token_urlsafe(48))'), save it in a secure local secret store, and set AI4BHARAT_VOICE_TOKEN in each worker's shell. Use the same value for both workers, never place it in a terminal command that will be saved in shell history.

Terminal A, after setting the token:
```sh
. .venv-asr/bin/activate
python speech-server/worker.py asr --model-dir ./models/indic-conformer
```

Terminal B, after setting the same token:
```sh
. .venv-tts/bin/activate
python speech-server/worker.py tts --model-dir ./models/mni
```

Health checks: http://127.0.0.1:8765/health and http://127.0.0.1:8766/health. The health route responds only once the model loads. Add --cuda for TTS if compatible. ASR uses the upstream ONNX implementation; verify the execution provider and accelerator behavior separately.

Test with your own 16kHz mono PCM WAV (under 30 sec) and a known text in Meitei Mayek. Run the direct test script or use the web app locally. The server requires Authorization: Bearer [shared token] on POST /asr and POST /tts. No user content is persisted intentionally; reverse proxies must also avoid logging bodies or credentials.

## 4. Connect Manipuri AI staging

If the web app backend is on the same machine, set the server environment:
- AI4BHARAT_ASR_URL=http://127.0.0.1:8765/asr
- AI4BHARAT_TTS_URL=http://127.0.0.1:8766/tts
- AI4BHARAT_VOICE_TOKEN=(same secret, server-only)
- AI4BHARAT_VOICE_ENABLED=true

Lovable-hosted backends cannot reach localhost on your laptop. For remote staging, you need a reachable HTTPS reverse proxy or an approved cloud host, with TLS, authentication, rate limits, body size limits, timeouts and no sensitive logging; set the two HTTPS endpoints in server secrets. Keep the workers bound to loopback behind the reverse proxy. Do not expose a development worker directly to the public internet. One concurrent inference per worker is permitted; further requests get 429. The web app uses the previous voice providers if direct speech fails. Do not enable public usage until capacity and cost are tested. The Bhashini code and tests are retained only as a separate prior pilot; the routes on this branch use direct providers.

## 5. Verification

```sh
node --test tests/ai4bharat-direct.test.ts tests/bhashini.test.ts
cd speech-server && python -m unittest -v test_worker.py
```

Tests exercise real local HTTP, authentication, input/output validation and the web API adapter using fake model responses. Real model installation/inference, full web build, smartphone playback, pronunciation, throughput and costs still need validation. Benchmark warm and cold requests before deciding whether to rent a GPU or use alternate models. Never paste secrets into chat. Disable AI4BHARAT_VOICE_ENABLED to revert to the existing providers.
