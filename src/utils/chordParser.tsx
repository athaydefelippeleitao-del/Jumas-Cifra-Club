import React from 'react';

export const renderSongContent = (content: string, isEditor: boolean = false, onChordClick?: (chord: string) => void) => {
  if (!content) return null;
  
  const chordClass = isEditor ? "text-[#F27D26]" : "text-[#F27D26] font-bold cursor-pointer hover:underline";

  const lines = content.split('\n');
  return lines.map((line, index) => {
    // Function to parse a line with bold tags
    const parseBoldTags = (lineText: string) => {
      const tagClass = isEditor ? "text-text-secondary/30" : "invisible opacity-0 select-none";
      const parts: React.ReactNode[] = [];
      let currentPos = 0;
      const bTagRegex = /<b>(.*?)<\/b>/g;
      let match;

      while ((match = bTagRegex.exec(lineText)) !== null) {
        // Text before the tag
        if (match.index > currentPos) {
          parts.push(lineText.substring(currentPos, match.index));
        }

        // The bold tag and content
        parts.push(<span key={`tag-start-${match.index}`} className={tagClass}>&lt;b&gt;</span>);
        parts.push(<strong key={`bold-${match.index}`}>{match[1]}</strong>);
        parts.push(<span key={`tag-end-${match.index}`} className={tagClass}>&lt;/b&gt;</span>);

        currentPos = bTagRegex.lastIndex;
      }

      // Remaining text
      if (currentPos < lineText.length) {
        parts.push(lineText.substring(currentPos));
      }

      return parts;
    };

    const newline = index < lines.length - 1 ? '\n' : '';
    
    // Check for "Tom: G"
    const tomMatch = line.match(/^(Tom:\s*)(.*)$/i);
    if (tomMatch) {
      const tom = tomMatch[2].trim();
      return (
        <span key={index}>
          {tomMatch[1]}
          <span 
            className={chordClass}
            onClick={() => onChordClick && onChordClick(tom)}
          >
            {tom}
          </span>
          {newline}
        </span>
      );
    }

    // Check for sections like "[Intro] G C9"
    const sectionMatch = line.match(/^(\[.*?\]\s*)(.*)$/);
    if (sectionMatch) {
      const prefix = sectionMatch[1];
      const rest = sectionMatch[2];
      
      if (rest.trim() !== '') {
        const words = rest.split(/(\s+)/); // Keep spaces
        let isChordLine = true;
        let chordCount = 0;
        
        // Strip tags for chord detection
        const cleanRest = rest.replace(/<[^>]*>?/gm, '');
        const testWords = cleanRest.trim().split(/\s+/);
        for (const word of testWords) {
          if (word === '') continue;
          const isChord = /^(?:[A-G]|Do|Dó|Re|Ré|Mi|Fa|Fá|Sol|La|Lá|Si)[#b]?(m|maj|min|dim|aug|sus|add|M|maj)?[0-9\+\-Mmaj/]*(?:\([^)]+\))?(?:\/(?:[A-G]|Do|Dó|Re|Ré|Mi|Fa|Fá|Sol|La|Lá|Si)[#b]?[m]?)?$/i.test(word);
          if (isChord) {
            chordCount++;
          } else {
            if (!/^[\|\-\(\)x\.\,]+$/.test(word)) {
              isChordLine = false;
              break;
            }
          }
        }
        
        if (isChordLine && chordCount > 0) {
          return (
            <span key={index}>
              {prefix}
              {words.map((word, wIndex) => {
                const cleanWord = word.replace(/<[^>]*>?/gm, '');
                const isChord = /^(?:[A-G]|Do|Dó|Re|Ré|Mi|Fa|Fá|Sol|La|Lá|Si)[#b]?(m|maj|min|dim|aug|sus|add|M|maj)?[0-9\+\-Mmaj/]*(?:\([^)]+\))?(?:\/(?:[A-G]|Do|Dó|Re|Ré|Mi|Fa|Fá|Sol|La|Lá|Si)[#b]?[m]?)?$/i.test(cleanWord);
                if (isChord) {
                  return (
                    <span 
                      key={wIndex} 
                      className={chordClass}
                      onClick={() => onChordClick && onChordClick(cleanWord)}
                    >
                      {parseBoldTags(word)}
                    </span>
                  );
                }
                return <span key={wIndex}>{parseBoldTags(word)}</span>;
              })}
              {newline}
            </span>
          );
        }
      }
      
      return <span key={index}>{parseBoldTags(line)}{newline}</span>;
    }

    const words = line.split(/(\s+)/); // Keep spaces
    // Strip tags for chord detection
    const cleanLineForDetection = line.replace(/<[^>]*>?/gm, '');
    const testWords = cleanLineForDetection.trim().split(/\s+/);
    
    if (testWords.length === 0 || cleanLineForDetection.trim() === '') {
      return <span key={index}>{parseBoldTags(line)}{newline}</span>;
    }
    
    let isChordLine = true;
    let chordCount = 0;
    
    for (const word of testWords) {
      if (word === '') continue;
      const isChord = /^(?:[A-G]|Do|Dó|Re|Ré|Mi|Fa|Fá|Sol|La|Lá|Si)[#b]?(m|maj|min|dim|aug|sus|add|M|maj)?[0-9\+\-Mmaj/]*(?:\([^)]+\))?(?:\/(?:[A-G]|Do|Dó|Re|Ré|Mi|Fa|Fá|Sol|La|Lá|Si)[#b]?[m]?)?$/i.test(word);
      if (isChord) {
        chordCount++;
      } else {
        if (!/^[\|\-\(\)x\.\,]+$/.test(word)) {
          isChordLine = false;
          break;
        }
      }
    }
    
    if (isChordLine && chordCount > 0) {
      return (
        <span key={index}>
          {words.map((word, wIndex) => {
            const cleanWord = word.replace(/<[^>]*>?/gm, '');
            const isChord = /^(?:[A-G]|Do|Dó|Re|Ré|Mi|Fa|Fá|Sol|La|Lá|Si)[#b]?(m|maj|min|dim|aug|sus|add|M|maj)?[0-9\+\-Mmaj/]*(?:\([^)]+\))?(?:\/(?:[A-G]|Do|Dó|Re|Ré|Mi|Fa|Fá|Sol|La|Lá|Si)[#b]?[m]?)?$/i.test(cleanWord);
            if (isChord) {
              return (
                <span 
                  key={wIndex} 
                  className={chordClass}
                  onClick={() => onChordClick && onChordClick(cleanWord)}
                >
                  {parseBoldTags(word)}
                </span>
              );
            }
            return <span key={wIndex}>{parseBoldTags(word)}</span>;
          })}
          {newline}
        </span>
      );
    }
    
    return <span key={index}>{parseBoldTags(line)}{newline}</span>;
  });
};

export const extractChords = (content: string): string[] => {
  if (!content) return [];
  
  const chords = new Set<string>();
  const lines = content.split('\n');
  
  lines.forEach(line => {
    let cleanLine = line.replace(/<[^>]*>?/gm, '');
    
    // Check for "Tom: G"
    const tomMatch = cleanLine.match(/^Tom:\s*(.*)$/i);
    if (tomMatch) {
      const tom = tomMatch[1].trim();
      if (tom) chords.add(tom);
      return;
    }

    // Check for sections like "[Intro] G C9"
    const sectionMatch = cleanLine.match(/^\[.*?\]\s*(.*)$/);
    let rest = cleanLine;
    if (sectionMatch) {
      rest = sectionMatch[1];
    }

    const words = rest.trim().split(/\s+/);
    let isChordLine = true;
    let lineChords: string[] = [];
    
    for (const word of words) {
      if (word === '') continue;
      const isChord = /^(?:[A-G]|Do|Dó|Re|Ré|Mi|Fa|Fá|Sol|La|Lá|Si)[#b]?(m|maj|min|dim|aug|sus|add|M|maj)?[0-9\+\-Mmaj/]*(?:\([^)]+\))?(?:\/(?:[A-G]|Do|Dó|Re|Ré|Mi|Fa|Fá|Sol|La|Lá|Si)[#b]?[m]?)?$/i.test(word);
      if (isChord) {
        lineChords.push(word);
      } else {
        if (!/^[\|\-\(\)x\.\,]+$/.test(word)) {
          isChordLine = false;
          break;
        }
      }
    }
    
    if (isChordLine && lineChords.length > 0) {
      lineChords.forEach(c => chords.add(c));
    }
  });
  
  return Array.from(chords);
};
