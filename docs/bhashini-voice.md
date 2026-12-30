# Bhashini native voice pilot

Voice mode defaults to Manipuri (Meitei Mayek). The existing Gemini text reply pipeline is unchanged. The other language modes and ordinary chat dictation retain their existing providers. Native ASR and TTS are opt-in, with the legacy voice providers as fallback.

## Staging secrets (server-only)

After registering at https://dashboard.bhashini.co.in/ and obtaining an authorized inference key, configure these in the staging hosting environment, not in client JavaScript or git:

- BHASHINI_INFERENCE_API_KEY: the inference authorization value, not a ULCA discovery key.
- BHASHINI_VOICE_ENABLED: true (unset or false to revert immediately on the next request).
- BHASHINI_ASR_SERVICE_ID: optional; defaults to bhashini/ai4bharat/conformer-multilingual-asr.
- BHASHINI_TTS_SERVICE_ID: optional; defaults to ai4bharat/indic-tts-coqui-misc-gpu--t4.

The adapter uses https://dhruva-api.bhashini.gov.in/services/inference/pipeline and the mni language code. If the account requires a different pipeline endpoint or service IDs, resolve them through Bhashini pipeline discovery/configuration before enabling. Do not use the demo endpoint or another project's credentials. Official references:
- https://bhashini-developer-portal.bhashini.co.in/docs/get-started/authentication
- https://bhashini-developer-portal.bhashini.co.in/docs/api/pipeline-compute-call
- https://dibd-bhashini.gitbook.io/bhashini-apis/available-models-for-usage

## Pilot boundaries

Native ASR is restricted to paid voice sessions and canonical 16 kHz mono PCM16 WAV clips up to 30 seconds. Unsupported format, non-Mayek transcripts, timeout or upstream error fall back to the existing ASR (empty successful transcript does not retry). Native TTS is tried for Mayek replies in native voice mode; non-Mayek replies or errors use the existing TTS. A timeout may still incur upstream cost; fallback can add latency. No speech content or provider keys are logged by the new adapter. Audio/text are sent to Bhashini only when enabled; review privacy notice and production usage terms before rollout.

## Verification before public release

- Run node --test tests/bhashini.test.ts, the full test suite, TypeScript, and the production build.
- Verify current service IDs, exact script support, both genders, authorized commercial access, rate limits and prices with the account's live key. If the ASR returns only Bengali script or the TTS cannot read Mayek, keep the flag disabled until script compatibility is solved.
- Compare old vs new on matched Manipuri recordings; measure median/p95 end-of-speech to visible transcript, first audible response, total audio generation, WER/CER, native-speaker pronunciation and provider costs.
- Check iOS Safari, Android Chrome and desktop, interruption, mute, microphone permissions, paid/expired plan gating and provider timeout. Use consented test recordings.
- Do not merge or publish until approved. Disable the flag to revert the provider; revert the branch changes for the prior interface defaults.

First phase uses whole-reply TTS; sentence-by-sentence streaming playback and provider-specific usage tracking are follow-up work after the real API is verified.
