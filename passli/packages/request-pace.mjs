// How long to wait before asking again.
const longestAskedMs = 36e5;
function retryAfterMs(from, now = Date.now()) {
  const value = from?.headers?.get?.("retry-after") ?? from?.retryAfter ?? from?.retryAfterSeconds;
  if (value === void 0 || value === null || value === "") return 0;
  const ms = Number.isFinite(Number(value)) ? Number(value) * 1e3 : Date.parse(value) - now;
  return ms > 0 ? Math.min(ms, longestAskedMs) : 0;
}
function createPace({ firstMs = 2e3, factor = 1.5, mostMs = 6e4, random = Math.random } = {}) {
  let step = 0;
  return {
    next(askedMs = 0) {
      const own = Math.min(mostMs, firstMs * factor ** Math.min(step++, 50)) * (0.8 + random() * 0.4);
      return askedMs > own ? askedMs * (1 + random() * 0.2) : own;
    },
    reset() {
      step = 0;
    }
  };
}
export {
  createPace,
  retryAfterMs
};
