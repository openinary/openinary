/** Seconds as a player writes them: `0:42`, `3:05`, `1:02:05`. */
export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.round(seconds) || 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  const minutes = Math.floor(s / 60);
  return minutes < 60 ? `${minutes}:${pad(s % 60)}` : `${Math.floor(minutes / 60)}:${pad(minutes % 60)}:${pad(s % 60)}`;
}
