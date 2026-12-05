import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Send, Trash2, Bot, User, Wrench, AlertTriangle } from 'lucide-react';
import { PageHeader, Card } from '../components/ui.jsx';
import { useWallet } from '../context/WalletContext.jsx';
import { askAgent } from '../services/api.js';
import { buildHistory, describeAgentError, TOOL_LABELS, MAX_MESSAGE_CHARS, MAX_STORED_MESSAGES } from '../utils/chat.js';
import { parseMarkdown } from '../utils/markdown.js';
import { shortAddress } from '../utils/format.js';

const STORAGE_KEY = 'blynt:agent-chat';
const SUGGESTIONS = [
  'Qual o preço do Bitcoin e do Solana agora?',
  'Quais são os principais riscos do mercado hoje?',
  'Explique os riscos da minha carteira.',
  'Como está a concentração do meu portfólio?',
];

function loadChat() {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveChat(messages) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-MAX_STORED_MESSAGES)));
  } catch {
    // armazenamento indisponível
  }
}

function Inline({ parts }) {
  return parts.map((p, i) => {
    if (p.type === 'bold') return <strong key={i} className="font-semibold text-white">{p.text}</strong>;
    if (p.type === 'code') return <code key={i} className="break-all rounded bg-surface-2 px-1 py-0.5 text-xs text-neon">{p.text}</code>;
    return <span key={i}>{p.text}</span>;
  });
}

function Markdown({ text }) {
  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {parseMarkdown(text).map((b, i) => {
        if (b.type === 'ul') return <ul key={i} className="list-disc space-y-1 pl-5">{b.items.map((it, j) => <li key={j}><Inline parts={it} /></li>)}</ul>;
        if (b.type === 'ol') return <ol key={i} className="list-decimal space-y-1 pl-5">{b.items.map((it, j) => <li key={j}><Inline parts={it} /></li>)}</ol>;
        return <p key={i}>{b.lines.map((l, j) => <span key={j}>{j > 0 && <br />}<Inline parts={l} /></span>)}</p>;
      })}
    </div>
  );
}

function ToolChips({ tools }) {
  if (!tools?.length) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-2 text-xs text-muted">
      <Wrench size={12} aria-hidden="true" />
      <span>Dados consultados:</span>
      {tools.map((t, i) => (
        <span key={i} className={`rounded-full border px-2 py-0.5 ${t.ok ? 'border-neon/40 text-neon' : 'border-red-500/40 text-red-300'}`}>
          {TOOL_LABELS[t.name] ?? t.name}{t.ok ? '' : ' (falhou)'}
        </span>
      ))}
    </div>
  );
}

function Bubble({ message }) {
  const isUser = message.role === 'user';
  return (
    <div className={`flex gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
      <div className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${isUser ? 'border-line text-muted' : 'border-neon/40 text-neon'}`}>
        {isUser ? <User size={16} aria-hidden="true" /> : <Bot size={16} aria-hidden="true" />}
      </div>
      <div
        className={`min-w-0 max-w-[85%] rounded-2xl border px-4 py-3 ${
          isUser ? 'border-line bg-surface-2' : message.error ? 'border-red-500/40 bg-red-500/5 text-red-200' : 'border-line bg-surface'
        }`}
      >
        {isUser || message.error ? (
          <p className="whitespace-pre-wrap break-words text-sm">
            {message.error && <AlertTriangle size={14} className="mr-1 inline align-[-2px]" aria-hidden="true" />}
            {message.text}
          </p>
        ) : (
          <Markdown text={message.text} />
        )}
        {!isUser && !message.error && <ToolChips tools={message.tools} />}
      </div>
    </div>
  );
}

function Thinking() {
  return (
    <div className="flex gap-3" role="status" aria-live="polite">
      <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-neon/40 text-neon"><Bot size={16} aria-hidden="true" /></div>
      <div className="rounded-2xl border border-line bg-surface px-4 py-3 text-sm text-muted">
        <span className="mr-2 inline-flex gap-1 align-middle">
          {[0, 150, 300].map((d) => <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-neon" style={{ animationDelay: `${d}ms` }} />)}
        </span>
        Consultando dados e pensando… pode levar alguns segundos.
      </div>
    </div>
  );
}

export default function Agent() {
  const { address } = useWallet();
  const [messages, setMessages] = useState(loadChat);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [useWalletCtx, setUseWalletCtx] = useState(true);
  const abortRef = useRef(null);
  const endRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => { saveChat(messages); }, [messages]);
  useEffect(() => { endRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' }); }, [messages, sending]);

  const send = useCallback(async (raw) => {
    const text = raw.trim();
    if (!text || sending) return;
    const history = buildHistory(messages);
    setMessages((prev) => [...prev, { id: `${Date.now()}-u`, role: 'user', text }]);
    setInput('');
    setSending(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await askAgent({ message: text, address: useWalletCtx && address ? address : undefined, history }, { signal: controller.signal });
      setMessages((prev) => [...prev, { id: `${Date.now()}-a`, role: 'assistant', text: res.answer, tools: res.toolsUsed }]);
    } catch (err) {
      if (err.name === 'AbortError') return;
      setMessages((prev) => [...prev, { id: `${Date.now()}-e`, role: 'assistant', error: true, text: describeAgentError(err) }]);
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  }, [messages, sending, useWalletCtx, address]);

  function clear() {
    abortRef.current?.abort();
    setMessages([]);
    setSending(false);
  }

  function onKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send(input);
    }
  }

  return (
    <section className="mx-auto flex max-w-3xl flex-col">
      <PageHeader
        module="Módulo 04"
        title="Agente de IA"
        description="Pergunte sobre mercado, sua carteira Solana e riscos. O agente consulta dados reais antes de responder e não dá recomendação financeira."
        actions={messages.length > 0 && (
          <button onClick={clear} className="flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-sm text-muted hover:border-red-400 hover:text-red-300">
            <Trash2 size={14} aria-hidden="true" /> Limpar conversa
          </button>
        )}
      />

      <Card className="p-3 text-xs text-muted">
        {address ? (
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={useWalletCtx} onChange={(e) => setUseWalletCtx(e.target.checked)} className="accent-[#39ff88]" />
            Usar minha carteira <span className="font-mono">{shortAddress(address)}</span> nas respostas (somente o endereço público é enviado)
          </label>
        ) : (
          <span>Nenhuma carteira informada. Para perguntar sobre a sua, informe o endereço público em <Link to="/wallet" className="text-neon hover:underline">Carteira</Link>.</span>
        )}
      </Card>

      <div className="mt-4 min-h-[18rem] space-y-4" aria-live="polite">
        {messages.length === 0 && !sending && (
          <div className="rounded-2xl border border-dashed border-line p-6 text-center">
            <Bot size={28} className="mx-auto text-neon" aria-hidden="true" />
            <p className="mt-2 text-sm text-muted">Comece com uma pergunta:</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((q) => (
                <button key={q} onClick={() => send(q)} className="rounded-full border border-line px-3 py-1.5 text-xs text-muted hover:border-neon hover:text-neon">{q}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) => <Bubble key={m.id} message={m} />)}
        {sending && <Thinking />}
        <div ref={endRef} />
      </div>

      <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="sticky bottom-0 mt-4 border-t border-line bg-bg/95 pb-2 pt-3 backdrop-blur">
        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value.slice(0, MAX_MESSAGE_CHARS))}
            onKeyDown={onKeyDown}
            rows={2}
            placeholder="Pergunte sobre preços, riscos ou sua carteira…"
            aria-label="Pergunta para o agente"
            className="min-h-[3rem] flex-1 resize-none rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-neon"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="flex h-12 items-center gap-2 rounded-xl bg-neon px-4 text-sm font-semibold text-black disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Send size={16} aria-hidden="true" /> Enviar
          </button>
        </div>
        <p className="mt-1 flex justify-between text-xs text-muted">
          <span>Enter envia · Shift+Enter quebra a linha</span>
          <span>{input.length}/{MAX_MESSAGE_CHARS}</span>
        </p>
        <p className="mt-2 text-xs text-muted">Respostas geradas por IA a partir de dados da CoinGecko e da Solana. Podem conter erros e não são recomendação financeira.</p>
      </form>
    </section>
  );
}
