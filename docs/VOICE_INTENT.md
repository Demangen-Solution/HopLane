# Voice intent

Browser/native planner always offers editable text and explicit exact destination confirmation. On supported browsers, the optional speech service transcribes only after the passenger starts speaking; this path does not record audio in HopLane. Native Android can record a short clip with explicit microphone permission and send only after confirmation, separately from the text intent request.

Server functions authenticate with Supabase Auth, apply bounded input, a per-isolate rate limit and a shared database allowance (migration 020: per person 5 text or 3 audio calls a minute, 60 or 40 a day, and 1,000 of each kind a day for everyone), and forward only the necessary transcript or audio. The configured AI provider returns suggestions, never routes, geocodes, booking actions or live transport claims. The strict extraction validator rejects unexpected fields, invented quote snippets and invalid ranges, but numeric interpretation still requires passenger review.

## Urdu

- The app speaks sentences written in Urdu script with an Urdu voice. Without one it uses a Hindi voice with the same sentence in Hindi script. With neither it stays silent and says so on screen. Never pass Roman Urdu to a voice: it is read letter by letter.
- The stop search compares how names sound, so "نمائش", "नुमाइश" and "Numaish chowrangi" find the stop "Numaish" without any AI call. The passenger still picks the stop.
- Recordings are transcribed as Urdu, and the extraction instruction covers Urdu, Roman Urdu, Hindi and English amounts such as "ڈیڑھ سو" (150).

## Server-side secrets

Set these in your own Supabase project Edge Function secrets (not Expo public variables, source files, or chat):

- `AI_PROVIDER=openai` (default). Set `OPENAI_API_KEY`, `OPENAI_INTENT_MODEL` (an available model supporting Responses API Structured Outputs), and `OPENAI_AUDIO_MODEL` (an available file-transcription model).
- Optional alternative: explicitly set `AI_PROVIDER=openrouter`, `OPENROUTER_API_KEY`, `OPENROUTER_INTENT_MODEL` (explicit structured-output model), and `OPENROUTER_AUDIO_MODEL` (explicit compatible M4A transcription model). Check model availability, spend limits and retention settings. Never use an automatic model slug. The functions only use endpoints that do not train on the request, so many free models fail with "No endpoints found matching your data policy". On 24 December 2026 `z-ai/glm-5.3:free` was accepted by that policy but its shared free capacity was full (429), and OpenRouter refuses audio, even free models, without a $0.50 balance, so do not rely on free OpenRouter models. Without credit OpenRouter allows roughly 50 free requests a day for the whole app. The function log shows why a provider refused a call.
- Free alternative: `AI_PROVIDER=groq` and `GROQ_API_KEY` from https://console.groq.com/keys. `GROQ_INTENT_MODEL` defaults to `openai/gpt-oss-120b` and `GROQ_AUDIO_MODEL` to `whisper-large-v3`. Groq's services agreement does not let it train on requests, and Zero Data Retention can be switched on under Data Controls. Its published limits are 10 requests a minute and 100 a day per model. Not yet proven with a live call.
- Optional alternative: explicitly set `AI_PROVIDER=gemini` and `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_AUDIO_MODEL`. Never fall back to an unconfigured or differently selected provider.
- `VOICE_ALLOWED_ORIGINS`: comma-separated exact web origins for the text intent function. Supabase provides `SUPABASE_URL` and `SUPABASE_ANON_KEY`.

OpenAI text uses `POST /v1/responses`, strict JSON schema, `store:false`, and requires a completed non-refusal response. OpenAI audio uses `POST /v1/audio/transcriptions` multipart with M4A file, after in-memory lossless container remux of the allowed mono AAC-LC ADTS recording. Unsupported audio returns manual text fallback instead of sending mislabeled content.

No API key or actual live provider call was used in testing. Apply migration 020 before deploying these functions; without it they refuse every request. Set a provider spend limit before production. Data retention depends on provider/account policy; `store:false` is not a guarantee of zero retention. Review disclosures, CORS, live auth, live output, exact destination resolution and physical microphone behavior before deployment.

Official references:
- https://developers.openai.com/api/docs/guides/structured-outputs
- https://developers.openai.com/api/reference/resources/responses/methods/create
- https://developers.openai.com/api/docs/guides/speech-to-text
- https://developers.openai.com/api/reference/resources/audio/subresources/transcriptions/methods/create
