import { useEditorState, type Editor } from '@tiptap/react';
import {
  Bold,
  Code2,
  Italic,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
  Workflow,
} from 'lucide-react';
import { Divider, ToolbarButton } from '../components/ToolbarButton';
import { DrawingStyleControls, DrawingToolButtons, useActiveDrawingStyle } from '../drawing/DrawingToolbar';
import type { DrawingTools } from '../drawing/drawing-tools';
import type { UndoHistory } from '../live/use-undo-history';
import { findFontOption, FONT_OPTIONS } from './font-options';

type BlockStyle = 'paragraph' | 'heading1' | 'heading2' | 'heading3';

const BLOCK_STYLE_LABELS: Record<BlockStyle, string> = {
  paragraph: 'Normal text',
  heading1: 'Heading 1',
  heading2: 'Heading 2',
  heading3: 'Heading 3',
};

const TOOLBAR_CLASSES = 'flex min-h-11.5 flex-wrap items-center gap-0.5 border-b border-line bg-sheet px-2 py-1.5 sm:px-4';

interface EditorToolbarProps {
  editor: Editor;
  history: UndoHistory;
  drawingTools: DrawingTools | null;
}

/**
 * Text formatting and, where the canvas is available, the drawing tools. While drawing, the colors and
 * stroke take the place of the text formatting, so nothing ever floats over the page.
 */
export function EditorToolbar({ editor, history, drawingTools }: EditorToolbarProps) {
  return (
    <div role="toolbar" aria-label="Formatting" className={TOOLBAR_CLASSES}>
      {drawingTools ? (
        <DrawingAwareControls editor={editor} history={history} tools={drawingTools} />
      ) : (
        <TextControls editor={editor} history={history} />
      )}
    </div>
  );
}

function DrawingAwareControls({ editor, history, tools }: { editor: Editor; history: UndoHistory; tools: DrawingTools }) {
  const activeStyle = useActiveDrawingStyle(tools);
  return (
    <>
      <DrawingToolButtons tools={tools} />
      <Divider />
      {activeStyle ? (
        <DrawingStyleControls tools={tools} active={activeStyle} />
      ) : (
        <TextControls editor={editor} history={history} />
      )}
    </>
  );
}

function TextControls({ editor, history }: { editor: Editor; history: UndoHistory }) {
  // Subscribing through useEditorState re-renders the toolbar only when these values change.
  const state = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => ({
      blockStyle: currentBlockStyle(currentEditor),
      fontFamily: findFontOption(currentEditor.getAttributes('textStyle').fontFamily as string | undefined).value,
      isBold: currentEditor.isActive('bold'),
      isItalic: currentEditor.isActive('italic'),
      isUnderline: currentEditor.isActive('underline'),
      isStrike: currentEditor.isActive('strike'),
      isBulletList: currentEditor.isActive('bulletList'),
      isOrderedList: currentEditor.isActive('orderedList'),
      isBlockquote: currentEditor.isActive('blockquote'),
      isCodeBlock: currentEditor.isActive('codeBlock'),
    }),
  });

  function applyBlockStyle(blockStyle: BlockStyle) {
    const chain = editor.chain().focus();
    if (blockStyle === 'paragraph') {
      chain.setParagraph().run();
    } else {
      const level = Number(blockStyle.replace('heading', '')) as 1 | 2 | 3;
      chain.setHeading({ level }).run();
    }
  }

  function applyFontFamily(fontFamily: string) {
    if (fontFamily) {
      editor.chain().focus().setFontFamily(fontFamily).run();
    } else {
      editor.chain().focus().unsetFontFamily().run();
    }
  }

  return (
    <>
      <ToolbarButton icon={Undo2} label="Undo (Ctrl+Z)" onClick={history.undo} disabled={!history.canUndo} />
      <ToolbarButton icon={Redo2} label="Redo (Ctrl+Shift+Z)" onClick={history.redo} disabled={!history.canRedo} />
      <Divider />
      <label className="sr-only" htmlFor="block-style">
        Text style
      </label>
      <select
        id="block-style"
        value={state.blockStyle}
        onChange={(event) => applyBlockStyle(event.target.value as BlockStyle)}
        className="h-8 rounded-md border border-transparent bg-transparent px-2 text-sm hover:border-line focus:border-primary"
      >
        {Object.entries(BLOCK_STYLE_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <label className="sr-only" htmlFor="font-family">
        Font
      </label>
      <select
        id="font-family"
        value={state.fontFamily}
        onChange={(event) => applyFontFamily(event.target.value)}
        className="h-8 w-36 rounded-md border border-transparent bg-transparent px-2 text-sm hover:border-line focus:border-primary"
        style={{ fontFamily: state.fontFamily || undefined }}
      >
        {FONT_OPTIONS.map((option) => (
          <option key={option.label} value={option.value} style={{ fontFamily: option.value || undefined }}>
            {option.label}
          </option>
        ))}
      </select>
      <Divider />
      <ToolbarButton icon={Bold} label="Bold (Ctrl+B)" isActive={state.isBold} onClick={() => editor.chain().focus().toggleBold().run()} />
      <ToolbarButton icon={Italic} label="Italic (Ctrl+I)" isActive={state.isItalic} onClick={() => editor.chain().focus().toggleItalic().run()} />
      <ToolbarButton icon={Underline} label="Underline (Ctrl+U)" isActive={state.isUnderline} onClick={() => editor.chain().focus().toggleUnderline().run()} />
      <ToolbarButton icon={Strikethrough} label="Strikethrough" isActive={state.isStrike} onClick={() => editor.chain().focus().toggleStrike().run()} />
      <Divider />
      <ToolbarButton icon={List} label="Bulleted list" isActive={state.isBulletList} onClick={() => editor.chain().focus().toggleBulletList().run()} />
      <ToolbarButton icon={ListOrdered} label="Numbered list" isActive={state.isOrderedList} onClick={() => editor.chain().focus().toggleOrderedList().run()} />
      <ToolbarButton icon={Quote} label="Quote" isActive={state.isBlockquote} onClick={() => editor.chain().focus().toggleBlockquote().run()} />
      <ToolbarButton icon={Code2} label="Code block" isActive={state.isCodeBlock} onClick={() => editor.chain().focus().toggleCodeBlock().run()} />
      <Divider />
      <button
        type="button"
        title="Insert a Mermaid diagram (flowchart, sequence, ER…)"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => editor.chain().focus().insertMermaidDiagram().run()}
        className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-sm text-ink-muted transition-colors hover:bg-canvas hover:text-ink"
      >
        <Workflow size={17} aria-hidden="true" />
        Diagram
      </button>
    </>
  );
}

function currentBlockStyle(editor: Editor): BlockStyle {
  for (const level of [1, 2, 3] as const) {
    if (editor.isActive('heading', { level })) {
      return `heading${level}`;
    }
  }
  return 'paragraph';
}
