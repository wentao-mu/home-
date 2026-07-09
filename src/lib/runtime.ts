export function isLocalDesktopMode() {
  return process.env.APP_STORAGE === "sqlite";
}
