/**
 * Draft preservation.
 *
 * The composer is component state, so a half-written message died the moment you
 * switched chats, opened /image, or hit a failed send (which cleared the input
 * before the request even went out). Drafts are stored per chat, so each
 * conversation keeps its own unsent message.
 *
 * Writes are debounced and skipped when nothing changed, so typing costs one
 * localStorage write per pause rather than one per keystroke.
 */

import { useEffect, useRef } from "react";
import { getDraft, getDraftEpoch, setDraft } from "@/lib/chat-cache";

/** Key for the /chat landing route, which has no chat id yet. */
export const NEW_CHAT_DRAFT_KEY = "new";

const SAVE_DEBOUNCE_MS = 400;

export function useDraft(key: string, text: string, restore: (text: string) => void) {
  const restoreRef = useRef(restore);
  restoreRef.current = restore;
  const pending = useRef<(() => void) | null>(null);
  const first = useRef(true);
  const epoch = useRef(getDraftEpoch());

  useEffect(() => {
    first.current = true;
    epoch.current = getDraftEpoch();
    restoreRef.current(getDraft(key));
    const flush = () => pending.current?.();
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [key]);

  useEffect(() => {
    // The first render still contains the pre-restore text.
    if (first.current) {
      first.current = false;
      return;
    }
    const save = () => {
      if (pending.current !== save) return;
      pending.current = null;
      if (epoch.current === getDraftEpoch()) setDraft(key, text);
    };
    pending.current = save;
    const id = setTimeout(save, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [key, text]);
}
