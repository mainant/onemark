import * as vscode from 'vscode';

let markDecoration: vscode.TextEditorDecorationType;
let eolDecoration: vscode.TextEditorDecorationType;
let consumeMark: boolean = false;

let markers: Map<vscode.TextDocument, vscode.Position> = new Map();

export function activate(context: vscode.ExtensionContext) {
    registerCmd(context, 'onemark.set', cmdSet);
    registerCmd(context, 'onemark.unset', cmdUnset);
    registerCmd(context, 'onemark.swap', cmdSwap);
    registerCmd(context, 'onemark.goto', cmdGoto);
    registerCmd(context, 'onemark.select', cmdSelect);
    registerCmd(context, 'onemark.copy', cmdCopy);
    registerCmd(context, 'onemark.cut', cmdCut);
    registerCmd(context, 'onemark.kill', cmdKill);
    registerCmd(context, 'onemark.replace', cmdReplace);
    registerCmd(context, 'onemark.toggleConsumeMode', cmdToggleConsumeMode);

    const event_onDidChangeTextDocument = vscode.workspace.onDidChangeTextDocument(async (e) => {
        const editor = vscode.window.activeTextEditor;
        if (!editor || e.document !== editor.document) return;

        await updateMark(editor);
    });

    const event_onDidChangeActiveTextEditor = vscode.window.onDidChangeActiveTextEditor(async (editor) => {
        if (!editor) return;

        await updateMark(editor);
    });

    const event_onDidChangeConfiguration = vscode.workspace.onDidChangeConfiguration((e) => {
        if (!e.affectsConfiguration('onemark')) return;

        updateConfig();
    });

    context.subscriptions.push(event_onDidChangeTextDocument);
    context.subscriptions.push(event_onDidChangeActiveTextEditor);
    context.subscriptions.push(event_onDidChangeConfiguration);

    updateConfig();
}

function registerCmd(context: vscode.ExtensionContext, name: string, func: (editor: vscode.TextEditor) => Promise<void>): void {
    const cmd = vscode.commands.registerCommand(name, async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) return;

        console.log(`[onemark] invoke command: ${name}`);
        await func(editor);
    });

    context.subscriptions.push(cmd);
}

function updateConfig() {
    const config = vscode.workspace.getConfiguration('onemark');

    consumeMark = config.get('consume') as boolean;
    const markColor = config.get<string>('markColor');

    if (markDecoration) markDecoration.dispose();
    if (eolDecoration) eolDecoration.dispose();

    markDecoration = vscode.window.createTextEditorDecorationType({
        border: '1px solid',
        borderColor: markColor,
        backgroundColor: `rgb(from ${markColor} r g b / 0.2)`,

        rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed
    });

    eolDecoration = vscode.window.createTextEditorDecorationType({
        after: {
            contentText: '\u00A0',
            border: '1px solid',
            borderColor: markColor,
            backgroundColor: `rgb(from ${markColor} r g b / 0.2)`
        },

        rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed
    });

    vscode.window.visibleTextEditors.forEach(async (editor) => {
        editor.setDecorations(markDecoration, []);
        editor.setDecorations(eolDecoration, []);
        await updateMark(editor);
    });
}

async function updateMark(editor: vscode.TextEditor) {
    const markPosition = markers.get(editor.document);
    if (!markPosition) {
        editor.setDecorations(markDecoration, []);
        editor.setDecorations(eolDecoration, []);
        await vscode.commands.executeCommand('setContext', 'onemark.hasMark', false);
        return;
    }

    await vscode.commands.executeCommand('setContext', 'onemark.hasMark', true);

    const line = Math.min(markPosition.line, editor.document.lineCount - 1);
    const character = markPosition.character;
    const pos = editor.document.validatePosition(new vscode.Position(line, character));
    const nextcPos = editor.document.validatePosition(new vscode.Position(pos.line, pos.character+1));
    const range = new vscode.Range(pos, nextcPos);

    if (range.isEmpty) {
        editor.setDecorations(markDecoration, []);
        editor.setDecorations(eolDecoration, [range]);
    } else {
        editor.setDecorations(eolDecoration, []);
        editor.setDecorations(markDecoration, [range]);
    }
}

async function cmdSet(editor: vscode.TextEditor): Promise<void> {
    markers.set(editor.document, editor.selection.active);
    await updateMark(editor);
}

async function cmdUnset(editor: vscode.TextEditor): Promise<void> {
    markers.delete(editor.document);
    await updateMark(editor);
}

async function cmdSwap(editor: vscode.TextEditor): Promise<void> {
    const markPosition = markers.get(editor.document);
    if (!markPosition) return;

    await cmdSet(editor);

    editor.selection = new vscode.Selection(markPosition, markPosition);
    editor.revealRange(editor.selection, vscode.TextEditorRevealType.Default);
}

async function cmdGoto(editor: vscode.TextEditor): Promise<void> {
    const markPosition = markers.get(editor.document);
    if (!markPosition) return;

    editor.selection = new vscode.Selection(markPosition, markPosition);
    editor.revealRange(editor.selection, vscode.TextEditorRevealType.Default);

    if (consumeMark) {
        await cmdUnset(editor);
    }
}

async function cmdSelect(editor: vscode.TextEditor): Promise<void> {
    const markPosition = markers.get(editor.document);
    if (!markPosition) return;

    editor.selection = new vscode.Selection(editor.selection.active, markPosition);
    editor.revealRange(editor.selection, vscode.TextEditorRevealType.Default);

    if (consumeMark) {
        await cmdUnset(editor);
    }
}

async function cmdCopy(editor: vscode.TextEditor): Promise<void> {
    const markPosition = markers.get(editor.document);
    if (!markPosition) return;

    const selection = new vscode.Range(editor.selection.active, markPosition);
    const text = editor.document.getText(selection);

    await vscode.env.clipboard.writeText(text);

    if (consumeMark) {
        await cmdUnset(editor);
    }
}

async function cmdCut(editor: vscode.TextEditor): Promise<void> {
    const markPosition = markers.get(editor.document);
    if (!markPosition) return;

    const selection = new vscode.Range(editor.selection.active, markPosition);
    const text = editor.document.getText(selection);

    // NOTE(ant): This has to come before editor.edit() because we want instant feedback
    //            when consuming mark. The inverse operation comes after because we need
    //            to wait for the cursor to reposition before resetting mark.
    if (consumeMark) {
        await cmdUnset(editor);
    }

    vscode.env.clipboard.writeText(text);
    await editor.edit((editBuilder) => {
        editBuilder.delete(selection);
    });

    if (!consumeMark) {
        await cmdSet(editor);
    }
}

async function cmdKill(editor: vscode.TextEditor): Promise<void> {
    const markPosition = markers.get(editor.document);
    if (!markPosition) return;

    const selection = new vscode.Range(editor.selection.active, markPosition);

    if (consumeMark) {
        await cmdUnset(editor);
    }

    await editor.edit((editBuilder) => {
        editBuilder.delete(selection);
    });

    if (!consumeMark) {
        await cmdSet(editor);
    }
}

async function cmdReplace(editor: vscode.TextEditor): Promise<void> {
    const markPosition = markers.get(editor.document);
    if (!markPosition) return;

    const selection = new vscode.Range(editor.selection.active, markPosition);
    const clipboardText = await vscode.env.clipboard.readText();
    if (clipboardText.length == 0) return;

    if (consumeMark) {
        await cmdUnset(editor);
    }

    editor.edit((editBuilder) => {
        editBuilder.replace(selection, clipboardText);
    });
}

async function cmdToggleConsumeMode(editor: vscode.TextEditor): Promise<void> {
    const config = vscode.workspace.getConfiguration('onemark');

    consumeMark = !consumeMark;
    await config.update('consume', consumeMark, true);
}
