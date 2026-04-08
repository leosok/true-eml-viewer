import * as vscode from "vscode";
import * as crypto from "crypto";
import * as path from "path";
import * as os from "os";
import * as fs from "fs";
import { simpleParser, ParsedMail, Attachment, AddressObject } from "mailparser";

const TMP_ROOT = path.join(os.tmpdir(), "cursor-true-eml");

export class EmlEditorProvider implements vscode.CustomReadonlyEditorProvider {
  private static readonly viewType = "cursorTrueEml.emlViewer";

  /** Track temp dirs created per .eml so we can clean up on tab close. */
  private readonly tempDirs = new Map<string, string>();

  static register(context: vscode.ExtensionContext): vscode.Disposable {
    const provider = new EmlEditorProvider(context);

    context.subscriptions.push({
      dispose: () => provider.cleanupAll(),
    });

    return vscode.window.registerCustomEditorProvider(
      EmlEditorProvider.viewType,
      provider,
      { supportsMultipleEditorsPerDocument: false }
    );
  }

  constructor(private readonly context: vscode.ExtensionContext) {}

  async openCustomDocument(uri: vscode.Uri): Promise<vscode.CustomDocument> {
    return { uri, dispose: () => this.cleanupForUri(uri.toString()) };
  }

  async resolveCustomEditor(
    document: vscode.CustomDocument,
    webviewPanel: vscode.WebviewPanel
  ): Promise<void> {
    webviewPanel.webview.options = { enableScripts: true };

    const raw = await vscode.workspace.fs.readFile(document.uri);
    const parsed = await simpleParser(Buffer.from(raw));

    const attachmentMap = this.buildAttachmentMap(parsed);

    webviewPanel.webview.html = this.buildHtml(parsed, attachmentMap);

    webviewPanel.webview.onDidReceiveMessage(async (msg) => {
      if (msg.type === "openAttachment") {
        await this.openAttachment(parsed, msg.index, document.uri.toString());
      }
    });

    webviewPanel.onDidDispose(() => {
      this.cleanupForUri(document.uri.toString());
    });
  }

  /**
   * Stable temp directory per .eml file -- reuses the same folder on repeated clicks.
   */
  private getTempDir(uriKey: string): string {
    const existing = this.tempDirs.get(uriKey);
    if (existing && fs.existsSync(existing)) return existing;

    const hash = crypto.createHash("md5").update(uriKey).digest("hex").slice(0, 12);
    const dir = path.join(TMP_ROOT, hash);
    fs.mkdirSync(dir, { recursive: true });
    this.tempDirs.set(uriKey, dir);
    return dir;
  }

  private cleanupForUri(uriKey: string): void {
    const dir = this.tempDirs.get(uriKey);
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
      this.tempDirs.delete(uriKey);
    }
  }

  private cleanupAll(): void {
    for (const [key] of this.tempDirs) {
      this.cleanupForUri(key);
    }
    // Also remove the root if empty
    try {
      if (fs.existsSync(TMP_ROOT) && fs.readdirSync(TMP_ROOT).length === 0) {
        fs.rmdirSync(TMP_ROOT);
      }
    } catch {}
  }

  /**
   * Map cid -> base64 data URI for inline images so they render in the webview.
   */
  private buildAttachmentMap(parsed: ParsedMail): Map<string, string> {
    const map = new Map<string, string>();
    for (const att of parsed.attachments ?? []) {
      if (att.contentId) {
        const mime = att.contentType || "application/octet-stream";
        const b64 = att.content.toString("base64");
        map.set(att.contentId.replace(/[<>]/g, ""), `data:${mime};base64,${b64}`);
      }
    }
    return map;
  }

  /**
   * Replace cid: references in the HTML body with inline base64 data URIs.
   */
  private resolveCidReferences(html: string, cidMap: Map<string, string>): string {
    return html.replace(/src=["']cid:([^"']+)["']/gi, (_match, cid) => {
      const dataUri = cidMap.get(cid);
      return dataUri ? `src="${dataUri}"` : `src=""`;
    });
  }

  private escapeHtml(s: string): string {
    return s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  private formatAddress(
    addr: AddressObject | AddressObject[] | undefined
  ): string {
    if (!addr) return "";
    const addrs = Array.isArray(addr) ? addr : [addr];
    return addrs
      .flatMap((a: AddressObject) => a.value)
      .map((a: { name?: string; address?: string }) =>
        a.name
          ? `${this.escapeHtml(a.name)} &lt;${this.escapeHtml(a.address ?? "")}&gt;`
          : this.escapeHtml(a.address ?? "")
      )
      .join(", ");
  }

  private buildHtml(parsed: ParsedMail, cidMap: Map<string, string>): string {
    const subject = this.escapeHtml(parsed.subject ?? "(no subject)");
    const from = this.formatAddress(parsed.from);
    const to = this.formatAddress(parsed.to as AddressObject | AddressObject[] | undefined);
    const cc = this.formatAddress(parsed.cc as AddressObject | AddressObject[] | undefined);
    const date = parsed.date ? parsed.date.toLocaleString() : "";

    const attachments = parsed.attachments ?? [];
    const fileAttachments = attachments.filter((a: Attachment) => !a.related);

    let attHtml = "";
    if (fileAttachments.length > 0) {
      const items = fileAttachments
        .map((a: Attachment, i: number) => {
          const name = this.escapeHtml(a.filename ?? "attachment");
          const size = this.formatSize(a.size);
          const icon = this.fileIcon(a.filename ?? "");
          const realIndex = attachments.indexOf(a);
          return `<li>
            <a href="#" class="att-link" data-index="${realIndex}">
              <span class="att-icon">${icon}</span>
              <span class="att-name">${name}</span>
              <span class="att-size">${size}</span>
            </a>
          </li>`;
        })
        .join("\n");
      attHtml = `
        <div class="section attachments">
          <h3>Attachments (${fileAttachments.length})</h3>
          <ul>${items}</ul>
        </div>`;
    }

    let bodyContent: string;
    if (parsed.html) {
      bodyContent = this.resolveCidReferences(
        typeof parsed.html === "string" ? parsed.html : "",
        cidMap
      );
    } else if (parsed.text) {
      bodyContent = `<pre>${this.escapeHtml(parsed.text)}</pre>`;
    } else {
      bodyContent = "<p>(empty)</p>";
    }

    const ccLine = cc ? `<div><b>Cc:</b> ${cc}</div>` : "";

    return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    margin: 0; padding: 16px;
    background: var(--vscode-editor-background);
    color: var(--vscode-editor-foreground);
  }
  .section {
    background: var(--vscode-editorWidget-background, #fff);
    border: 1px solid var(--vscode-editorWidget-border, #ddd);
    border-radius: 6px;
    padding: 16px;
    margin-bottom: 12px;
  }
  .header h2 { margin: 0 0 10px 0; font-size: 16px; }
  .meta { font-size: 13px; line-height: 1.7; opacity: 0.85; }
  .meta b { opacity: 1; }
  .attachments h3 { margin: 0 0 8px 0; font-size: 14px; }
  .attachments ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
  .attachments li { margin: 0; }
  .att-link {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 6px 12px;
    border: 1px solid var(--vscode-editorWidget-border, #ccc);
    border-radius: 4px;
    text-decoration: none;
    color: var(--vscode-textLink-foreground, #0066cc);
    font-size: 13px;
    cursor: pointer;
    transition: background 0.15s;
  }
  .att-link:hover {
    background: var(--vscode-list-hoverBackground, #f0f0f0);
  }
  .att-icon { font-size: 16px; }
  .att-size { opacity: 0.6; font-size: 11px; }
  .body-section h3 { margin: 0 0 10px 0; font-size: 14px; }
  .body-frame { border: none; width: 100%; }
  .email-body { overflow: auto; }
  .email-body img { max-width: 100%; }
  .email-body pre { white-space: pre-wrap; word-wrap: break-word; }
</style>
</head><body>

<div class="section header">
  <h2>${subject}</h2>
  <div class="meta">
    <div><b>From:</b> ${from}</div>
    <div><b>To:</b> ${to}</div>
    ${ccLine}
    <div><b>Date:</b> ${this.escapeHtml(date)}</div>
  </div>
</div>

${attHtml}

<div class="section body-section">
  <div class="email-body">
    ${bodyContent}
  </div>
</div>

<script>
  const vscode = acquireVsCodeApi();
  document.querySelectorAll('.att-link').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const index = parseInt(link.getAttribute('data-index'));
      vscode.postMessage({ type: 'openAttachment', index });
    });
  });
</script>
</body></html>`;
  }

  private formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  private fileIcon(filename: string): string {
    const ext = path.extname(filename).toLowerCase();
    if (ext === ".pdf") return "\u{1F4C4}";
    if (ext === ".zip" || ext === ".rar" || ext === ".7z") return "\u{1F4E6}";
    if ([".jpg", ".jpeg", ".png", ".gif", ".bmp", ".webp"].includes(ext)) return "\u{1F5BC}";
    if ([".xlsx", ".xls", ".csv"].includes(ext)) return "\u{1F4CA}";
    if ([".doc", ".docx"].includes(ext)) return "\u{1F4DD}";
    return "\u{1F4CE}";
  }

  private async openAttachment(parsed: ParsedMail, index: number, uriKey: string): Promise<void> {
    const attachments = parsed.attachments ?? [];
    if (index < 0 || index >= attachments.length) return;

    const att = attachments[index];
    const filename = att.filename ?? "attachment";

    const tmpDir = this.getTempDir(uriKey);
    const filePath = path.join(tmpDir, filename);

    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, att.content);
    }

    const uri = vscode.Uri.file(filePath);
    await vscode.env.openExternal(uri);
  }
}
