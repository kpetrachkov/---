import React, { useCallback, useEffect, useState } from 'react';
import {
  fetchAdminPuzzles,
  fetchAdminUsers,
  reviewAdminPuzzle,
  setAdminUserActive,
} from './api.js';
import PuzzleGrid from './PuzzleGrid.jsx';

const statusLabels = {
  pending: 'Ожидает проверки',
  published: 'Опубликована',
  rejected: 'Отклонена',
};

export default function AdminPanel({ currentUser, onPublicDataChanged }) {
  const [users, setUsers] = useState([]);
  const [puzzles, setPuzzles] = useState([]);
  const [notes, setNotes] = useState({});
  const [userFilter, setUserFilter] = useState('active');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const filteredUsers = users.filter((user) => {
    if (userFilter === 'active') return user.isActive;
    if (userFilter === 'inactive') return !user.isActive;
    return true;
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [userResult, puzzleResult] = await Promise.all([
        fetchAdminUsers(),
        fetchAdminPuzzles(),
      ]);
      setUsers(userResult.data);
      setPuzzles(puzzleResult.data);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function toggleUser(user) {
    const nextActive = !user.isActive;
    if (!window.confirm(
      `${nextActive ? 'Восстановить' : 'Отключить'} аккаунт ${user.email}?`,
    )) return;

    setBusyId(user.id);
    setError('');
    setMessage('');
    try {
      await setAdminUserActive(user.id, nextActive);
      setMessage(nextActive ? 'Аккаунт восстановлен.' : 'Аккаунт отключён.');
      await loadData();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId('');
    }
  }

  async function reviewPuzzle(puzzle, decision) {
    const note = (notes[puzzle.id] ?? '').trim();
    if (decision === 'reject' && !note) {
      setError('Перед отклонением укажи причину.');
      return;
    }

    setBusyId(puzzle.id);
    setError('');
    setMessage('');
    try {
      await reviewAdminPuzzle(puzzle.id, decision, note);
      setNotes((current) => ({ ...current, [puzzle.id]: '' }));
      setMessage(decision === 'approve' ? 'Головоломка опубликована.' : 'Головоломка скрыта.');
      await loadData();
      onPublicDataChanged();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId('');
    }
  }

  return (
    <section className="panel admin-panel" aria-label="Панель администратора">
      <div className="section-heading">
        <div>
          <span className="eyebrow">Управление приложением</span>
          <h2>Панель администратора</h2>
        </div>
        <button className="button button-quiet" type="button" onClick={loadData} disabled={loading}>
          Обновить
        </button>
      </div>

      {message && <p className="feedback success" role="status">{message}</p>}
      {error && <p className="feedback error" role="alert">{error}</p>}

      <div className="admin-section">
        <h3>Пользователи <span>{users.length}</span></h3>
        <div className="admin-user-filters" role="group" aria-label="Фильтр пользователей">
          {[
            ['active', 'Активные', users.filter((user) => user.isActive).length],
            ['inactive', 'Отключённые', users.filter((user) => !user.isActive).length],
            ['all', 'Все', users.length],
          ].map(([filter, label, count]) => (
            <button
              className={userFilter === filter ? 'selected' : ''}
              key={filter}
              type="button"
              aria-pressed={userFilter === filter}
              onClick={() => setUserFilter(filter)}
            >
              {label}<span>{count}</span>
            </button>
          ))}
        </div>
        {loading && users.length === 0 ? <p>Загружаем пользователей…</p> : (
          filteredUsers.length === 0 ? (
            <p className="admin-empty-list">
              {userFilter === 'inactive' ? 'Отключённых аккаунтов нет.' : 'В этой категории пользователей пока нет.'}
            </p>
          ) : (
            <div className="admin-user-list">
            {filteredUsers.map((user) => {
              const protectedAdmin = user.role === 'admin' && user.isActive;
              const cannotDisable = user.id === currentUser.id || protectedAdmin;
              return (
                <article className="admin-user-row" key={user.id}>
                  <div>
                    <strong>{user.displayName}</strong>
                    <span>{user.email}</span>
                    <small>
                      {user.role === 'admin' ? 'Администратор' : 'Пользователь'}
                      {' · '}
                      {user.isActive ? 'Активен' : 'Отключён'}
                    </small>
                  </div>
                  <button
                    className="button button-quiet"
                    type="button"
                    disabled={busyId === user.id || cannotDisable}
                    onClick={() => toggleUser(user)}
                    title={user.id === currentUser.id
                      ? 'Нельзя отключить свой аккаунт'
                      : protectedAdmin ? 'Нельзя отключить аккаунт администратора' : undefined}
                  >
                    {user.isActive ? 'Отключить' : 'Восстановить'}
                  </button>
                </article>
              );
            })}
          </div>
          )
        )}
        {users.length >= 200 && (
          <p className="admin-limit-note">Показаны последние 200 аккаунтов.</p>
        )}
      </div>

      <div className="admin-section">
        <h3>Публикации <span>{puzzles.length}</span></h3>
        {loading && puzzles.length === 0 ? <p>Загружаем головоломки…</p> : puzzles.length === 0 ? (
          <p>Нет отправленных на проверку или опубликованных головоломок.</p>
        ) : (
          <div className="admin-puzzle-list">
            {puzzles.map((puzzle) => {
              const owner = users.find((user) => user.id === puzzle.ownerId);
              return (
                <article className="admin-puzzle-row" key={puzzle.id}>
                  <div className="admin-puzzle-content">
                    <div className="admin-puzzle-info">
                      <strong>{puzzle.title}</strong>
                      <span>
                        {owner?.displayName || puzzle.author || 'Автор неизвестен'}
                        {owner?.email ? ` · ${owner.email}` : ''}
                      </span>
                      <small>{statusLabels[puzzle.status] || puzzle.status}</small>
                    </div>
                    <details className="admin-puzzle-details" open={puzzle.status === 'pending'}>
                      <summary>
                        Посмотреть сетку, слова и ответы
                        <span>{puzzle.entries?.length ?? 0}</span>
                      </summary>
                      <div className="admin-puzzle-review">
                        <PuzzleGrid puzzle={puzzle} />
                        <ol className="admin-entry-list">
                          {(puzzle.entries ?? []).map((entry) => (
                            <li key={entry.id}>
                              <span className="admin-entry-direction">
                                {entry.entryNumber}. {entry.direction === 'down' ? '↓' : '→'}
                              </span>
                              <span className="admin-entry-clue">{entry.clue}</span>
                              <strong>{entry.answer}</strong>
                            </li>
                          ))}
                        </ol>
                      </div>
                    </details>
                  </div>
                  {puzzle.status === 'pending' || puzzle.status === 'published' ? (
                    <div className="admin-review-actions">
                      {puzzle.status === 'pending' && (
                        <button
                          className="button button-primary"
                          type="button"
                          disabled={busyId === puzzle.id}
                          onClick={() => reviewPuzzle(puzzle, 'approve')}
                        >
                          Одобрить
                        </button>
                      )}
                      <input
                        value={notes[puzzle.id] ?? ''}
                        onChange={(event) => setNotes((current) => ({
                          ...current,
                          [puzzle.id]: event.target.value,
                        }))}
                        maxLength={500}
                        placeholder="Причина отклонения"
                        aria-label={`Причина отклонения: ${puzzle.title}`}
                      />
                      <button
                        className="button button-quiet"
                        type="button"
                        disabled={busyId === puzzle.id}
                        onClick={() => reviewPuzzle(puzzle, 'reject')}
                      >
                        {puzzle.status === 'published' ? 'Снять с публикации' : 'Отклонить'}
                      </button>
                    </div>
                  ) : puzzle.moderationNote ? (
                    <p className="admin-moderation-note">{puzzle.moderationNote}</p>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
        {puzzles.length >= 200 && (
          <p className="admin-limit-note">Показаны последние 200 головоломок.</p>
        )}
      </div>
    </section>
  );
}
