# Google chat billing migration
- [x] Route Instant, Think, guest chat, and text-chat helpers directly to Google without Lovable fallback.
- [x] Preserve existing voice, transcription, TTS, images, authentication, payments, and limits.
- [x] Verify model IDs, provider regression tests, and signed-in/guest streaming flows.
- [x] Report changed files, models, and test results.
# Selected security fixes
- [x] Protect subscription dates and saved message roles.
- [x] Authorize integrations and recheck active access before execution.
- [x] Bind trial sessions to private cookies and use stored history.
- [x] Sanitize sign-in destinations and admin search.
- [x] Test boundaries and update selected security findings. Nine fixed; two intentional public-trial warnings remain active.
# Selected quota and paid-image fixes
- [x] Prevent signed-in users from writing daily message counters; verify server increments still work.
- [x] Require an active Pro/Max plan and available image credits for inline chat image generation.
- [x] Test both boundaries and mark only the two selected findings fixed.

# Homepage LCP
- [x] Measure real visitor p75 and identify the homepage's largest painted element.
- [x] Enable homepage-only prerendering to remove per-visit server rendering; preserve sign-in behavior.
- [x] Verify production build generates only the homepage; static HTML renders without JavaScript and preview rendering is unchanged.
# Selected payment and trial fixes
- [x] Activate paid plans only after the payment is captured (authorized holds are captured first).
- [x] Reserve trial messages atomically per network address; address-less requests share one allowance.
- [x] Test both rules and mark only the two selected findings fixed.
# Selected security fixes (Dec 23)
- [x] Plan fields are server-only (no admin exception); paid voice uses the expiry-aware plan.
- [x] Daily message reserved before the reply in the non-streaming chat path.
- [x] Integration addresses logged as host only; trial name sent as a user turn.
- [x] Free trial kept public by design, capped at 500 replies per day overall.

# Selected security fixes (Dec 30)
- [x] Message, chat, correction and last-login dates set by the database.
- [x] Saved memory readable only by its owner.
- [x] Voice chat requires an active Pro or Max plan on the server.
- [x] Trial refunds are atomic; admin errors hide database details.

# Selected security fixes (Jan 2)
- [x] Messages can only be added or moved into the sender's own chats.
- [x] Image refunds apply only to the billing period charged.
- [x] Trial refunds return the shared daily allowance; cancelled trial messages count.
- [x] Trial visitors' network addresses are readable by the server only.

# Selected security fixes (Jan 2, second batch)
- [x] Corrections start as pending and only reference the sender's own chats and messages.
- [x] Trial refunds go to the day the request was charged.
- [x] One payment activates or extends a plan once, even when verified simultaneously.
- [x] Free trial without sign-in kept as an intentional, capped feature.
