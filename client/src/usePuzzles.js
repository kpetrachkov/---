import { useCallback, useEffect, useState } from 'react';
import { fetchPuzzles } from './api.js';

export function usePuzzles() {
  const [puzzles, setPuzzles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadNumber, setReloadNumber] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError('');

      try {
        const result = await fetchPuzzles({ signal: controller.signal });
        setPuzzles(result);
      } catch (requestError) {
        if (requestError.name !== 'AbortError') {
          setError(requestError.message);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    load();
    return () => controller.abort();
  }, [reloadNumber]);

  const retry = useCallback(() => {
    setReloadNumber((currentNumber) => currentNumber + 1);
  }, []);

  return { puzzles, setPuzzles, loading, error, retry };
}
