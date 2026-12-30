import base64
import io
import json
import threading
import unittest
import urllib.error
import urllib.request
import wave
from http.server import ThreadingHTTPServer
from worker import decode_audio, make_handler

TOKEN = "a" * 40

def wav_bytes(rate=16000):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as out:
        out.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        out.writeframes(b"\x00\x00" * 1000)
    return buf.getvalue()

class FakeEngine:
    def __init__(self, output):
        self.output = output
        self.calls = []
    def run(self, *args):
        self.calls.append(args)
        return self.output

class WorkerTest(unittest.TestCase):
    def start_host(self, mode, output):
        engine = FakeEngine(output)
        server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(mode, engine, TOKEN))
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(thread.join, 2)
        self.addCleanup(server.shutdown)
        return engine, "http://127.0.0.1:%s/%s" % (server.server_port, mode)

    def post(self, url, body, token=TOKEN):
        request = urllib.request.Request(url, data=json.dumps(body).encode(), headers={
            "Authorization": "Bearer " + token, "Content-Type": "application/json"
        })
        try:
            with urllib.request.urlopen(request, timeout=2) as res:
                return res.status, res.read(), res.headers.get_content_type()
        except urllib.error.HTTPError as error:
            return error.code, error.read(), error.headers.get_content_type()

    def test_decode_wav(self):
        self.assertEqual(len(decode_audio(base64.b64encode(wav_bytes()).decode())), 2000)
        with self.assertRaises(ValueError):
            decode_audio(base64.b64encode(wav_bytes(44100)).decode())

    def test_auth_and_asr_validation(self):
        engine, url = self.start_host("asr", {"text": "ꯃꯅꯤꯄꯨꯔ"})
        body = {"language": "mni", "audio": base64.b64encode(wav_bytes()).decode()}
        self.assertEqual(self.post(url, body, "wrong")[0], 401)
        self.assertEqual(self.post(url, {"language": "en"})[0], 400)
        self.assertEqual(self.post(url, {"language": "mni", "audio": "bad"})[0], 400)
        status, result, _ = self.post(url, body)
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(result), {"text": "ꯃꯅꯤꯄꯨꯔ"})
        self.assertEqual(len(engine.calls), 1)

    def test_tts_validation_and_wave(self):
        engine, url = self.start_host("tts", wav_bytes())
        self.assertEqual(self.post(url, {"language": "mni", "text": "English", "gender": "male"})[0], 400)
        self.assertEqual(self.post(url, {"language": "mni", "text": "ꯃꯅꯤꯄꯨꯔ", "gender": "other"})[0], 400)
        status, result, mime = self.post(url, {"language": "mni", "text": "ꯃꯅꯤꯄꯨꯔ", "gender": "female"})
        self.assertEqual((status, mime), (200, "audio/wav"))
        self.assertEqual(result, wav_bytes())
        self.assertEqual(engine.calls, [("ꯃꯅꯤꯄꯨꯔ", "female")])

if __name__ == "__main__":
    unittest.main()
