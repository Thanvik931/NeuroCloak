import { useEffect } from 'react';
import { io } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../store/authStore';
import { useSocketStore } from '../store/socketStore';

interface DecisionEvent {
  id?: string;
  status?: string;
  aiSystem?: { name?: string; domain?: string };
  [key: string]: unknown;
}

interface DecisionsCache {
  data: DecisionEvent[];
  meta?: Record<string, unknown>;
}

interface SummaryCache {
  totalDecisions: number;
  activeFlags: number;
  [key: string]: unknown;
}

export const useLiveFeed = () => {
  const queryClient = useQueryClient();
  const token = useAuthStore((state) => state.token);

  useEffect(() => {
    if (!token) {
      useSocketStore.getState().setStatus('disconnected');
      return;
    }

    const rawUrl = (import.meta.env.VITE_API_URL || '').trim();
    const API_BASE = rawUrl
      ? rawUrl.replace(/\/api\/?$/, '').replace(/\/+$/, '')
      : window.location.origin;

    const socket = io(API_BASE, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      reconnectionDelay: 2000,
    });

    socket.on('connect', () => {
      useSocketStore.getState().setStatus('connected');
    });

    socket.io.on('reconnect_attempt', () => {
      useSocketStore.getState().setStatus('reconnecting');
    });

    socket.on('disconnect', () => {
      useSocketStore.getState().setStatus('disconnected');
    });

    socket.on('new_decision', (decision: DecisionEvent) => {
      queryClient.setQueryData<DecisionsCache>(['recent-decisions'], (oldData) => {
        if (!oldData) return oldData;
        const formattedDecision: DecisionEvent = {
          ...decision,
          aiSystem: decision.aiSystem || { name: 'Unknown System', domain: 'unknown' },
        };
        const newDecisions = [formattedDecision, ...oldData.data].slice(0, 10);
        return { ...oldData, data: newDecisions };
      });

      queryClient.setQueryData<SummaryCache>(['analytics-summary'], (oldData) => {
        if (!oldData) return oldData;
        return {
          ...oldData,
          totalDecisions: oldData.totalDecisions + 1,
          activeFlags:
            decision.status === 'FLAGGED' || decision.status === 'BLOCKED'
              ? oldData.activeFlags + 1
              : oldData.activeFlags,
        };
      });
    });

    return () => {
      socket.disconnect();
    };
  }, [token, queryClient]);
};
