// Small DOM helpers. Everything is built with textContent, never innerHTML,
// so text from a model or a library file cannot inject markup.

type Child = Node | string | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") node.className = v;
      else node.setAttribute(k, v);
    }
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c);
  }
  return node;
}

/** A link that opens in a new tab, or plain text if the URL is not http(s). */
export function safeLink(url: string, label?: string): Node {
  try {
    const u = new URL(url);
    if (u.protocol === "http:" || u.protocol === "https:") {
      return h(
        "a",
        { href: u.href, target: "_blank", rel: "noopener noreferrer" },
        label ?? u.href,
      );
    }
  } catch {
    // fall through to plain text
  }
  return document.createTextNode(label ?? url);
}

export function download(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(text: string, from?: HTMLTextAreaElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Clipboard API unavailable or refused: select the text so Ctrl+C works.
    if (from) {
      from.focus();
      from.select();
    }
    return false;
  }
}
