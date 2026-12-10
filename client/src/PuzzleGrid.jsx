import React from 'react';

function cellKey(row, col) {
  return `${row},${col}`;
}

function getGrid(puzzle) {
  const rows = puzzle.gridSize?.rows ?? 0;
  const cols = puzzle.gridSize?.cols ?? puzzle.gridSize?.columns ?? 0;
  const cells = new Map();
  const clueCells = new Map();
  const starts = new Map();

  for (const entry of puzzle.entries ?? []) {
    if (!Number.isInteger(entry.startRow) || !Number.isInteger(entry.startCol)) continue;
    const length = entry.length ?? entry.answer?.length ?? 0;
    const rowStep = entry.direction === 'down' ? 1 : 0;
    const colStep = entry.direction === 'across' ? 1 : 0;
    const start = cellKey(entry.startRow, entry.startCol);
    if (puzzle.type !== 'scanword' && !starts.has(start)) {
      starts.set(start, entry.entryNumber);
    }

    for (let index = 0; index < length; index += 1) {
      const row = entry.startRow + rowStep * index;
      const col = entry.startCol + colStep * index;
      const key = cellKey(row, col);
      const cell = cells.get(key) ?? { entryIds: [] };
      cell.entryIds.push(entry.id);
      if (entry.answer) cell.letter = entry.answer[index];
      cells.set(key, cell);
    }

    if (entry.clueCell) {
      clueCells.set(cellKey(entry.clueCell.row, entry.clueCell.col), {
        clue: entry.clue,
        direction: entry.direction,
        entryId: entry.id,
        entryNumber: entry.entryNumber,
      });
    }
  }

  return { rows, cols, cells, clueCells, starts };
}

export default function PuzzleGrid({
  puzzle,
  values = [],
  activeEntryId,
  interactive = false,
  onCellChange,
  onCellBackspace,
  onCellArrowKey,
  onCellFocus,
  onClueCellSelect,
  onCellRef,
}) {
  const { rows, cols, cells, clueCells, starts } = getGrid(puzzle);
  const isScanword = puzzle.type === 'scanword';
  if (!rows || !cols) return null;

  return (
    <div
      className={`puzzle-grid ${isScanword ? 'scanword-grid' : ''}`}
      style={{
        gridTemplateColumns: `repeat(${cols}, minmax(28px, ${isScanword ? 64 : 42}px))`,
      }}
      role="grid"
      aria-label={`Сетка: ${rows} строк и ${cols} столбцов`}
    >
      {Array.from({ length: rows * cols }, (_, index) => {
        const row = Math.floor(index / cols);
        const col = index % cols;
        const key = cellKey(row, col);
        const cell = cells.get(key);
        const clueCell = clueCells.get(key);
        const highlighted = cell?.entryIds.includes(activeEntryId);
        const marker = starts.get(key);

        if (clueCell) {
          const activeClue = clueCell.entryId === activeEntryId;
          if (interactive) {
            return (
              <div
                className={`grid-cell clue-cell scanword-clue-cell ${activeClue ? 'active-clue-cell' : ''}`}
                key={key}
                role="gridcell"
                title={clueCell.clue}
              >
                <button
                  className="clue-cell-button"
                  type="button"
                  aria-label={`Выбрать подсказку ${clueCell.entryNumber}: ${clueCell.clue}`}
                  aria-pressed={activeClue}
                  onClick={() => onClueCellSelect?.(clueCell.entryId)}
                >
                  <small className="scanword-clue-number">{clueCell.entryNumber}</small>
                  <span className="scanword-clue-text">{clueCell.clue}</span>
                  <span className="scanword-clue-arrow" aria-hidden="true">
                    {clueCell.direction === 'down' ? '↓' : '→'}
                  </span>
                </button>
              </div>
            );
          }
          return (
            <div className="grid-cell clue-cell scanword-clue-cell" key={key} role="gridcell" title={clueCell.clue}>
              <small className="scanword-clue-number">{clueCell.entryNumber}</small>
              <span className="scanword-clue-text">{clueCell.clue}</span>
              <span className="scanword-clue-arrow" aria-hidden="true">
                {clueCell.direction === 'down' ? '↓' : '→'}
              </span>
            </div>
          );
        }
        if (!cell) {
          return <div className="grid-cell blocked-cell" key={key} role="gridcell" />;
        }
        if (!interactive) {
          return (
            <div className="grid-cell letter-cell preview-cell" key={key} role="gridcell">
              {marker && <small>{marker}</small>}
              <span>{cell.letter ?? ''}</span>
            </div>
          );
        }

        return (
          <label
            className={`grid-cell letter-cell ${highlighted ? 'active-cell' : ''}`}
            key={key}
            role="gridcell"
          >
            {marker && <small>{marker}</small>}
            <input
              ref={(element) => onCellRef?.(row, col, element)}
              value={values[row]?.[col] ?? ''}
              maxLength={1}
              aria-label={`Строка ${row + 1}, столбец ${col + 1}`}
              onFocus={() => onCellFocus?.(row, col)}
              onChange={(event) => onCellChange(row, col, event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Backspace' && !event.currentTarget.value) {
                  event.preventDefault();
                  onCellBackspace?.(row, col);
                  return;
                }
                if (event.key.startsWith('Arrow') && onCellArrowKey) {
                  event.preventDefault();
                  onCellArrowKey(row, col, event.key);
                }
              }}
            />
          </label>
        );
      })}
    </div>
  );
}
