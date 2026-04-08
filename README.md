# True EML Viewer

Render `.eml` email files directly inside Cursor / VS Code -- with full HTML body, inline images, and clickable attachments.

No more switching to an external mail client to inspect `.eml` files. Open one in the editor and see it rendered instantly.

## Features

- **Rendered HTML body** -- displays the email as it would appear in a mail client, not as raw MIME text
- **Inline images** -- resolves `cid:` references so embedded images display correctly
- **Clickable attachments** -- each attachment is shown as a chip with file type icon and size; click to open with your OS default app (Preview, Excel, etc.)
- **Email headers** -- subject, from, to, cc, date displayed cleanly at the top
- **Theme-aware** -- uses VS Code/Cursor theme colors, works in both light and dark mode
- **Auto-cleanup** -- temp files created for attachments are removed when you close the tab or quit the editor

## Usage

Open any `.eml` file in the file explorer. It renders automatically -- no commands needed.

Click any attachment chip to open it with your system's default application.

## Installation

### From the marketplace

Search **"True EML Viewer"** in the Extensions sidebar (`Cmd+Shift+X` / `Ctrl+Shift+X`).

### From VSIX

Download the `.vsix` from the [releases page](#) and install via:
- Extensions sidebar > `...` menu > **Install from VSIX**
- Or from the terminal: `cursor --install-extension cursor-true-eml-x.y.z.vsix`

### From source

```bash
git clone https://github.com/leosok/true-eml-viewer.git
cd true-eml-viewer
npm install
npm run compile
```

Press F5 to launch the Extension Development Host for testing.

## How it works

1. Registers a **custom readonly editor** for `*.eml` files
2. Parses the MIME structure using [mailparser](https://github.com/nodemailer/mailparser)
3. Resolves inline `cid:` image references to base64 data URIs
4. Renders everything in a VS Code webview panel
5. Attachment clicks save to a temp directory and open via `vscode.env.openExternal`

## Requirements

- VS Code 1.80+ or Cursor (any recent version)
- No external dependencies needed at runtime

## Contributing

Issues and PRs welcome. To develop locally:

```bash
npm install
npm run watch    # recompiles on file changes
# Press F5 to launch Extension Development Host
```

## License

MIT
