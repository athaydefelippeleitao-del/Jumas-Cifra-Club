import React, { useRef, useEffect } from 'react';
import { renderSongContent } from '../utils/chordParser';
import { Bold } from 'lucide-react';

interface ChordEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  required?: boolean;
}

export const ChordEditor: React.FC<ChordEditorProps> = ({
  value,
  onChange,
  placeholder,
  className = '',
  required = false
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const handleScroll = () => {
    if (textareaRef.current && overlayRef.current) {
      overlayRef.current.scrollTop = textareaRef.current.scrollTop;
      overlayRef.current.scrollLeft = textareaRef.current.scrollLeft;
    }
  };

  const handleBold = () => {
    if (!textareaRef.current) return;
    
    const start = textareaRef.current.selectionStart;
    const end = textareaRef.current.selectionEnd;
    const text = textareaRef.current.value;
    
    const selectedText = text.substring(start, end);
    const newText = text.substring(0, start) + `<b>${selectedText}</b>` + text.substring(end);
    
    onChange(newText);
    
    // Set selection back after update
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(start + 3, end + 3);
      }
    }, 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'b') {
      e.preventDefault();
      handleBold();
    }
  };

  // Ensure scroll is synced when value changes (e.g., pasting large text)
  useEffect(() => {
    handleScroll();
  }, [value]);

  return (
    <div className={`flex flex-col h-full ${className}`}>
      {/* Toolbar */}
      <div className="flex items-center gap-2 mb-2 p-1 border border-border-color bg-bg-secondary rounded-lg w-fit">
        <button
          type="button"
          onClick={handleBold}
          className="p-1.5 hover:bg-bg-elevated rounded-md text-text-secondary hover:text-text-primary transition-colors border border-transparent hover:border-border-color"
          title="Negrito (Ctrl+B)"
        >
          <Bold size={16} />
        </button>
      </div>

      <div className="relative w-full flex-1 min-h-[250px] font-mono text-sm">
        {/* Transparent Textarea for editing */}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          className="absolute inset-0 w-full h-full font-mono text-sm bg-bg-secondary text-transparent placeholder:text-text-secondary caret-text-primary border border-border-color rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-jumas-green/50 focus:border-jumas-green transition-all custom-scrollbar resize-none whitespace-pre-wrap break-words"
          placeholder={placeholder}
          required={required}
          spellCheck={false}
        />

        {/* Overlay for syntax highlighting */}
        <div 
          ref={overlayRef}
          className="absolute inset-0 pointer-events-none font-mono text-sm whitespace-pre-wrap break-words px-4 py-3 border border-transparent custom-scrollbar overflow-hidden text-text-primary"
          aria-hidden="true"
        >
          {renderSongContent(value, true)}
          {/* Add an extra newline if the text ends with a newline to ensure the cursor can go to the next line properly */}
          {value.endsWith('\n') ? <br /> : null}
        </div>
      </div>
    </div>
  );
};
