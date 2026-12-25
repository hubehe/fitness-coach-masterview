const versionMarker = '[APH PLAN V1]';
const sectionMarker = /^\[([^\[\]]+)\]$/u;
const sectionsByName = new Map([
  ['CEL', { title: 'Cel', kind: 'goal' }],
  ['PRIORYTET', { title: 'Priorytet', kind: 'priority' }],
  ['PARAMETRY', { title: 'Parametry treningu', kind: 'parameters' }],
  ['ROZGRZEWKA', { title: 'Rozgrzewka', kind: 'stage' }],
  ['ĆWICZENIE', { title: 'Ćwiczenie', kind: 'exercise' }],
  ['CZĘŚĆ GŁÓWNA', { title: 'Część główna', kind: 'stage' }],
  ['SCHŁODZENIE', { title: 'Schłodzenie', kind: 'stage' }],
  ['DOSTOSOWANIE', { title: 'Dostosowanie', kind: 'adjustment' }],
  ['WSKAZÓWKI', { title: 'Wskazówki', kind: 'tips' }],
]);

function sectionText(lines) {
  const start = lines.findIndex(line => line.trim());
  if (start === -1) return '';
  let end = lines.length;
  while (!lines[end - 1].trim()) end--;
  return lines.slice(start, end).join('\n');
}

// Tylko w [PARAMETRY] odczytujemy pary z separatorem „: ”.
// Pozostałe wiersze zostają tekstem, w miejscu wskazanym przez autora.
function parameterBlocks(text) {
  const blocks = [];
  let previous;
  for (const line of text.split('\n')) {
    const pair = /^([^:]+):[ \t]+(.+)$/u.exec(line);
    if (pair?.[1].trim() && pair[2].trim()) {
      if (previous?.kind !== 'parameters') {
        previous = { kind: 'parameters', rows: [] };
        blocks.push(previous);
      }
      previous.rows.push({ label: pair[1].trim(), value: pair[2].trim() });
    } else {
      if (previous?.kind !== 'text') {
        previous = { kind: 'text', lines: [] };
        blocks.push(previous);
      }
      previous.lines.push(line);
    }
  }
  return blocks.map(block => block.kind === 'text' ? { kind: 'text', text: sectionText(block.lines) } : block)
    .filter(block => block.kind !== 'text' || block.text);
}

export function parsePrescription(instructions) {
  const original = typeof instructions === 'string' ? instructions : '';
  const fallback = format => ({ format, original, sections: [] });
  const lines = original.split(/\r\n|\n|\r/);
  const markerIndex = lines.findIndex(line => line.trim());
  const marker = lines[markerIndex]?.trim();
  if (marker !== versionMarker) {
    return fallback(/^\[APH PLAN V\d+\]$/.test(marker ?? '') ? 'unsupported' : 'plain');
  }

  const sections = [];
  let current = null;
  let foundSection = false;
  function finishSection() {
    if (!current) return;
    const text = sectionText(current.lines);
    if (!text) return;
    const { name, title, kind } = current;
    sections.push(kind === 'parameters'
      ? { name, title, kind, text, blocks: parameterBlocks(text) }
      : { name, title, kind, text });
  }

  for (const line of lines.slice(markerIndex + 1)) {
    const trimmed = line.trim();
    if (trimmed.startsWith('[')) {
      const match = sectionMarker.exec(trimmed);
      const name = match?.[1].trim();
      if (!name || /^APH PLAN V\d+$/.test(name)) return fallback('malformed');
      finishSection();
      const definition = sectionsByName.get(name) ?? { title: name, kind: 'extra' };
      current = { name, ...definition, lines: [] };
      foundSection = true;
    } else if (current) {
      current.lines.push(line);
    } else if (trimmed) {
      return fallback('malformed');
    }
  }
  finishSection();
  return foundSection ? { format: 'v1', original, sections } : fallback('malformed');
}
