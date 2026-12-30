/** Turns what people paste into https://github.com/owner/repository, or returns null. */
export function toRepositoryUrl(value: string): string | null {
  const text = value.trim();
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    const [owner, repository] = url.pathname.split("/").filter(Boolean);
    const name = repository?.replace(/\.git$/i, "");
    const valid =
      ["github.com", "www.github.com"].includes(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port &&
      /^[\w-]+$/.test(owner ?? "") &&
      /^[\w.-]+$/.test(name ?? "");
    return valid ? `https://github.com/${owner}/${name}` : null;
  } catch {
    return null;
  }
}
