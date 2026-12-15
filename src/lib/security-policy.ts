/** Accept only local paths, including after URL escape normalization. */
export function safeReturnPath(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/")) return null;
  let decoded = value;
  for (let i = 0; i < 4; i++) {
    if (!decoded.startsWith("/") || decoded.startsWith("//") || /[\\\u0000-\u0020\u007f]/.test(decoded)) return null;
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) return value;
      decoded = next;
    } catch { return null; }
  }
  return null;
}

/** Quote the entire filter value so commas cannot become filter clauses. */
export function adminSearchFilter(search: string): string {
  const literal = search.trim().slice(0, 200).replace(/[\\%_*]/g, "\\$&");
  const pattern = JSON.stringify(`%${literal}%`);
  return ["email", "username", "full_name"].map((column) => `${column}.ilike.${pattern}`).join(",");
}

export function conversationTurns<T extends { role: string }>(rows: T[]): (T & { role: "user" | "assistant" })[] {
  return rows.filter((row): row is T & { role: "user" | "assistant" } => row.role === "user" || row.role === "assistant");
}