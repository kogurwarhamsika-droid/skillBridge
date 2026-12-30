import React, { useEffect, useRef } from 'react';
import Prism from 'prismjs';
import 'prismjs/components/prism-clike';
import 'prismjs/components/prism-c';
import 'prismjs/components/prism-cpp';
import 'prismjs/components/prism-java';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-javascript';
import type { CodingLanguage } from '../lib/types.ts';

interface CodeEditorProps {
  language: CodingLanguage;
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  heightClass?: string;
}

const PRISM_LANG_MAP: Record<CodingLanguage, string> = {
  python: 'python',
  javascript: 'javascript',
  java: 'java',
  cpp: 'cpp',
  c: 'c',
};

export function CodeEditor({
  language,
  value,
  onChange,
  readOnly = false,
  heightClass = 'h-[340px]',
}: CodeEditorProps) {
  const preRef = useRef<HTMLPreElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  const prismLang = PRISM_LANG_MAP[language] || 'python';
  const grammar = Prism.languages[prismLang] || Prism.languages.javascript;
  const highlighted = Prism.highlight(value + '\n', grammar, prismLang);
  const lineCount = Math.max(1, value.split('\n').length);

  useEffect(() => {
    const ta = textareaRef.current;
    const pre = preRef.current;
    const gutter = gutterRef.current;
    if (!ta || !pre || !gutter) return;
    pre.scrollTop = ta.scrollTop;
    pre.scrollLeft = ta.scrollLeft;
    gutter.scrollTop = ta.scrollTop;
  }, [value, language]);

  const handleScroll = () => {
    const ta = textareaRef.current;
    const pre = preRef.current;
    const gutter = gutterRef.current;
    if (!ta || !pre || !gutter) return;
    pre.scrollTop = ta.scrollTop;
    pre.scrollLeft = ta.scrollLeft;
    gutter.scrollTop = ta.scrollTop;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (readOnly) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const indent = language === 'python' ? '    ' : '  ';
      const next = value.slice(0, start) + indent + value.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        target.selectionStart = start + indent.length;
        target.selectionEnd = start + indent.length;
      });
    }
  };

  return (
    <div className={`relative flex w-full ${heightClass} bg-[#0F172A] rounded-lg border border-slate-800 overflow-hidden`}>
      {/* Line numbers */}
      <div
        ref={gutterRef}
        aria-hidden="true"
        className="w-11 shrink-0 py-3.5 pr-2.5 text-right select-none overflow-hidden bg-[#0B1220] border-r border-slate-800 font-mono text-[12px] leading-[1.65] text-slate-500 tabular-nums"
      >
        {Array.from({ length: lineCount }, (_, i) => (
          <div key={i}>{i + 1}</div>
        ))}
      </div>

      {/* Editor overlay */}
      <div className="relative flex-1 min-w-0 overflow-hidden">
        <pre
          ref={preRef}
          aria-hidden="true"
          className="sb-code-editor absolute inset-0 m-0 p-3.5 overflow-hidden whitespace-pre pointer-events-none text-slate-100"
          dangerouslySetInnerHTML={{ __html: highlighted }}
        />
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          readOnly={readOnly}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          aria-label={`${language} code editor`}
          className="sb-code-editor absolute inset-0 w-full h-full m-0 p-3.5 bg-transparent text-transparent caret-white resize-none outline-none overflow-auto whitespace-pre"
        />
      </div>
    </div>
  );
}
