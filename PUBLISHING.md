# Publishing Plan for true-eml-viewer

Step-by-step guide to publish this extension to Open VSX (Cursor) and VS Code Marketplace.

## Pre-publish checklist

- [ ] **Choose a publisher ID** (e.g. your GitHub username or company name -- this is permanent)
- [ ] **Create a GitHub repo** and push the code
- [ ] **Update `package.json`**: publisher is set to `"leosok"`
- [ ] **Update `README.md`**: replace `YOUR_USERNAME` in the git clone URL and add a real releases link
- [ ] **Add a LICENSE file**: `npx license MIT` or just create a file with MIT text
- [ ] **Add an icon** (optional but recommended): 128x128 PNG, set `"icon": "icon.png"` in `package.json`

## Publish to Open VSX (for Cursor users)

This is the marketplace Cursor uses.

### 1. Create an account

Go to https://open-vsx.org and sign in with GitHub (one click).

### 2. Create an access token

- Go to https://open-vsx.org/user-settings/tokens
- Click "Generate New Token"
- Copy the token (you won't see it again)

### 3. Create your namespace (one-time)

```bash
npx ovsx create-namespace YOUR_PUBLISHER_ID -p <your-token>
```

### 4. Publish

```bash
npm run compile
npx @vscode/vsce package
npx ovsx publish true-eml-viewer-0.1.0.vsix -p <your-token>
```

Done. It will appear in Cursor's extension sidebar within minutes.

## Publish to VS Code Marketplace (for VS Code users)

### 1. Create an Azure DevOps organization

- Go to https://dev.azure.com
- Sign in with a Microsoft account
- Create a new organization (free)

### 2. Generate a Personal Access Token (PAT)

- User Settings > Personal Access Tokens > New Token
- Set scope: **Marketplace > Manage**
- Set expiration to max (1 year)
- Copy the token

### 3. Create a publisher

- Go to https://marketplace.visualstudio.com/manage
- Click "Create publisher"
- Enter your publisher ID and display name
- Click Create

### 4. Login and publish

```bash
npx @vscode/vsce login YOUR_PUBLISHER_ID
# Paste your PAT when prompted

npx @vscode/vsce publish
```

Done. It will appear in the VS Code marketplace within minutes.

## Updating the extension

1. Bump the `version` in `package.json` (e.g. `0.1.0` -> `0.2.0`)
2. `npm run compile`
3. `npx @vscode/vsce package`
4. `npx ovsx publish true-eml-viewer-0.2.0.vsix -p <token>` (Open VSX)
5. `npx @vscode/vsce publish` (VS Code Marketplace)

## Optional: CI/CD automation

Add a GitHub Action that publishes on tag push:

```yaml
# .github/workflows/publish.yml
name: Publish Extension
on:
  push:
    tags: ['v*']
jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm install
      - run: npm run compile
      - run: npx @vscode/vsce package
      - run: npx ovsx publish *.vsix -p ${{ secrets.OVSX_TOKEN }}
      - run: npx @vscode/vsce publish -p ${{ secrets.VSCE_PAT }}
```

Add `OVSX_TOKEN` and `VSCE_PAT` as GitHub repo secrets.
