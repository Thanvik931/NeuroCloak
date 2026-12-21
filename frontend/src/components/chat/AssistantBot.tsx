import React, { useState, useRef, useEffect } from 'react';
import { apiClient } from '../../api/client';
import { MessageSquare, Send, X, RotateCcw } from 'lucide-react';
import { MarkdownContent } from './MarkdownContent';

interface ChatMessage {
  role: 'bot' | 'user';
  content: string;
  timestamp: Date;
  engine?: string;
}

const QUICK_ACTIONS = [
  { label: 'Models', query: 'Show all AI systems and their accuracy' },
  { label: 'Recent decisions', query: 'Audit the latest decisions' },
  { label: 'Rules', query: 'What governance rules are active?' },
];

const AssistantBot: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([
    {
      role: 'bot',
      content:
        'Ask about registered models, recent decisions, or active rules in MongoDB.',
      timestamp: new Date(),
      engine: 'core',
    },
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [chatHistory, isOpen, isLoading]);

  const executeSend = async (userPrompt: string) => {
    const trimmed = userPrompt.trim();
    if (!trimmed || isLoading) return;

    setMessage('');
    const newHistory = [...chatHistory, { role: 'user' as const, content: trimmed, timestamp: new Date() }];
    setChatHistory(newHistory);
    setIsLoading(true);

    try {
      const historyPayload = newHistory.map((c) => ({
        role: c.role === 'user' ? 'user' : 'model',
        content: c.content,
      }));

      const data = await apiClient('/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
        }),
      });

      setChatHistory((prev) => [
        ...prev,
        {
          role: 'bot',
          content: data.response || 'No response returned.',
          timestamp: new Date(),
          engine: data.engine || 'core',
        },
      ]);
    } catch {
      setChatHistory((prev) => [
        ...prev,
        {
          role: 'bot',
          content: 'Unable to complete query. Ensure you are signed in and the backend API is running.',
          timestamp: new Date(),
          engine: 'error',
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    executeSend(message);
  };

  const handleResetChat = () => {
    setChatHistory([
      {
        role: 'bot',
        content: 'Ask about registered models, recent decisions, or active rules in MongoDB.',
        timestamp: new Date(),
        engine: 'core',
      },
    ]);
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="btn-primary h-11 px-4 shadow-sm"
          aria-label="Open Audit Assistant"
        >
          <MessageSquare className="w-4 h-4" />
          <span>Ask ledger</span>
        </button>
      )}

      {isOpen && (
        <div className="ledger-card w-[420px] max-w-[calc(100vw-2rem)] h-[560px] max-h-[calc(100vh-5rem)] flex flex-col overflow-hidden shadow-lg">
          <div className="bg-[#F3F5F7] px-4 py-3 border-b border-[#D5DAE1] flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-[#17202A] text-sm">Audit assistant</h3>
              <p className="text-xs text-[#52606D]">Queries live MongoDB records</p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleResetChat}
                className="p-1.5 text-[#52606D] hover:text-[#17202A] rounded"
                title="Reset"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-[#52606D] hover:text-[#17202A] rounded"
                aria-label="Close Assistant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FFFFFF]">
            {chatHistory.map((chat, idx) => (
              <div key={idx} className={`flex ${chat.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[90%] p-3 rounded text-sm ${
                    chat.role === 'user'
                      ? 'bg-[#2447B3] text-[#FFFFFF]'
                      : 'bg-[#F3F5F7] border border-[#D5DAE1] text-[#17202A] w-full'
                  }`}
                >
                  {chat.role === 'user' ? (
                    <p className="whitespace-pre-wrap">{chat.content}</p>
                  ) : (
                    <MarkdownContent content={chat.content} />
                  )}
                </div>
              </div>
            ))}
            {isLoading && <div className="text-xs text-[#52606D]">Querying database...</div>}
          </div>

          <div className="px-4 py-2 bg-[#F3F5F7] border-t border-[#D5DAE1] flex gap-1.5 overflow-x-auto">
            {QUICK_ACTIONS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={isLoading}
                onClick={() => executeSend(chip.query)}
                className="btn-secondary text-xs py-1 px-2.5 whitespace-nowrap"
              >
                {chip.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSendMessage} className="p-3 border-t border-[#D5DAE1] bg-[#FFFFFF] flex gap-2">
            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Ask about a decision ID or model..."
              className="input-field flex-1"
            />
            <button type="submit" disabled={!message.trim() || isLoading} className="btn-primary px-3">
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

export default AssistantBot;
