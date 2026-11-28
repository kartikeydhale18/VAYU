import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Send, Sparkles, Wind, CheckCircle2, AlertTriangle } from 'lucide-react';
import { API_BASE_URL } from '../services/api';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  routineUpdated?: boolean;
  isError?: boolean;
}

const QUICK_PROMPTS = [
  'Aaj 6 PM ka walk indoor kar de',
  'Metro vs petrol car 10 km ka impact batao',
  'Budget N95 mask options dikhao',
  'Aaj ghar ki khidki kab kholni chahiye?',
];

export const Chat: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromScreen = searchParams.get('from') || 'overview';
  const demoSmog = searchParams.get('demo_smog') === 'true';
  const queryClient = useQueryClient();

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Namaste! I am VAYU. Ask me in English or Hinglish — I can check live CPCB NAQI, swap your routine tasks, or calculate CO₂ & ₹ savings.',
    },
  ]);
  const [input, setInput] = useState('');
  const [statusText, setStatusText] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, statusText]);

  const sendMessage = async (textToSend?: string) => {
    const trimmed = (textToSend ?? input).trim();
    if (!trimmed || isStreaming) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: trimmed };
    const assistantId = `a-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: assistantId, role: 'assistant', text: '' },
    ]);
    if (!textToSend) setInput('');
    setIsStreaming(true);
    setStatusText('Connecting to VAYU Dual-LLM...');

    try {
      const token = localStorage.getItem('vayu_token');
      const response = await fetch(`${API_BASE_URL}/chat/stream`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: trimmed.slice(0, 500),
          from_screen: fromScreen,
          demo_smog: demoSmog,
        }),
      });

      if (!response.ok || !response.body) {
        const errText =
          response.status === 429
            ? 'Rate limit reached (15 messages/min). Please wait a moment and try again.'
            : 'Unable to reach VAYU AI right now. Your dashboard & routines still work normally.';
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, text: errText, isError: true } : m))
        );
        setAnnouncement(errText);
        setStatusText(null);
        setIsStreaming(false);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamedText = '';
      let receivedError = false;
      let announced = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done || controller.signal.aborted || !mountedRef.current) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() || '';

        for (const frame of frames) {
          if (controller.signal.aborted || !mountedRef.current) break;
          let eventType = 'message';
          let dataRaw = '';
          for (const line of frame.split('\n')) {
            if (line.startsWith('event:')) eventType = line.slice(6).trim();
            else if (line.startsWith('data:')) dataRaw += line.slice(5).trim();
          }
          if (!dataRaw) continue;

          try {
            const payload = JSON.parse(dataRaw);
            if (eventType === 'status') {
              setStatusText(payload.message || null);
            } else if (eventType === 'token') {
              setStatusText(null);
              const chunk = payload.text || '';
              streamedText += chunk;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, text: m.text + chunk } : m
                )
              );
            } else if (eventType === 'routine_updated') {
              queryClient.invalidateQueries({ queryKey: ['daily-routine'] });
              queryClient.invalidateQueries({ queryKey: ['weekly-impact'] });
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, routineUpdated: true } : m))
              );
            } else if (eventType === 'error') {
              receivedError = true;
              const errMsg = payload.message || 'AI unavailable.';
              setAnnouncement(errMsg);
              announced = true;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? { ...m, text: errMsg, isError: true }
                    : m
                )
              );
            } else if (eventType === 'done') {
              if (!announced && !receivedError && streamedText.trim()) {
                setAnnouncement(streamedText.trim());
                announced = true;
              }
            }
          } catch {
            // Ignore malformed SSE frame
          }
        }
      }
      if (controller.signal.aborted || !mountedRef.current) return;
      if (!receivedError && !streamedText.trim()) {
        const emptyErr = 'No response received from VAYU AI. Please try again.';
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, text: emptyErr, isError: true } : m))
        );
        setAnnouncement(emptyErr);
      } else if (!announced && !receivedError && streamedText.trim()) {
        setAnnouncement(streamedText.trim());
      }
    } catch (err: unknown) {
      if (
        (err as { name?: string })?.name === 'AbortError' ||
        controller.signal.aborted ||
        !mountedRef.current
      ) {
        return;
      }
      const connErr = 'Connection interrupted. Live CPCB NAQI and manual routines remain operational.';
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                text: connErr,
                isError: true,
              }
            : m
        )
      );
      setAnnouncement(connErr);
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      if (mountedRef.current) {
        setStatusText(null);
        setIsStreaming(false);
      }
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-obsidian-950 dark:text-slate-100 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-obsidian-950/90 backdrop-blur-xl border-b border-slate-200 dark:border-white/[0.07]">
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() =>
              navigate(
                `/dashboard?tab=${encodeURIComponent(fromScreen)}${demoSmog ? '&demo_smog=true' : ''}`
              )
            }
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>

          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg bg-teal-500/10 border border-teal-500/30 flex items-center justify-center">
              <Wind className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
            </div>
            <span className="text-sm font-bold tracking-tight">VAYU AI · Dual-LLM</span>
          </div>

          <span className="text-[11px] font-mono text-teal-600 dark:text-teal-400">
            Hinglish Ready
          </span>
        </div>
      </header>

      {/* Messages */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-6 space-y-4 overflow-y-auto">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed space-y-2 ${
                msg.role === 'user'
                  ? 'bg-slate-900 text-white dark:bg-teal-500 dark:text-slate-950 font-medium'
                  : msg.isError
                  ? 'bg-amber-50 border border-amber-200 text-amber-900 dark:bg-amber-500/10 dark:border-amber-400/30 dark:text-amber-200'
                  : 'bg-slate-100 border border-slate-200 text-slate-800 dark:bg-[#12151E] dark:border-white/10 dark:text-slate-200'
              }`}
            >
              {msg.isError && (
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <AlertTriangle className="h-3.5 w-3.5" /> Notice
                </div>
              )}
              <p className="whitespace-pre-wrap">{msg.text || (isStreaming ? '…' : '')}</p>
              {msg.routineUpdated && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 text-xs font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Today&apos;s routine updated live
                </div>
              )}
            </div>
          </div>
        ))}

        {/* Live SSE status indicator */}
        <div aria-live="polite" className="min-h-[20px]">
          {statusText && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-teal-50 border border-teal-200 text-teal-700 dark:bg-teal-500/10 dark:border-teal-400/30 dark:text-teal-300 text-xs font-mono">
              <Sparkles className="h-3.5 w-3.5 animate-pulse" />
              {statusText}
            </div>
          )}
        </div>
        {/* Screen-reader announcement for completed assistant response */}
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {announcement}
        </div>
        <div ref={bottomRef} />
      </main>

      {/* Quick Prompts + Input */}
      <footer className="sticky bottom-0 bg-white/95 dark:bg-obsidian-950/95 backdrop-blur-xl border-t border-slate-200 dark:border-white/[0.07]">
        <div className="max-w-4xl mx-auto px-4 py-3 space-y-3">
          <div className="flex gap-2 overflow-x-auto no-scrollbar">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={isStreaming}
                onClick={() => sendMessage(q)}
                className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#12151E] hover:border-teal-500 text-xs text-slate-700 dark:text-slate-300 shrink-0 transition"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              maxLength={500}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask in English or Hinglish (max 500 chars)..."
              aria-label="Chat message"
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#12151E] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-teal-500"
            />
            <button
              type="submit"
              disabled={!input.trim() || isStreaming}
              aria-label="Send message"
              className="px-4 py-2.5 rounded-xl bg-slate-900 text-white hover:bg-teal-600 dark:bg-teal-500 dark:hover:bg-teal-400 text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 transition"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      </footer>
    </div>
  );
};

export default Chat;
