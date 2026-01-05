import * as vscode from 'vscode';

const DEFAULT_COLOR = '#DE770D';

let markDecoration: vscode.TextEditorDecorationType;
let consumeMark: boolean = false;
let visibleMark: boolean = false;

let markers: Map<vscode.TextDocument, vscode.Position> = new Map();

export function activate(context: vscode.ExtensionContext) {
    console.log('onemark activated');

    const cmd_place = vscode.commands.registerCommand('onemark.place', () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) return;

        console.log('onemark.place called');
        placeMark(editor);
    });

    const cmd_delete = vscode.commands.registerCommand('onemark.delete', () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) return;

        console.log('onemark.delete called');
        deleteMark(editor);
    });

    const cmd_goto = vscode.commands.registerCommand('onemark.goto', () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) return;

        console.log('onemark.goto called');
        gotoMark(editor);
    });

    const cmd_select = vscode.commands.registerCommand('onemark.select', () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) return;

        console.log('onemark.select called');
        selectMark(editor);
    });

    const cmd_toggle = vscode.commands.registerCommand('onemark.toggle', () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) return;

        console.log('onemark.toggle called');
        toggleMark(editor);
    });

    const event_onDidChangeTextDocument = vscode.workspace.onDidChangeTextDocument(e => {
        const editor = vscode.window.activeTextEditor;
        if (!editor || e.document !== editor.document) return;

        console.log('onDidChangeTextDocument');
        redrawMark(editor);
    });

    const event_onDidChangeActiveTextEditor = vscode.window.onDidChangeActiveTextEditor(editor => {
        if (!editor) return;

        console.log('onDidChangeActiveTextEditor');
        redrawMark(editor);
    });

    const event_onDidChangeConfiguration = vscode.workspace.onDidChangeConfiguration(event => {
        if (!event.affectsConfiguration('onemark')) return;

        console.log('onDidChangeConfiguration');
        updateConfig();
    });


    context.subscriptions.push(cmd_place);
    context.subscriptions.push(cmd_delete);
    context.subscriptions.push(cmd_goto);
    context.subscriptions.push(cmd_select);
    context.subscriptions.push(cmd_toggle);

    context.subscriptions.push(event_onDidChangeTextDocument);
    context.subscriptions.push(event_onDidChangeActiveTextEditor);
    context.subscriptions.push(event_onDidChangeConfiguration);

    updateConfig();
}

export function deactivate() {
    console.log('onemark deactivated');
}

function updateConfig() {
    const config = vscode.workspace.getConfiguration('onemark');

    visibleMark = config.get<boolean>('visibleMark', true);
    consumeMark = config.get<boolean>('consume', false);

    const markColor = config.get<string>('markColor', DEFAULT_COLOR);
    if (markDecoration) markDecoration.dispose();
    markDecoration = vscode.window.createTextEditorDecorationType({
        borderColor: markColor,
        borderStyle: 'solid',
        borderWidth: '0px 2px 0px 0px',

        rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed
    });

    vscode.window.visibleTextEditors.forEach(e => {
        e.setDecorations(markDecoration, []);
        redrawMark(e);
    });
}

function redrawMark(editor: vscode.TextEditor) {
    const markPosition = markers.get(editor.document);
    if (!markPosition) return;

    const line = Math.min(markPosition.line, editor.document.lineCount - 1);
    const character = markPosition.character;
    const pos = new vscode.Position(line, character);
    const range = new vscode.Range(pos, pos);

    if (visibleMark) {
        editor.setDecorations(markDecoration, [range]);
    }
}

function placeMark(editor: vscode.TextEditor) {
    markers.set(editor.document, editor.selection.active);
    redrawMark(editor);
}

function deleteMark(editor: vscode.TextEditor) {
    if (markers.delete(editor.document)) {
        editor.setDecorations(markDecoration, []);
    }
}

function gotoMark(editor: vscode.TextEditor) {
    const markPosition = markers.get(editor.document);
    if (!markPosition) return;

    editor.selection = new vscode.Selection(markPosition, markPosition);
    editor.revealRange(editor.selection, vscode.TextEditorRevealType.Default);

    if (consumeMark) {
        deleteMark(editor);
    }
}

function selectMark(editor: vscode.TextEditor) {
    const markPosition = markers.get(editor.document);
    if (!markPosition) return;

    editor.selection = new vscode.Selection(editor.selection.active, markPosition);
    editor.revealRange(editor.selection, vscode.TextEditorRevealType.Default);

    if (consumeMark) {
        deleteMark(editor);
    }
}

function toggleMark(editor: vscode.TextEditor) {
    const markPosition = markers.get(editor.document);
    if (markPosition && markPosition.isEqual(editor.selection.active)) {
        deleteMark(editor);
    } else {
        placeMark(editor);
    }
}
