import React, { useEffect, useRef, useState } from 'react';
import {
  fetchPuzzle,
  fetchPuzzleProgress,
  savePuzzleProgressDraft,
  submitPuzzleAnswer,
  TOKEN_STORAGE_KEY,
} from './api.js';
import PuzzleGrid from './PuzzleGrid.jsx';

function createGridValues(puzzle) {
  return Array.from({ length: puzzle.gridSize.rows }, () =>
    Array.from({ length: puzzle.gridSize.cols ?? puzzle.gridSize.columns }, () => ''),
  );
}

function placeAnswer(values, puzzle, entry, answer) {
  const next = values.map((row) => [...row]);
  const letters = answer.toLocaleUpperCase('ru').replace(/Ё/g, 'Е');
  for (let index = 0; index < letters.length; index += 1) {
    const row = entry.startRow + (entry.direction === 'down' ? index : 0);
    const col = entry.startCol + (entry.direction === 'across' ? index : 0);
    if (next[row] && next[row][col] !== undefined) next[row][col] = letters[index];
  }
  return next;
}

function placeDraftCells(values, draftCells) {
  const next = values.map((row) => [...row]);
  for (const cell of draftCells) {
    if (next[cell.row] && next[cell.row][cell.col] !== undefined) {
      next[cell.row][cell.col] = cell.value;
    }
  }
  return next;
}

function collectDraftCells(values) {
  const draftCells = [];
  for (let row = 0; row < values.length; row += 1) {
    for (let col = 0; col < values[row].length; col += 1) {
      if (values[row][col]) draftCells.push({ row, col, value: values[row][col] });
    }
  }
  return draftCells;
}

function entryContainsCell(entry, row, col) {
  const offset = entry.direction === 'down'
    ? row - entry.startRow
    : col - entry.startCol;
  return (
    offset >= 0 &&
    offset < entry.length &&
    entry.startRow + (entry.direction === 'down' ? offset : 0) === row &&
    entry.startCol + (entry.direction === 'across' ? offset : 0) === col
  );
}

export default function PuzzlePlayer({ puzzleId, isAuthenticated, onClose, onProgressChanged }) {
  const [puzzle, setPuzzle] = useState(null);
  const [values, setValues] = useState([]);
  const [activeEntryId, setActiveEntryId] = useState('');
  const [solvedEntryIds, setSolvedEntryIds] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const inputRefs = useRef(new Map());
  const draftSaveTimerRef = useRef(null);
  const draftSnapshotRef = useRef(null);
  const draftDirtyRef = useRef(false);
  const draftSaveQueueRef = useRef(Promise.resolve());
  const mountedRef = useRef(false);
  const [draftStatus, setDraftStatus] = useState('');

  function enqueueDraftSave(snapshot) {
    const request = draftSaveQueueRef.current
      .catch(() => undefined)
      .then(() => savePuzzleProgressDraft(snapshot.puzzleId, snapshot.draftCells));
    draftSaveQueueRef.current = request;
    return request;
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
      if (draftDirtyRef.current && draftSnapshotRef.current) {
        void enqueueDraftSave(draftSnapshotRef.current).catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadPuzzle() {
      if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
      if (draftDirtyRef.current && draftSnapshotRef.current) {
        void enqueueDraftSave(draftSnapshotRef.current).catch(() => {});
      }
      setLoading(true);
      setError('');
      setMessage('');
      setDraftStatus('');
      setSolvedEntryIds([]);
      setValues([]);
      draftDirtyRef.current = false;
      draftSnapshotRef.current = null;
      try {
        const loaded = await fetchPuzzle(puzzleId);
        if (!active) return;
        setPuzzle(loaded);
        setValues(createGridValues(loaded));
        if (loaded.entries?.length) setActiveEntryId(loaded.entries[0].id);
        if (window.localStorage.getItem(TOKEN_STORAGE_KEY)) {
          const progress = await fetchPuzzleProgress(puzzleId);
          if (!active) return;
          setSolvedEntryIds(progress.solvedEntryIds ?? []);
          const withDraft = placeDraftCells(
            createGridValues(loaded),
            progress.draftCells ?? [],
          );
          setValues((progress.solvedAnswers ?? []).reduce(
            (grid, solved) => {
              const entry = loaded.entries.find((item) => item.id === solved.entryId);
              return entry ? placeAnswer(grid, loaded, entry, solved.answer) : grid;
            },
            withDraft,
          ));
        }
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadPuzzle();
    return () => { active = false; };
  }, [puzzleId]);

  const entries = puzzle?.entries?.filter((entry) =>
    Number.isInteger(entry.startRow) && Number.isInteger(entry.startCol) && entry.length > 0,
  ).sort((first, second) => first.entryNumber - second.entryNumber) ?? [];
  const activeEntry = entries.find((entry) => entry.id === activeEntryId);
  const isScanword = puzzle?.type === 'scanword';
  const isComplete = entries.length > 0 && solvedEntryIds.length === entries.length;

  useEffect(() => {
    if (
      !isAuthenticated ||
      loading ||
      !puzzle ||
      !draftDirtyRef.current ||
      !draftSnapshotRef.current
    ) {
      return undefined;
    }

    const snapshot = {
      puzzleId,
      draftCells: collectDraftCells(values),
    };
    snapshot.signature = JSON.stringify(snapshot.draftCells);
    draftSnapshotRef.current = snapshot;
    setDraftStatus('Сохраняем введённые буквы…');
    draftSaveTimerRef.current = setTimeout(() => {
      enqueueDraftSave(snapshot)
        .then(() => {
          if (draftSnapshotRef.current?.signature === snapshot.signature) {
            draftDirtyRef.current = false;
            if (mountedRef.current) setDraftStatus('Введённые буквы сохранены.');
          }
        })
        .catch((requestError) => {
          if (mountedRef.current && draftSnapshotRef.current?.signature === snapshot.signature) {
            setError(`Не удалось сохранить введённые буквы: ${requestError.message}`);
            setDraftStatus('Черновик ответа пока не сохранён.');
          }
        });
    }, 500);

    return () => clearTimeout(draftSaveTimerRef.current);
  }, [values, puzzle, puzzleId, isAuthenticated, loading]);

  useEffect(() => {
    if (loading || !puzzle || entries.length === 0 || isComplete) return;
    const nextEntry = entries.find((entry) => !solvedEntryIds.includes(entry.id)) ?? entries[0];
    setActiveEntryId(nextEntry.id);
    inputRefs.current.get(`${nextEntry.startRow},${nextEntry.startCol}`)?.focus();
  }, [loading, puzzle, puzzleId]);

  function activateEntryAtCell(row, col) {
    const currentEntryContainsCell = activeEntry && entryContainsCell(activeEntry, row, col);
    if (currentEntryContainsCell) return;

    const entry = entries.find((candidate) => entryContainsCell(candidate, row, col));
    if (entry) setActiveEntryId(entry.id);
  }

  function changeCell(row, col, value) {
    const letter = value.toLocaleUpperCase('ru').replace(/Ё/g, 'Е').slice(-1);
    const nextValues = values.map((line, rowIndex) =>
      rowIndex === row
        ? line.map((currentValue, colIndex) => colIndex === col ? letter : currentValue)
        : line,
    );
    setValues(nextValues);
    if (puzzle && isAuthenticated) {
      draftDirtyRef.current = true;
      const snapshot = {
        puzzleId,
        draftCells: collectDraftCells(nextValues),
      };
      snapshot.signature = JSON.stringify(snapshot.draftCells);
      draftSnapshotRef.current = snapshot;
      setDraftStatus('Изменения будут сохранены автоматически.');
    }

    if (letter && activeEntry) {
      const index = Array.from({ length: activeEntry.length }, (_, position) => ({
        row: activeEntry.startRow + (activeEntry.direction === 'down' ? position : 0),
        col: activeEntry.startCol + (activeEntry.direction === 'across' ? position : 0),
      })).findIndex((cell) => cell.row === row && cell.col === col);
      const nextCell = index >= 0 ? index + 1 : -1;
      if (nextCell >= 0 && nextCell < activeEntry.length) {
        const nextRow = activeEntry.startRow + (activeEntry.direction === 'down' ? nextCell : 0);
        const nextCol = activeEntry.startCol + (activeEntry.direction === 'across' ? nextCell : 0);
        inputRefs.current.get(`${nextRow},${nextCol}`)?.focus();
      }
    }
    setMessage('');
    setError('');
  }

  function backspacePreviousCell(row, col) {
    if (!activeEntry) return;

    const index = Array.from({ length: activeEntry.length }, (_, position) => ({
      row: activeEntry.startRow + (activeEntry.direction === 'down' ? position : 0),
      col: activeEntry.startCol + (activeEntry.direction === 'across' ? position : 0),
    })).findIndex((cell) => cell.row === row && cell.col === col);
    if (index <= 0) return;

    const previousIndex = index - 1;
    const previousRow = activeEntry.startRow
      + (activeEntry.direction === 'down' ? previousIndex : 0);
    const previousCol = activeEntry.startCol
      + (activeEntry.direction === 'across' ? previousIndex : 0);
    inputRefs.current.get(`${previousRow},${previousCol}`)?.focus();
    if (values[previousRow]?.[previousCol]) {
      changeCell(previousRow, previousCol, '');
    }
  }

  function moveByArrow(row, col, key) {
    const directions = {
      ArrowLeft: { row: 0, col: -1, entryDirection: 'across' },
      ArrowRight: { row: 0, col: 1, entryDirection: 'across' },
      ArrowUp: { row: -1, col: 0, entryDirection: 'down' },
      ArrowDown: { row: 1, col: 0, entryDirection: 'down' },
    };
    const direction = directions[key];
    if (!direction || !puzzle) return;

    let targetRow = row + direction.row;
    let targetCol = col + direction.col;
    const rowCount = puzzle.gridSize.rows;
    const columnCount = puzzle.gridSize.cols ?? puzzle.gridSize.columns;
    while (
      targetRow >= 0 &&
      targetRow < rowCount &&
      targetCol >= 0 &&
      targetCol < columnCount
    ) {
      const target = inputRefs.current.get(`${targetRow},${targetCol}`);
      if (target) {
        const targetEntry = entries.find((entry) =>
          entry.direction === direction.entryDirection &&
          entryContainsCell(entry, targetRow, targetCol),
        ) ?? entries.find((entry) => entryContainsCell(entry, targetRow, targetCol));
        if (targetEntry) setActiveEntryId(targetEntry.id);
        target.focus();
        return;
      }
      targetRow += direction.row;
      targetCol += direction.col;
    }
  }

  async function checkActiveAnswer() {
    if (!isAuthenticated) {
      setError('Чтобы проверять ответы и сохранять прогресс, войдите в аккаунт.');
      return;
    }
    if (!activeEntry) return;

    const answerLetters = Array.from({ length: activeEntry.length }, (_, index) => {
      const row = activeEntry.startRow + (activeEntry.direction === 'down' ? index : 0);
      const col = activeEntry.startCol + (activeEntry.direction === 'across' ? index : 0);
      return values[row]?.[col] ?? '';
    });
    if (answerLetters.some((letter) => !letter)) {
      setError('Заполни все клетки выбранного слова.');
      return;
    }
    const answer = answerLetters.join('');

    setChecking(true);
    setError('');
    try {
      const result = await submitPuzzleAnswer(puzzleId, {
        entryId: activeEntry.id,
        answer,
      });
      setSolvedEntryIds(result.solvedEntryIds ?? []);
      if (result.correct) {
        onProgressChanged?.(puzzleId, {
          solvedCount: result.solvedCount,
          totalCount: result.totalCount,
          completed: result.completed,
        });
        setMessage(result.completed ? 'Верно! Головоломка полностью разгадана.' : 'Верно! Это слово открыто.');
        const solved = result.solvedAnswers?.find((item) => item.entryId === activeEntry.id);
        if (solved) {
          setValues((current) => placeAnswer(current, puzzle, activeEntry, solved.answer));
        }
      } else {
        setMessage('Пока неверно. Проверь буквы и попробуй ещё раз.');
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setChecking(false);
    }
  }

  async function closePlayer() {
    if (!isAuthenticated || !draftDirtyRef.current || !draftSnapshotRef.current) {
      onClose();
      return;
    }
    if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);

    setDraftStatus('Сохраняем введённые буквы…');
    try {
      await enqueueDraftSave(draftSnapshotRef.current);
      draftDirtyRef.current = false;
      setDraftStatus('Введённые буквы сохранены.');
      onClose();
    } catch (requestError) {
      setError(`Не удалось сохранить введённые буквы: ${requestError.message}`);
    }
  }

  return (
    <div className={isScanword ? 'scanword-player-backdrop' : undefined}>
      <section
        className={`panel player-panel ${isScanword ? 'scanword-player-panel' : ''}`}
        aria-live="polite"
        role={isScanword ? 'dialog' : undefined}
        aria-modal={isScanword ? 'true' : undefined}
        aria-labelledby="player-heading"
      >
        <div className="section-heading">
          <div>
            <span className="eyebrow">Режим разгадывания</span>
            <h2 id="player-heading">{puzzle?.title ?? 'Загрузка головоломки…'}</h2>
          </div>
          <button className="button button-quiet" type="button" onClick={closePlayer}>Закрыть</button>
        </div>

        {loading && <p>Загружаем сетку…</p>}
        {error && <p className="feedback error" role="alert">{error}</p>}
        {isComplete && (
          <div className="puzzle-complete-banner" role="status">
            <span aria-hidden="true">✓</span>
            <div>
              <strong>Вы уже разгадали эту головоломку</strong>
              <p>Ответы сохранены в вашем прогрессе. Можете просмотреть сетку или закрыть её.</p>
            </div>
          </div>
        )}
        {!loading && puzzle && entries.length === 0 && (
          <p className="feedback error">У этой старой записи нет сохранённой игровой сетки.</p>
        )}
        {!loading && entries.length > 0 && (
          <>
            <div className={`player-layout ${isScanword ? 'scanword-player-layout' : ''}`}>
              <PuzzleGrid
                puzzle={puzzle}
                values={values}
                activeEntryId={activeEntryId}
                interactive
                onCellChange={changeCell}
                onCellBackspace={backspacePreviousCell}
                onCellArrowKey={moveByArrow}
                onCellFocus={activateEntryAtCell}
                onClueCellSelect={(entryId) => {
                  const entry = entries.find((item) => item.id === entryId);
                  if (!entry) return;
                  setActiveEntryId(entry.id);
                  inputRefs.current.get(`${entry.startRow},${entry.startCol}`)?.focus();
                }}
                onCellRef={(row, col, element) => {
                  const key = `${row},${col}`;
                  if (element) inputRefs.current.set(key, element);
                  else inputRefs.current.delete(key);
                }}
              />
              <div className="player-clues">
                <div className="player-progress">
                  Разгадано: {solvedEntryIds.length} из {entries.length}
                  {isComplete && <strong> · Готово!</strong>}
                </div>
                {isScanword && <h3 className="scanword-clues-heading">Подсказки</h3>}
                {entries.map((entry) => {
                  const solved = solvedEntryIds.includes(entry.id);
                  return (
                    <button
                      className={`clue-button ${activeEntryId === entry.id ? 'selected' : ''} ${solved ? 'solved' : ''}`}
                      key={entry.id}
                      type="button"
                      onClick={() => {
                        setActiveEntryId(entry.id);
                        setMessage('');
                        setError('');
                        inputRefs.current.get(`${entry.startRow},${entry.startCol}`)?.focus();
                      }}
                    >
                      <span>{entry.entryNumber}. {entry.direction === 'down' ? '↓' : '→'} {entry.clue}</span>
                      <small>{entry.length} букв{solved ? ' · разгадано' : ''}</small>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="player-actions">
              <p className={message.startsWith('Верно') ? 'player-message success' : 'player-message'} role="status">
                {message || draftStatus || (isAuthenticated
                  ? 'Стрелки перемещают по сетке, Backspace стирает букву. Введённые буквы сохраняются автоматически.'
                  : 'Войди в аккаунт, чтобы проверять ответы и сохранять прогресс.')}
              </p>
              <button className="button button-primary" type="button" onClick={checkActiveAnswer} disabled={checking || isComplete}>
                {checking ? 'Проверяем…' : 'Проверить слово'}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
