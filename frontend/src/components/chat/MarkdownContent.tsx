import React from 'react';

interface MarkdownContentProps {
  content: string;
  className?: string;
}

export const MarkdownContent: React.FC<MarkdownContentProps> = ({ content, className = '' }) => {
  const renderInline = (text: string) => {
    const parts: (string | React.ReactNode)[] = [];
    const remaining = text;
    let keyIdx = 0;

    const regex = /(`[^`]+`|\*\*[^*]+\*\*)/g;
    let match;
    let lastIndex = 0;

    while ((match = regex.exec(remaining)) !== null) {
      if (match.index > lastIndex) {
        parts.push(remaining.substring(lastIndex, match.index));
      }
      const token = match[0];
      if (token.startsWith('`') && token.endsWith('`')) {
        parts.push(
          <code
            key={`code-${keyIdx++}`}
            className="bg-[#FFFFFF] text-[#17202A] px-1 py-0.5 rounded text-xs font-mono border border-[#D5DAE1]"
          >
            {token.slice(1, -1)}
          </code>
        );
      } else if (token.startsWith('**') && token.endsWith('**')) {
        parts.push(
          <strong key={`bold-${keyIdx++}`} className="font-semibold text-[#17202A]">
            {token.slice(2, -2)}
          </strong>
        );
      }
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < remaining.length) {
      parts.push(remaining.substring(lastIndex));
    }

    return parts.length > 0 ? parts : text;
  };

  const lines = content.split('\n');
  const elements: React.ReactNode[] = [];
  let tableRows: string[] = [];
  let inTable = false;
  let blockKey = 0;

  const flushTable = () => {
    if (tableRows.length >= 2) {
      const headerLine = tableRows[0];
      const dataLines = tableRows.slice(2);

      const parseCells = (row: string) =>
        row
          .split('|')
          .map((c) => c.trim())
          .filter((_, idx, arr) => idx > 0 && idx < arr.length - 1);

      const headers = parseCells(headerLine);

      elements.push(
        <div key={`table-${blockKey++}`} className="my-2 overflow-x-auto rounded border border-[#D5DAE1] bg-[#FFFFFF]">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#F3F5F7] border-b border-[#D5DAE1] text-[#52606D] font-medium">
                {headers.map((h, i) => (
                  <th key={i} className="px-3 py-1.5">
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D5DAE1] text-[#17202A]">
              {dataLines.map((row, rIdx) => (
                <tr key={rIdx}>
                  {parseCells(row).map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-1.5">
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    tableRows = [];
    inTable = false;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    if (line.startsWith('|') && line.endsWith('|')) {
      inTable = true;
      tableRows.push(line);
      continue;
    } else if (inTable) {
      flushTable();
    }

    if (!line) {
      elements.push(<div key={`spacer-${blockKey++}`} className="h-1" />);
      continue;
    }

    if (line.startsWith('### ')) {
      elements.push(
        <h3 key={`h3-${blockKey++}`} className="text-sm font-semibold text-[#17202A] mt-2 mb-1">
          {renderInline(line.substring(4))}
        </h3>
      );
    } else if (line.startsWith('#### ')) {
      elements.push(
        <h4 key={`h4-${blockKey++}`} className="text-xs font-semibold text-[#17202A] mt-2 mb-1">
          {renderInline(line.substring(5))}
        </h4>
      );
    } else if (line.startsWith('---')) {
      elements.push(<hr key={`hr-${blockKey++}`} className="border-[#D5DAE1] my-2" />);
    } else if (line.startsWith('> ')) {
      elements.push(
        <blockquote
          key={`quote-${blockKey++}`}
          className="border-l-2 border-[#2447B3] pl-2.5 py-1 my-1.5 text-xs text-[#52606D]"
        >
          {renderInline(line.substring(2))}
        </blockquote>
      );
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      elements.push(
        <div key={`li-${blockKey++}`} className="flex items-start gap-1.5 text-xs text-[#17202A] ml-1 my-0.5">
          <span className="text-[#52606D]">•</span>
          <span>{renderInline(line.substring(2))}</span>
        </div>
      );
    } else if (/^\d+\.\s/.test(line)) {
      const numMatch = line.match(/^(\d+)\.\s(.*)/);
      elements.push(
        <div key={`num-${blockKey++}`} className="flex items-start gap-1.5 text-xs text-[#17202A] ml-1 my-0.5">
          <span className="text-[#52606D] shrink-0">{numMatch ? `${numMatch[1]}.` : '•'}</span>
          <span>{renderInline(numMatch ? numMatch[2] : line)}</span>
        </div>
      );
    } else {
      elements.push(
        <p key={`p-${blockKey++}`} className="text-xs text-[#17202A] leading-relaxed my-0.5">
          {renderInline(line)}
        </p>
      );
    }
  }

  if (inTable) {
    flushTable();
  }

  return <div className={`space-y-0.5 ${className}`}>{elements}</div>;
};
