import React, { useEffect, useMemo, useState } from 'react';
import {
  loginAccount,
  removePuzzle,
  registerAccount,
  fetchProfile,
  fetchPuzzle,
  updateProfile,
  TOKEN_STORAGE_KEY,
} from './api.js';
import { usePuzzles } from './usePuzzles.js';
import AdminPanel from './AdminPanel.jsx';
import PuzzleBuilder from './PuzzleBuilder.jsx';
import PuzzlePlayer from './PuzzlePlayer.jsx';
import RealtimeRoom from './RealtimeRoom.jsx';

const typeLabels = { crossword: 'Кроссворд', scanword: 'Сканворд' };
const difficultyLabels = { easy: 'Лёгкая', medium: 'Средняя', hard: 'Сложная' };
const statusLabels = {
  draft: 'Черновик',
  pending: 'На модерации',
  published: 'Опубликована',
  rejected: 'Отклонено',
};

function App() {
  const { puzzles, setPuzzles, loading, error, retry } = usePuzzles();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [isMutating, setIsMutating] = useState(false);
  const [mutationMessage, setMutationMessage] = useState('');
  const [mutationError, setMutationError] = useState('');
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ displayName: '', email: '', password: '' });
  const [isAuthenticated, setIsAuthenticated] = useState(() =>
    Boolean(window.localStorage.getItem(TOKEN_STORAGE_KEY)),
  );
  const [profile, setProfile] = useState(null);
  const [profileName, setProfileName] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const [authError, setAuthError] = useState('');
  const [playingPuzzleId, setPlayingPuzzleId] = useState(null);
  const [editingPuzzle, setEditingPuzzle] = useState(null);
  const [editLoadingId, setEditLoadingId] = useState(null);
  const [activeTab, setActiveTab] = useState('library');

  useEffect(() => {
    document.title = `Клетка — кроссворды и сканворды (${puzzles.length})`;
  }, [puzzles.length]);

  useEffect(() => {
    if (!window.localStorage.getItem(TOKEN_STORAGE_KEY)) return;
    let active = true;
    fetchProfile()
      .then(({ user }) => {
        if (!active) return;
        setProfile(user);
        setProfileName(user.displayName);
      })
      .catch((requestError) => {
        if (!active) return;
        if (requestError.status === 401) {
          window.localStorage.removeItem(TOKEN_STORAGE_KEY);
          setIsAuthenticated(false);
          setProfile(null);
          retry();
          setAuthMessage('Сохранённый вход завершился. Войдите снова.');
        } else {
          setAuthError(`Не удалось проверить вход: ${requestError.message}`);
        }
      });
    return () => { active = false; };
  }, [retry]);

  const visiblePuzzles = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('ru');
    return puzzles
      .filter((puzzle) => {
        const searchText =
          `${puzzle.title} ${puzzle.author ?? ''} ${(puzzle.tags ?? []).join(' ')}`
            .toLocaleLowerCase('ru');
        return (
          (!normalizedSearch || searchText.includes(normalizedSearch)) &&
          (typeFilter === 'all' || puzzle.type === typeFilter) &&
          (difficultyFilter === 'all' || puzzle.difficulty === difficultyFilter)
        );
      })
      .sort((first, second) => Number(Boolean(second.isMine)) - Number(Boolean(first.isMine)));
  }, [puzzles, search, typeFilter, difficultyFilter]);
  const myPuzzles = useMemo(
    () => puzzles.filter((puzzle) => puzzle.isMine),
    [puzzles],
  );
  const filteredMyPuzzles = useMemo(
    () => visiblePuzzles.filter((puzzle) => puzzle.isMine),
    [visiblePuzzles],
  );

  async function reloadProfile() {
    if (!window.localStorage.getItem(TOKEN_STORAGE_KEY)) return;
    try {
      const result = await fetchProfile();
      setProfile(result.user);
      setProfileName(result.user.displayName);
    } catch (requestError) {
      setAuthError(`Не удалось обновить профиль: ${requestError.message}`);
    }
  }

  function refreshAccountData() {
    retry();
    void reloadProfile();
  }

  async function handleAuthSubmit(event) {
    event.preventDefault();
    setAuthLoading(true);
    setAuthMessage('');
    setAuthError('');
    try {
      if (authMode === 'register') {
        await registerAccount(authForm);
        setAuthMode('login');
        setAuthForm((current) => ({ ...current, displayName: '', password: '' }));
        setAuthMessage('Аккаунт создан. Теперь войдите с теми же данными.');
      } else {
        const result = await loginAccount(authForm);
        if (typeof result?.token !== 'string') throw new Error('Сервер не вернул токен доступа.');
        window.localStorage.setItem(TOKEN_STORAGE_KEY, result.token);
        setIsAuthenticated(true);
        const profileResult = await fetchProfile();
        setProfile(profileResult.user);
        setProfileName(profileResult.user.displayName);
        setAuthForm((current) => ({ ...current, password: '' }));
        setAuthMessage(`Вы вошли как ${profileResult.user.displayName}. Токен действует 1 час.`);
        retry();
      }
    } catch (requestError) {
      setAuthError(requestError.message);
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleProfileSubmit(event) {
    event.preventDefault();
    setProfileSaving(true);
    setAuthError('');
    setAuthMessage('');
    try {
      const result = await updateProfile({ displayName: profileName });
      setProfile(result.user);
      setProfileName(result.user.displayName);
      setAuthMessage('Имя профиля сохранено.');
      retry();
    } catch (requestError) {
      setAuthError(requestError.message);
    } finally {
      setProfileSaving(false);
    }
  }

  function handleLogout() {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    setIsAuthenticated(false);
    setProfile(null);
    setProfileName('');
    setPlayingPuzzleId(null);
    setEditingPuzzle(null);
    setAuthMessage('Вы вышли из аккаунта.');
    setAuthError('');
    retry();
  }

  function handleCreated(puzzle) {
    const safePuzzle = {
      ...puzzle,
      isMine: true,
      entries: puzzle.entries.map(({ answer, ...entry }) => ({
        ...entry,
        length: answer.length,
      })),
    };
    setPuzzles((current) => [safePuzzle, ...current.filter((item) => item.id !== puzzle.id)]);
    setMutationMessage(puzzle.status === 'pending'
      ? `«${puzzle.title}» отправлена на модерацию.`
      : `«${puzzle.title}» создана и сохранена в MongoDB.`);
    setMutationError('');
    void reloadProfile();
  }

  function handleProgressChanged(puzzleId, progress) {
    setPuzzles((current) => current.map((puzzle) =>
      puzzle.id === puzzleId ? { ...puzzle, progress } : puzzle,
    ));
    void reloadProfile();
  }

  function handleUpdated(puzzle) {
    const safePuzzle = {
      ...puzzle,
      isMine: true,
      entries: puzzle.entries.map(({ answer, ...entry }) => ({
        ...entry,
        length: answer.length,
      })),
    };
    setPuzzles((current) => current.map((item) =>
      item.id === puzzle.id ? safePuzzle : item,
    ));
    setEditingPuzzle(null);
    setMutationMessage(puzzle.status === 'pending'
      ? `Изменения в «${puzzle.title}» отправлены на модерацию.`
      : `Изменения в «${puzzle.title}» сохранены.`);
    setMutationError('');
    void reloadProfile();
  }

  async function startEditing(puzzle) {
    setEditLoadingId(puzzle.id);
    setMutationMessage('');
    setMutationError('');
    try {
      const details = await fetchPuzzle(puzzle.id, { edit: true });
      setEditingPuzzle(details);
      setActiveTab('create');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (requestError) {
      setMutationError(`Не удалось загрузить головоломку для изменения: ${requestError.message}`);
    } finally {
      setEditLoadingId(null);
    }
  }

  async function handleDelete(puzzle) {
    if (!window.confirm(`Удалить «${puzzle.title}»? Прогресс по ней также будет удалён.`)) return;
    setIsMutating(true);
    setMutationMessage('');
    setMutationError('');
    const previous = puzzles;
    setPuzzles((current) => current.filter((item) => item.id !== puzzle.id));
    if (editingPuzzle?.id === puzzle.id) setEditingPuzzle(null);
    try {
      await removePuzzle(puzzle.id);
      setMutationMessage('Головоломка удалена.');
      void reloadProfile();
    } catch (requestError) {
      setPuzzles(previous);
      setMutationError(`Не удалось удалить головоломку: ${requestError.message}`);
    } finally {
      setIsMutating(false);
    }
  }

  const pageCopy = {
    library: ['Каталог', 'Найдите следующую головоломку', 'Подборка опубликованных кроссвордов и сканвордов сообщества.'],
    create: ['Мастерская', editingPuzzle ? 'Редактирование головоломки' : 'Создайте свою головоломку', 'Соберите сетку из слов и подсказок — остальное сделает генератор.'],
    my: ['Личная коллекция', 'Ваши головоломки', 'Черновики, отправленные на проверку и опубликованные работы.'],
    chat: ['Сообщество', 'Обсуждайте головоломки', 'Выберите комнату и общайтесь с другими авторами в реальном времени.'],
    profile: ['Аккаунт', isAuthenticated ? 'Ваш профиль' : 'Рады вас видеть', isAuthenticated ? 'Настройте профиль и следите за своим прогрессом.' : 'Войдите, чтобы создавать сетки, сохранять прогресс и общаться.'],
    admin: ['Рабочее место', 'Управление приложением', 'Проверяйте публикации и управляйте аккаунтами.'],
  }[activeTab];

  const tabItems = [
    { id: 'library', label: 'Каталог' },
    { id: 'create', label: 'Создать' },
    { id: 'my', label: 'Мои работы', count: isAuthenticated ? myPuzzles.length : null },
    { id: 'chat', label: 'Сообщество' },
    ...(profile?.role === 'admin' ? [{ id: 'admin', label: 'Управление' }] : []),
  ];

  const pagePuzzles = activeTab === 'my' ? filteredMyPuzzles : visiblePuzzles;

  function renderPuzzleCards(items) {
    if (activeTab === 'my' && !isAuthenticated) {
      return (
        <div className="empty-state gate-state">
          <span aria-hidden="true">♙</span>
          <h3>Войдите, чтобы увидеть свои работы</h3>
          <p>Ваши черновики и публикации будут собраны здесь в одном месте.</p>
          <button className="button button-primary" type="button" onClick={() => setActiveTab('profile')}>
            Перейти ко входу
          </button>
        </div>
      );
    }

    if (loading && puzzles.length === 0) {
      return (
        <div className="loading-state" role="status">
          <span className="loading-spinner" aria-hidden="true" />
          <div><h3>Загружаем головоломки…</h3><p>Получаем список из MongoDB.</p></div>
        </div>
      );
    }

    if (items.length === 0) {
      const noPuzzles = activeTab === 'my' ? myPuzzles.length === 0 : puzzles.length === 0;
      return (
        <div className="empty-state">
          <span aria-hidden="true">{activeTab === 'my' ? '✳' : '▦'}</span>
          <h3>{noPuzzles ? (activeTab === 'my' ? 'Пока нет ваших работ' : 'Каталог пока пуст') : 'Ничего не найдено'}</h3>
          <p>
            {noPuzzles
              ? (activeTab === 'my' ? 'Создайте первую головоломку — она появится здесь.' : 'Загляните позже или создайте первую головоломку.')
              : 'Попробуйте изменить поисковый запрос или фильтры.'}
          </p>
          {activeTab === 'my' && isAuthenticated && (
            <button className="button button-primary" type="button" onClick={() => setActiveTab('create')}>
              Создать головоломку
            </button>
          )}
        </div>
      );
    }

    return items.map((puzzle) => {
      const playable = puzzle.entries?.some((entry) =>
        Number.isInteger(entry.startRow) && Number.isInteger(entry.startCol) && entry.length > 0,
      );
      return (
        <article className="puzzle-card" key={puzzle.id}>
          <div className={`puzzle-symbol ${puzzle.type}`} aria-hidden="true">
            {puzzle.type === 'crossword' ? 'К' : 'С'}
          </div>
          <div className="puzzle-main">
            <div className="puzzle-title-row">
              <h3>{puzzle.title}</h3>
              <span className={`difficulty ${puzzle.difficulty}`}>{difficultyLabels[puzzle.difficulty]}</span>
            </div>
            <p className="puzzle-meta">
              {typeLabels[puzzle.type]} <span>·</span> {puzzle.gridSize.rows} ×{' '}
              {puzzle.gridSize.columns ?? puzzle.gridSize.cols} <span>·</span> {puzzle.wordsCount} слов
            </p>
            <p className="puzzle-author">{puzzle.author || 'Автор не указан'}</p>
            {puzzle.status !== 'published' && (
              <span className={`puzzle-status status-${puzzle.status}`}>
                {statusLabels[puzzle.status] || puzzle.status}
              </span>
            )}
            {puzzle.status === 'rejected' && puzzle.moderationNote && (
              <p className="moderation-note">Причина: {puzzle.moderationNote}</p>
            )}
            {puzzle.progress && (
              <div className={`puzzle-progress ${puzzle.progress.completed ? 'is-complete' : ''}`}>
                <div>
                  <span>{puzzle.progress.completed ? 'Головоломка решена' : 'Ваш прогресс'}</span>
                  <strong>{puzzle.progress.solvedCount} / {puzzle.progress.totalCount}</strong>
                </div>
                <div
                  className="puzzle-progress-track"
                  role="progressbar"
                  aria-label={`Разгадано слов: ${puzzle.progress.solvedCount} из ${puzzle.progress.totalCount}`}
                  aria-valuemin={0}
                  aria-valuemax={puzzle.progress.totalCount}
                  aria-valuenow={puzzle.progress.solvedCount}
                >
                  <span style={{
                    width: `${puzzle.progress.totalCount
                      ? (puzzle.progress.solvedCount / puzzle.progress.totalCount) * 100
                      : 0}%`,
                  }} />
                </div>
              </div>
            )}
            {puzzle.tags?.length > 0 && (
              <div className="tags">{puzzle.tags.map((tag) => <span className="tag" key={tag}>#{tag}</span>)}</div>
            )}
          </div>
          <div className="card-actions">
            <button
              className="button button-primary"
              type="button"
              disabled={!playable}
              onClick={() => setPlayingPuzzleId(puzzle.id)}
            >
              Разгадывать
            </button>
            {puzzle.isMine && (
              <button
                className="button button-quiet"
                type="button"
                disabled={!playable || isMutating || editLoadingId === puzzle.id}
                onClick={() => startEditing(puzzle)}
              >
                {editLoadingId === puzzle.id ? 'Загрузка…' : 'Изменить'}
              </button>
            )}
            {puzzle.isMine && (
              <button
                className="icon-button delete-button"
                type="button"
                aria-label={`Удалить ${puzzle.title}`}
                disabled={isMutating}
                onClick={() => handleDelete(puzzle)}
              >
                ×
              </button>
            )}
          </div>
        </article>
      );
    });
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={(event) => {
          event.preventDefault();
          setPlayingPuzzleId(null);
          setActiveTab('library');
        }}>
          <span className="brand-mark" aria-hidden="true">К</span>
          <span className="brand-copy">
            <strong>Клетка</strong>
            <small>мастерская головоломок</small>
          </span>
        </a>
        <div className="topbar-actions">
          <span className={`service-indicator ${error ? 'offline' : ''}`}>
            <span aria-hidden="true" />
            {loading ? 'Загружаем' : error ? 'Нет связи' : 'Сервис работает'}
          </span>
          <button
            className="account-button"
            type="button"
            onClick={() => {
              setPlayingPuzzleId(null);
              setActiveTab('profile');
            }}
            aria-label={isAuthenticated ? 'Открыть профиль' : 'Войти в аккаунт'}
          >
            <span className="avatar">{profile?.displayName?.[0]?.toLocaleUpperCase('ru') || (isAuthenticated ? '…' : '↗')}</span>
            <span>{profile?.displayName || (isAuthenticated ? 'Загрузка профиля' : 'Войти')}</span>
          </button>
        </div>
      </header>

      <nav className="main-nav" aria-label="Основная навигация">
        {tabItems.map((tab) => (
          <button
            className={`nav-tab ${activeTab === tab.id ? 'active' : ''}`}
            key={tab.id}
            type="button"
            aria-current={activeTab === tab.id ? 'page' : undefined}
            onClick={() => {
              setPlayingPuzzleId(null);
              setActiveTab(tab.id);
              if (tab.id !== 'create') setEditingPuzzle(null);
            }}
          >
            {tab.label}
            {tab.count !== null && tab.count !== undefined && <span className="nav-count">{tab.count}</span>}
          </button>
        ))}
      </nav>

      <section className="page-heading">
        <div>
          <span className="eyebrow">{pageCopy[0]}</span>
          <h1>{pageCopy[1]}</h1>
          <p>{pageCopy[2]}</p>
        </div>
        <div className="heading-summary">
          <span className="summary-value">{puzzles.length}</span>
          <span>головоломок<br />в библиотеке</span>
        </div>
      </section>

      {(mutationMessage || mutationError) && (
        <div className={`feedback-banner ${mutationError ? 'is-error' : 'is-success'}`} role={mutationError ? 'alert' : 'status'}>
          <span>{mutationError || mutationMessage}</span>
          <button type="button" onClick={() => { setMutationMessage(''); setMutationError(''); }} aria-label="Скрыть уведомление">×</button>
        </div>
      )}

      {playingPuzzleId && (
        <PuzzlePlayer
          puzzleId={playingPuzzleId}
          isAuthenticated={isAuthenticated}
          onClose={() => setPlayingPuzzleId(null)}
          onProgressChanged={handleProgressChanged}
        />
      )}

      {(activeTab === 'library' || activeTab === 'my') && (
        <>
          {error && (
            <div className="request-error" role="alert">
              <p>Не удалось загрузить список: {error}</p>
              <button className="button button-quiet" type="button" onClick={retry}>Повторить</button>
            </div>
          )}
          <section className="library library-view">
            <div className="library-heading">
              <div>
                <span className="eyebrow">{activeTab === 'my' ? 'Только для вас' : 'Выберите и начните разгадывать'}</span>
                <h2>{activeTab === 'my' ? 'Мои работы' : 'Все головоломки'}</h2>
              </div>
              <span className="result-count">
                {activeTab === 'my' ? `${pagePuzzles.length} из ${myPuzzles.length}` : `${pagePuzzles.length} из ${puzzles.length}`}
              </span>
            </div>
            <div className="filters">
              <label className="search-field">
                <span aria-hidden="true">⌕</span>
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Поиск по названию или автору"
                  aria-label="Поиск по названию или автору"
                />
              </label>
              <label className="filter-field">
                <span className="visually-hidden">Тип</span>
                <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
                  <option value="all">Все типы</option>
                  <option value="crossword">Кроссворды</option>
                  <option value="scanword">Сканворды</option>
                </select>
              </label>
              <label className="filter-field">
                <span className="visually-hidden">Сложность</span>
                <select value={difficultyFilter} onChange={(event) => setDifficultyFilter(event.target.value)}>
                  <option value="all">Любая сложность</option>
                  <option value="easy">Лёгкая</option>
                  <option value="medium">Средняя</option>
                  <option value="hard">Сложная</option>
                </select>
              </label>
            </div>
            <div className="puzzle-list">{renderPuzzleCards(pagePuzzles)}</div>
          </section>
        </>
      )}

      {activeTab === 'create' && (
        <PuzzleBuilder
          key={editingPuzzle?.id ?? 'new'}
          isAuthenticated={isAuthenticated}
          puzzle={editingPuzzle}
          onCreated={handleCreated}
          onUpdated={handleUpdated}
          onCancel={() => setEditingPuzzle(null)}
          onPlay={setPlayingPuzzleId}
          onLogin={() => setActiveTab('profile')}
        />
      )}

      {activeTab === 'chat' && (
        isAuthenticated ? (
          <RealtimeRoom
            puzzles={puzzles}
            isAuthenticated={isAuthenticated}
            displayName={profile?.displayName}
          />
        ) : (
          <section className="panel gate-card">
            <span className="gate-icon" aria-hidden="true">✦</span>
            <div>
              <span className="eyebrow">Сообщество</span>
              <h2>Войдите, чтобы присоединиться к обсуждению</h2>
              <p>Чат привязан к головоломкам, а история и имя участника сохраняются за вашим аккаунтом.</p>
            </div>
            <button className="button button-primary" type="button" onClick={() => setActiveTab('profile')}>
              Перейти ко входу
            </button>
          </section>
        )
      )}

      {activeTab === 'admin' && profile?.role === 'admin' && (
        <AdminPanel currentUser={profile} onPublicDataChanged={refreshAccountData} />
      )}

      {activeTab === 'profile' && (
        <section className="account-page">
          {isAuthenticated ? (
            <>
              <div className="profile-card">
                <div className="profile-cover">
                  <span className="profile-avatar">{profile?.displayName?.[0]?.toLocaleUpperCase('ru') || '…'}</span>
                  <div>
                    <span className="eyebrow">{profile?.role === 'admin' ? 'Администратор' : 'Участник сообщества'}</span>
                    <h2>{profile?.displayName || 'Загружаем профиль…'}</h2>
                    <p>{profile?.email || 'Получаем данные аккаунта'}</p>
                  </div>
                </div>
                <div className="profile-stats" aria-label="Статистика профиля">
                  {[
                    ['Создано', profile?.statistics?.created ?? 0],
                    ['Опубликовано', profile?.statistics?.published ?? 0],
                    ['На проверке', profile?.statistics?.pending ?? 0],
                    ['Разгадано сеток', profile?.statistics?.completed ?? 0],
                    ['Разгадано слов', profile?.statistics?.wordsSolved ?? 0],
                  ].map(([label, value]) => (
                    <div className="profile-stat" key={label}>
                      <strong>{value}</strong>
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
              </div>
              <section className="panel settings-panel">
                <div className="section-heading">
                  <div><span className="eyebrow">Персонализация</span><h2>Настройки профиля</h2></div>
                </div>
                <form className="profile-form" onSubmit={handleProfileSubmit}>
                  <label>
                    <span>Отображаемое имя</span>
                    <input
                      value={profileName}
                      onChange={(event) => setProfileName(event.target.value)}
                      maxLength={40}
                      required
                    />
                  </label>
                  <button className="button button-primary" type="submit" disabled={profileSaving || !profile}>
                    {profileSaving ? 'Сохраняем…' : 'Сохранить имя'}
                  </button>
                  <button className="button button-quiet" type="button" onClick={handleLogout}>Выйти из аккаунта</button>
                </form>
              </section>
            </>
          ) : (
            <section className="panel auth-card">
              <div className="auth-card-intro">
                <span className="auth-illustration" aria-hidden="true">К</span>
                <span className="eyebrow">Ваша мастерская рядом</span>
                <h2>{authMode === 'login' ? 'С возвращением' : 'Создайте аккаунт'}</h2>
                <p>Войдите, чтобы создавать головоломки, сохранять прогресс и общаться.</p>
              </div>
              <div className="auth-card-form">
                <div className="auth-switch" role="tablist" aria-label="Действие с аккаунтом">
                  <button
                    className={authMode === 'login' ? 'active' : ''}
                    type="button"
                    role="tab"
                    aria-selected={authMode === 'login'}
                    onClick={() => { setAuthMode('login'); setAuthMessage(''); setAuthError(''); }}
                  >Войти</button>
                  <button
                    className={authMode === 'register' ? 'active' : ''}
                    type="button"
                    role="tab"
                    aria-selected={authMode === 'register'}
                    onClick={() => { setAuthMode('register'); setAuthMessage(''); setAuthError(''); }}
                  >Регистрация</button>
                </div>
                <form className="auth-form" onSubmit={handleAuthSubmit}>
                  {authMode === 'register' && (
                    <label>
                      <span>Имя в приложении</span>
                      <input
                        value={authForm.displayName}
                        onChange={(event) => setAuthForm((current) => ({ ...current, displayName: event.target.value }))}
                        placeholder="Например, Анна"
                        autoComplete="nickname"
                        maxLength={40}
                        required
                      />
                    </label>
                  )}
                  <label>
                    <span>Email</span>
                    <input
                      type="email"
                      value={authForm.email}
                      onChange={(event) => setAuthForm((current) => ({ ...current, email: event.target.value }))}
                      placeholder="name@example.com"
                      autoComplete="email"
                      required
                    />
                  </label>
                  <label>
                    <span>Пароль</span>
                    <input
                      type="password"
                      value={authForm.password}
                      onChange={(event) => setAuthForm((current) => ({ ...current, password: event.target.value }))}
                      placeholder={authMode === 'register' ? 'Не менее 10 символов' : 'Ваш пароль'}
                      autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                      minLength={authMode === 'register' ? 10 : undefined}
                      required
                    />
                    {authMode === 'register' && <small>Нужны строчная и заглавная буквы, цифра и спецсимвол.</small>}
                  </label>
                  <button className="button button-primary" type="submit" disabled={authLoading}>
                    {authLoading ? 'Подождите…' : authMode === 'login' ? 'Войти в аккаунт' : 'Создать аккаунт'}
                  </button>
                </form>
                {authMessage && <p className="feedback success" role="status">{authMessage}</p>}
                {authError && <p className="feedback error" role="alert">{authError}</p>}
              </div>
            </section>
          )}
        </section>
      )}

      <footer className="page-footer">
        <span>Клетка</span> · Создавайте, разгадывайте, делитесь.
      </footer>
    </main>
  );
}

export default App;
