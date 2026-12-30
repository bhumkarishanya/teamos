// Connects the browser-only demo to the page that hosts it. Nothing is connected here, so the
// demo uses the built-in answers. The real product uses Groq on the server (server/services/aiService.js).
export const prepare = () => {};
export const downloads = async () => ({
  save: async ({ filename, data }) => {
    const url = URL.createObjectURL(data);
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
});
/** Return { text, proposals } to answer here, or null to use the built-in engine. */
export const askHost = async () => null;
export const HostControls = () => null;
