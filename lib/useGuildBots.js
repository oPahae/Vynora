import { useCallback, useEffect, useState } from 'react';
import { useSocket } from '@/lib/socketContext';

// Bots installes dans un serveur (commandes /) : charge la liste et la recharge quand un
// administrateur du serveur en ajoute ou en retire un (evenement `guild:bots-updated`).
export default function useGuildBots(guildId) {
  const { socket } = useSocket();
  const [state, setState] = useState({ bots: [], canUse: false, canManage: false, loaded: false });

  const reload = useCallback(async () => {
    try {
      const data = await fetch(`/api/guilds/${guildId}/bots`).then((response) => response.json());
      if (data.success) setState({ bots: data.bots, canUse: data.canUse, canManage: data.canManage, loaded: true });
    } catch (error) {
      // liste inchangee
    }
  }, [guildId]);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    if (!socket) return undefined;
    const onUpdated = (payload) => {
      if (payload && payload.guildId === guildId) reload();
    };
    socket.on('guild:bots-updated', onUpdated);
    return () => socket.off('guild:bots-updated', onUpdated);
  }, [socket, guildId, reload]);

  return { ...state, reload };
}
