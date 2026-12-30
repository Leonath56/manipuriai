"""Local-only AI4Bharat model server. Run one mode per process; front it with TLS for remote use."""
import argparse
import base64
import binascii
import hmac
import io
import json
import os
import threading
import unicodedata
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

MAX_WAV = 44 + 16000 * 2 * 30
MAX_BODY = 1_300_000
MAX_TEXT = 4000

def has_mayek(text):
    return any("\uabc0" <= char <= "\uabef" for char in text)

def decode_audio(value):
    if not isinstance(value, str):
        raise ValueError("audio required")
    raw = base64.b64decode(value, validate=True)
    if not 44 < len(raw) <= MAX_WAV:
        raise ValueError("WAV length")
    with wave.open(io.BytesIO(raw), "rb") as wav:
        if (wav.getnchannels(), wav.getsampwidth(), wav.getframerate(), wav.getcomptype()) != (1, 2, 16000, "NONE"):
            raise ValueError("Expected mono PCM16 16kHz")
        pcm = wav.readframes(wav.getnframes())
        if not 0 < len(pcm) <= 960000 or len(pcm) != wav.getnframes() * 2:
            raise ValueError("WAV duration or truncation")
    return pcm

def encode_audio(samples, sample_rate):
    import numpy as np
    data = np.asarray(samples, dtype=np.float32).reshape(-1)
    if not len(data) or len(data) > sample_rate * 300 or not np.isfinite(data).all():
        raise RuntimeError("Invalid audio from model")
    pcm = (np.clip(data, -1, 1) * 32767).astype("<i2")
    out = io.BytesIO()
    with wave.open(out, "wb") as wav:
        wav.setparams((1, 2, int(sample_rate), 0, "NONE", "not compressed"))
        wav.writeframes(pcm.tobytes())
    return out.getvalue()

class ASR:
    def __init__(self, model_dir, decoder):
        import torch
        from transformers import AutoModel
        self.torch = torch
        self.decoder = decoder
        # Only use a locally downloaded, reviewed checkpoint; no arbitrary model IDs from web requests.
        self.model = AutoModel.from_pretrained(str(Path(model_dir).resolve()), trust_remote_code=True, local_files_only=True)

    def run(self, pcm):
        import numpy as np
        data = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768
        tensor = self.torch.from_numpy(data).unsqueeze(0)
        with self.torch.inference_mode():
            text = self.model(tensor, "mni", self.decoder)
        if not isinstance(text, str):
            raise RuntimeError("Unexpected ASR result")
        text = unicodedata.normalize("NFC", text.strip())
        if text and not has_mayek(text):
            raise RuntimeError("ASR output is not Meitei Mayek")
        return {"text": text}

class TTS:
    def __init__(self, checkpoint_dir, cuda):
        from TTS.utils.synthesizer import Synthesizer
        from aksharamukha.transliterate import process
        root = Path(checkpoint_dir).resolve()
        self.convert = process
        self.model = Synthesizer(
            tts_checkpoint=str(root / "fastpitch/best_model.pth"),
            tts_config_path=str(root / "fastpitch/config.json"),
            tts_speakers_file=str(root / "fastpitch/speakers.pth"),
            vocoder_checkpoint=str(root / "hifigan/best_model.pth"),
            vocoder_config=str(root / "hifigan/config.json"),
            use_cuda=cuda,
        )

    def run(self, text, gender):
        # Official Indic-TTS Manipuri checkpoint was trained in Eastern Nagari.
        converted = self.convert("MeeteiMayek", "Bengali", text)
        if has_mayek(converted):
            raise RuntimeError("Incomplete text conversion")
        samples = self.model.tts(converted, speaker_name=gender, style_wav="")
        return encode_audio(samples, self.model.output_sample_rate)

def make_handler(mode, engine, token):
    lock = threading.Lock()

    class Handler(BaseHTTPRequestHandler):
        def setup(self):
            super().setup()
            self.connection.settimeout(15)

        def log_message(self, *_):
            pass  # No utterances, client IPs, credentials or upstream exception content logged.

        def reply(self, status, data, mime="application/json"):
            body = json.dumps(data, ensure_ascii=False).encode() if mime == "application/json" else data
            self.send_response(status)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path == "/health":
                self.reply(200, {"ready": True, "mode": mode})
            else:
                self.reply(404, {"error": "Not found"})

        def do_POST(self):
            if self.path != "/" + mode:
                return self.reply(404, {"error": "Not found"})
            if not hmac.compare_digest(self.headers.get("Authorization", "").encode(), ("Bearer " + token).encode()):
                return self.reply(401, {"error": "Unauthorized"})
            if self.headers.get("Content-Type", "").split(";")[0].strip() != "application/json":
                return self.reply(415, {"error": "Expected JSON"})
            if self.headers.get("Transfer-Encoding"):
                return self.reply(400, {"error": "Unsupported transfer encoding"})
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= MAX_BODY:
                    return self.reply(413, {"error": "Invalid body size"})
                body = self.rfile.read(length)
                if len(body) != length:
                    raise ValueError("Truncated body")
                payload = json.loads(body)
                if not isinstance(payload, dict) or payload.get("language") != "mni":
                    raise ValueError("Unsupported language")
                if mode == "asr":
                    args = (decode_audio(payload.get("audio")),)
                else:
                    text, gender = payload.get("text"), payload.get("gender")
                    if not isinstance(text, str) or not 0 < len(text) <= MAX_TEXT or not has_mayek(text) or gender not in ("male", "female"):
                        raise ValueError("Invalid speech input")
                    args = (text, gender)
            except (ValueError, TypeError, wave.Error, EOFError, binascii.Error, TimeoutError):
                return self.reply(400, {"error": "Invalid input"})
            if not lock.acquire(blocking=False):
                return self.reply(429, {"error": "Model busy"})
            try:
                result = engine.run(*args)
            except Exception:
                return self.reply(502, {"error": "Model inference failed"})
            finally:
                lock.release()
            if mode == "asr":
                return self.reply(200, result)
            return self.reply(200, result, "audio/wav")

    return Handler

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["asr", "tts"])
    parser.add_argument("--model-dir", required=True)
    parser.add_argument("--port", type=int)
    parser.add_argument("--decoder", choices=["ctc", "rnnt"], default="ctc")
    parser.add_argument("--cuda", action="store_true", help="Use CUDA for TTS")
    args = parser.parse_args()
    token = os.environ.get("AI4BHARAT_VOICE_TOKEN", "").strip()
    if len(token) < 32:
        parser.error("Set AI4BHARAT_VOICE_TOKEN to a random secret of at least 32 characters")
    engine = ASR(args.model_dir, args.decoder) if args.mode == "asr" else TTS(args.model_dir, args.cuda)
    port = args.port or (8765 if args.mode == "asr" else 8766)
    with ThreadingHTTPServer(("127.0.0.1", port), make_handler(args.mode, engine, token)) as server:
        print(f"{args.mode} model loaded; listening on loopback port {port}", flush=True)
        server.serve_forever()

if __name__ == "__main__":
    main()
