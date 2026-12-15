import { useEffect, useState } from 'react';

/** Relógio atualizado a cada segundo alinhado ao minuto (para o cabeçalho). */
export function useClock(intervalMs = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
