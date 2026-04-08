import * as vscode from "vscode";
import { EmlEditorProvider } from "./emlEditorProvider";

export function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(EmlEditorProvider.register(context));
}

export function deactivate() {}
