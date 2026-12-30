<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Text-chat completions share the Google-only fetchChatCompletion helper; legacy provider routing is restricted to existing voice/media paths so chat cannot spend Lovable AI credits or silently change providers.
- Gemini usage is logged aggregate-only (no prompts/content/keys) to public.gemini_usage via src/lib/gemini-usage.server.ts; the table is service-role only and read solely by the admin-gated getGeminiUsage function. Cost figures are estimates from the configurable GEMINI_PRICING_INR_PER_1M table.
- Long chats keep context through a rolling summary on chats.summary/summarized_count, refreshed in the background only when shouldRefreshSummary() passes — never on the reply's critical path or on every message.
- Plans SEO uses the page-owned SoftwareApplication schema with prices derived from PLAN_LIMITS; exclude inherited application/FAQ nodes on /plans to prevent duplicate offers and unverified ratings without changing other pages.
- Subscription fields and generated message authority are server-controlled; authenticated callers may not change paid validity or forge assistant/system turns, so every verified server reply writer uses the privileged client only after chat ownership is established.
- Shared integration discovery and execution use the caller's authenticated client and an admin role check; reread active access and credentials before each execution so disabled integrations cannot survive in a cache.
- Trial identity uses a server-issued private cookie whose hash identifies stored history; ignore caller-written history and trial identifiers so visitors cannot forge assistant turns or spend another visitor's allowance.
- Validate local sign-in destinations after escape normalization and quote admin search as literal filter values so input cannot become navigation or query syntax.
- Database triggers set activity dates for browser sessions while server-role writes keep explicit ones, so users cannot falsify history and paired chat turns keep their order.
- Admin message totals come from the trigger-maintained public.user_message_totals counter (service-role only), never from counting public.messages rows, whose bodies hold inline images and make full counts read the whole history.
- Prerender only the explicitly listed public homepage with automatic route discovery disabled; keep session checks client-side and private routes dynamic to prevent shared private HTML.
