import "server-only";

export function localGuestEnabled(host: string | null) {
  return process.env.NODE_ENV === "development" && process.env.LOCAL_GUEST_AI === "true" &&
    !!host && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
}
