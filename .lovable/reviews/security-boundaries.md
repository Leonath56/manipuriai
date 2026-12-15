# Selected security boundary review

Rule: Customers cannot grant themselves paid access, impersonate the assistant, use someone else's trial, or run the owner's integrations; sign-in and search must treat input as input.

## Places checked by reading code
- Profile editing: updates only display name/username. Database guards now protect plan, start/end dates and status on insert and update. Existing records are untouched.
- Payment checkout and verification: authenticated functions, provider signature and amount verification, privileged subscription writer; compatible with guards. Paid orders remain untouched.
- Subscription status, text chat, alternative sendMessage function, and image generation: use get_effective_plan. Database expiration and effective-plan functions remain service-only. Admin validity list calls the existing expiration function. No expiration policy was changed.
- Text and voice streaming share /api/chat: caller-owned chat checked before privileged reply inserts. Both generated image replies and ordinary replies use the protected writer. Only user/assistant roles enter model history.
- Alternative sendMessage function: owns its chat, filters saved system roles and uses privileged assistant writer.
- Image endpoint: remains under maintenance; ownership verified before the protected writer, for when it is restored.
- Edit/regenerate UI: replaces rows only after confirming a saved assistant reply; own-message deletion unchanged. User edits still supported, assistant/system modifications now rejected.
- Background rolling summary: generated writer uses privileged client after chat ownership; direct summary forgery is blocked by a database trigger. Old summaries remain untouched.
- Trial page and public trial handler: private server-issued cookie; hashed identity, stored transcript only, three-message reservation remains. Caller guestId/history ignored. Cross-origin requests rejected. Private cookie required before completion calls.
- Admin guest list/history: existing admin checks retained; session identifier is not the private cookie credential.
- Shared integrations: discovery and execution validate admin through caller's authenticated client; execution rereads active state and credentials. No global credential-bearing tool cache.
- Admin integration add/toggle/delete: existing server admin authorization retained; no new ordinary-user access.
- App MCP create_chat: only user role written; get_chat_messages and search_messages use caller-scoped reads. Not model completion paths.
- Sign-in return path, already-signed-in redirect, Google callback, and email confirmation destination: all use one normalized local-path validator. Password recovery uses fixed same-origin destination.
- Admin user search: filter values quoted and wildcard characters escaped; owner/admin access unchanged.

## Verification
- Unit/regression tests: 47 passing, covering sign-in destinations, query literal handling, history roles, cookie identity, integration authorization/disablement, plans and Google-only billing.
- Live database guards verified with a signed-in test account: plan/start/end/status mutations, assistant/system inserts, user-to-system update and summary mutation refused; ordinary profile and user message writes accepted.
- User message loaded back through the signed-in chat UI.
- Subscription/message/summary guard definitions confirmed in the live database.
- Latest automatic app check: build OK.
- Public trial-access findings remain active because three free anonymous messages are an intentional product requirement, not a removed feature.

- Live signed-in Google reply streamed and remained visible after reload.
- Admin normal name search matched the temporary account; injected filter clauses returned no unintended users.
- Trial UI streamed a real reply; missing cookie refused with 401, cross-origin refused with 403, fourth request refused with 429 despite rotated body identifiers and forged history.
- Live malicious sign-in return path remained on local chat.
- Temporary admin grant removed after verification.
- Nine selected findings marked fixed; both intentional anonymous-trial access warnings remain active.
