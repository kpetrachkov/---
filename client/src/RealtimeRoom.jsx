import React, { useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { TOKEN_STORAGE_KEY } from './api.js';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;
const MAX_MESSAGE_LENGTH = 500;

function formatTime(value) {
  return new Intl.DateTimeFormat('ru', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function appendUniqueMessage(messages, message) {
  if (messages.some((item) => item._id === message._id)) return messages;
  return [...messages, message].slice(-100);
}

function participantLabel(count) {
  const lastTwoDigits = count % 100;
  if (lastTwoDigits >= 11 && lastTwoDigits <= 14) return 'участников';
  if (count % 10 === 1) return 'участник';
  if (count % 10 >= 2 && count % 10 <= 4) return 'участника';
  return 'участников';
}

export default function RealtimeRoom({ puzzles, isAuthenticated, displayName }) {
  const socket = useMemo(
    () => io(SOCKET_URL, { autoConnect: false, reconnection: true }),
    [],
  );
  const [puzzleId, setPuzzleId] = useState('');
  const [joinedPuzzle, setJoinedPuzzle] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState('connecting');
  const [roomStatus, setRoomStatus] = useState('');
  const [error, setError] = useState('');
  const [messageText, setMessageText] = useState('');
  const [messages, setMessages] = useState([]);
  const [activity, setActivity] = useState([]);
  const [onlineCount, setOnlineCount] = useState(0);
  const joinedRef = useRef(false);

  useEffect(() => {
    function onConnect() {
      setConnectionStatus('connected');
      setError('');
      if (joinedRef.current) {
        setRoomStatus('Соединение восстановлено. Нажмите «Войти в комнату» ещё раз.');
        setJoinedPuzzle(null);
        joinedRef.current = false;
      }
    }

    function onDisconnect() {
      setConnectionStatus('disconnected');
      setJoinedPuzzle(null);
      setOnlineCount(0);
      joinedRef.current = false;
    }

    function onConnectError(connectError) {
      setConnectionStatus('disconnected');
      setError(`Не удалось подключиться к Socket.IO: ${connectError.message}`);
    }

    function onMessage(message) {
      setMessages((currentMessages) => appendUniqueMessage(currentMessages, message));
    }

    function onUserJoined(event) {
      setActivity((currentActivity) =>
        [...currentActivity, `${event.userName} вошёл(ла) в комнату`].slice(-8),
      );
    }

    function onUserLeft(event) {
      setActivity((currentActivity) =>
        [...currentActivity, `${event.userName} покинул(а) комнату`].slice(-8),
      );
    }

    function onPresence(event) {
      setOnlineCount(event.online);
    }

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('puzzle:message', onMessage);
    socket.on('puzzle:user-joined', onUserJoined);
    socket.on('puzzle:user-left', onUserLeft);
    socket.on('puzzle:presence', onPresence);
    socket.connect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('puzzle:message', onMessage);
      socket.off('puzzle:user-joined', onUserJoined);
      socket.off('puzzle:user-left', onUserLeft);
      socket.off('puzzle:presence', onPresence);
      socket.disconnect();
    };
  }, [socket]);

  useEffect(() => {
    if (isAuthenticated || !joinedRef.current) return;
    socket.emit('puzzle:leave');
    joinedRef.current = false;
    setJoinedPuzzle(null);
    setMessages([]);
    setOnlineCount(0);
    setRoomStatus('Вы вышли из аккаунта и покинули комнату.');
  }, [isAuthenticated, socket]);

  useEffect(() => {
    if (!puzzleId && puzzles.length > 0) setPuzzleId(puzzles[0].id);
  }, [puzzleId, puzzles]);

  function joinRoom(event) {
    event.preventDefault();
    setError('');
    setRoomStatus('');

    const token = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token || !isAuthenticated) {
      setError('Чтобы войти в чат, сначала войдите в аккаунт.');
      return;
    }
    if (connectionStatus !== 'connected') {
      setError('Сначала дождитесь подключения к Socket.IO серверу.');
      return;
    }

    socket.timeout(8000).emit(
      'puzzle:join',
      { puzzleId, token },
      (timeoutError, response) => {
        if (timeoutError) {
          setError('Сервер не ответил вовремя. Проверьте, что Socket.IO сервер запущен.');
          return;
        }
        if (!response?.ok) {
          setError(response?.error || 'Не удалось войти в комнату.');
          return;
        }

        joinedRef.current = true;
        setJoinedPuzzle(response.puzzle);
        setMessages(response.messages);
        setOnlineCount(response.online);
        setActivity([]);
        setRoomStatus(`Вы вошли в комнату «${response.puzzle.title}».`);
      },
    );
  }

  function leaveRoom() {
    socket.timeout(5000).emit('puzzle:leave', (timeoutError, response) => {
      if (timeoutError || !response?.ok) {
        setError('Не удалось корректно покинуть комнату.');
        return;
      }
      joinedRef.current = false;
      setJoinedPuzzle(null);
      setMessages([]);
      setOnlineCount(0);
      setRoomStatus('Вы покинули комнату.');
    });
  }

  function sendMessage(event) {
    event.preventDefault();
    const text = messageText.trim();
    if (!text || text.length > MAX_MESSAGE_LENGTH || !joinedPuzzle) return;

    setError('');
    socket.timeout(8000).emit('puzzle:message', { text }, (timeoutError, response) => {
      if (timeoutError) {
        setError('Сервер не ответил на отправку сообщения.');
      } else if (!response?.ok) {
        setError(response?.error || 'Не удалось отправить сообщение.');
      } else {
        setMessageText('');
      }
    });
  }

  return (
    <section className="realtime-panel" aria-label="Общение в реальном времени">
      <div className="realtime-heading">
        <div>
          <span className="eyebrow">Общение</span>
          <h2>Комната головоломки</h2>
          <p>Обсуждайте подсказки с другими участниками в реальном времени. Для входа нужен аккаунт.</p>
        </div>
        <span className={`connection-badge ${connectionStatus}`}>
          <span aria-hidden="true" />
          {connectionStatus === 'connected' ? 'Сервер на связи' : 'Нет соединения'}
        </span>
      </div>

      <form className="room-controls" onSubmit={joinRoom}>
        <div className="room-identity">
          <span>Участник</span>
          <strong>{displayName || 'Загрузка профиля…'}</strong>
        </div>
        {puzzles.length > 0 ? (
          <label className="field">
            <span>Комната (головоломка)</span>
            <select value={puzzleId} onChange={(event) => setPuzzleId(event.target.value)} required>
              {puzzles.map((puzzle) => (
                <option key={puzzle.id} value={puzzle.id}>{puzzle.title}</option>
              ))}
            </select>
          </label>
        ) : (
          <label className="field">
            <span>ID головоломки MongoDB</span>
            <input
              value={puzzleId}
              onChange={(event) => setPuzzleId(event.target.value)}
              placeholder="ObjectId из MongoDB"
              required
            />
          </label>
        )}
        <button className="button button-primary" type="submit" disabled={connectionStatus !== 'connected'}>
          Войти в комнату
        </button>
        {joinedPuzzle && (
          <button className="button button-quiet" type="button" onClick={leaveRoom}>
            Покинуть
          </button>
        )}
      </form>

      {roomStatus && <p className="room-status" role="status">{roomStatus}</p>}
      {error && <p className="feedback error" role="alert">{error}</p>}

      <div className="chat-layout">
        <div className="chat-main">
          <div className="chat-room-info">
            <strong>{joinedPuzzle ? joinedPuzzle.title : 'Выберите головоломку и войдите в комнату'}</strong>
            {joinedPuzzle && <span>{onlineCount} {participantLabel(onlineCount)} онлайн</span>}
          </div>
          <div className="chat-messages" aria-live="polite">
            {messages.length === 0 ? (
              <p className="chat-empty">
                {joinedPuzzle ? 'Пока сообщений нет. Начните обсуждение!' : 'Сообщения появятся после входа в комнату.'}
              </p>
            ) : messages.map((message) => (
              <article className="chat-message" key={message._id}>
                <div>
                  <strong>{message.userName}</strong>
                  <time dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
                </div>
                <p>{message.text}</p>
              </article>
            ))}
          </div>
          <form className="chat-compose" onSubmit={sendMessage}>
            <input
              value={messageText}
              onChange={(event) => setMessageText(event.target.value)}
              maxLength={MAX_MESSAGE_LENGTH}
              placeholder={joinedPuzzle ? 'Напишите сообщение…' : 'Сначала войдите в комнату'}
              aria-label="Текст сообщения"
              disabled={!joinedPuzzle}
            />
            <button
              className="button button-primary"
              type="submit"
              disabled={!joinedPuzzle || !messageText.trim()}
            >
              Отправить
            </button>
          </form>
          <small className="message-limit">{messageText.length}/{MAX_MESSAGE_LENGTH} символов</small>
        </div>

        <aside className="chat-activity" aria-label="Уведомления комнаты">
          <strong>События комнаты</strong>
          {activity.length === 0 ? (
            <p>Здесь появятся уведомления о входе и выходе участников.</p>
          ) : (
            <ul>
              {activity.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}
            </ul>
          )}
        </aside>
      </div>
      <p className="realtime-note">
        История хранится в MongoDB. Сервер проверяет JWT и доступ к головоломке; имя в чате берётся из вашего профиля.
      </p>
    </section>
  );
}
