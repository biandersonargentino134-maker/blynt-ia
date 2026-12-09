import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, Trash2, Wrench, AlertTriangle } from 'lucide-react';
import { PageHeader, BUTTON_SECONDARY } from '../components/ui.jsx';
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
    if (p.type === 'bold') return <strong key={i} className="font-semibold">{p.text}</strong>;
    if (p.type === 'code') return <code key={i} className="break-all rounded bg-surface-2 px-1 py-0.5 text-xs text-brand">{p.text}</code>;
    return <span key={i}>{p.text}</span>;
  });
}

function Markdown({ text }) {
  return (
    <div className="space-y-2.5 text-[0.95rem] leading-relaxed">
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
    <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted">
      <Wrench size={12} aria-hidden="true" />
      <span>Dados consultados:</span>
      {tools.map((t, i) => (
        <span key={i} className={`rounded-full px-2.5 py-0.5 font-medium ${t.ok ? 'bg-brand/15 text-brand' : 'bg-down/15 text-down'}`}>
          {TOOL_LABELS[t.name] ?? t.name}{t.ok ? '' : ' (falhou)'}
        </span>
      ))}
    </div>
  );
}

// Avatar do agente: o mesmo quadrado com o espectro do logo.
function AgentMark({ className = '' }) {
  return (
    <span
      aria-hidden="true"
      className={`block h-7 w-7 shrink-0 rounded-[8px] ${className}`}
      style={{ background: 'linear-gradient(135deg, #9945ff 0%, #00d4ff 55%, #14f195 100%)' }}
    />
  );
}

function Bubble({ message }) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-brand-fill px-4 py-2.5 text-[0.95rem] text-brand-ink">
          {message.text}
        </p>
      </div>
    );
  }
  return (
    <div className="flex gap-3">
      <AgentMark className="mt-1" />
      <div
        className={`min-w-0 max-w-[90%] rounded-2xl rounded-tl-md border px-4 py-3 ${
          message.error ? 'border-down/40 bg-down/5' : 'border-line bg-surface'
        }`}
      >
        {message.error ? (
          <p className="whitespace-pre-wrap break-words text-sm text-down">
            <AlertTriangle size={14} className="mr-1 inline align-[-2px]" aria-hidden="true" />
            {message.text}
          </p>
        ) : (
          <>
            <Markdown text={message.text} />
            <ToolChips tools={message.tools} />
          </>
        )}
      </div>
    </div>
  );
}

function Thinking() {
  return (
    <div className="flex gap-3" role="status" aria-live="polite">
      <AgentMark className="mt-1 animate-pulse" />
      <div className="rounded-2xl rounded-tl-md border border-line bg-surface px-4 py-3 text-sm text-muted">
        <span className="mr-2 inline-flex gap-1 align-middle">
          {[0, 150, 300].map((d) => <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-fill" style={{ animationDelay: `${d}ms` }} />)}
        </span>
        Consultando os dados. Pode levar alguns segundos.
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
        title="Agente"
        description="Pergunte sobre o mercado, sua carteira Solana ou os riscos dela. O agente busca os dados reais antes de responder e não dá recomendação de compra ou venda."
        actions={messages.length > 0 && (
          <button onClick={clear} className={`${BUTTON_SECONDARY} flex items-center gap-1.5 hover:border-down hover:text-down`}>
            <Trash2 size={14} aria-hidden="true" /> Limpar conversa
          </button>
        )}
      />

      <div className="min-h-[20rem] space-y-5" aria-live="polite">
        {messages.length === 0 && !sending && (
          <div className="py-6">
            <AgentMark className="h-10 w-10 rounded-xl" />
            <h2 className="mt-4 text-2xl font-semibold">O que você quer saber?</h2>
            <p className="mt-1 text-sm text-muted">Escolha uma pergunta pra começar ou escreva a sua.</p>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((q) => (
                <button
                  key={q}
                  onClick={() => send(q)}
                  className="rounded-xl border border-line bg-surface px-4 py-3 text-left text-sm transition-all duration-200 ease-out hover:-translate-y-0.5 hover:border-brand hover:shadow-[0_0_18px_-8px_var(--color-brand)] active:translate-y-0 active:scale-[0.98]"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) => <Bubble key={m.id} message={m} />)}
        {sending && <Thinking />}
        <div ref={endRef} />
      </div>

      {/* O fundo "fosco" atrás da caixa (pra cobrir mensagens rolando por baixo) usa uma máscara
          de opacidade (mask-image) em vez de um retângulo sólido — assim ele esmaece suavemente
          por cima, sem aquela borda reta/quadrada brigando com o card arredondado logo abaixo. */}
      <form
        onSubmit={(e) => { e.preventDefault(); send(input); }}
        className="sticky bottom-16 mt-8 pb-3 pt-6 backdrop-blur md:bottom-0"
        style={{
          background: 'linear-gradient(to bottom, transparent, var(--color-bg) 28px, var(--color-bg))',
          maskImage: 'linear-gradient(to bottom, transparent, black 28px)',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent, black 28px)',
        }}
      >
        <div className="rounded-3xl border border-line bg-surface p-4 transition-shadow duration-200 focus-within:border-brand focus-within:shadow-[0_0_0_3px_color-mix(in_oklab,var(--color-brand)_30%,transparent)]">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value.slice(0, MAX_MESSAGE_CHARS))}
            onKeyDown={onKeyDown}
            rows={2}
            placeholder="Pergunte sobre preços, riscos ou sua carteira"
            aria-label="Pergunta para o agente"
            style={{ outline: 'none' }}
            className="block w-full resize-none bg-transparent px-2 py-2 text-[0.95rem] placeholder:text-muted"
          />
          <div className="flex items-center justify-between gap-3 px-2 pt-3">
            {address ? (
              <label className="flex min-w-0 cursor-pointer items-center gap-2 text-xs text-muted">
                <input type="checkbox" checked={useWalletCtx} onChange={(e) => setUseWalletCtx(e.target.checked)} className="accent-brand" />
                <span className="truncate">Usar minha carteira <span className="font-mono text-fg">{shortAddress(address)}</span></span>
              </label>
            ) : (
              <span className="text-xs text-muted">
                Pra perguntar da sua carteira, informe o endereço em <Link to="/wallet" className="text-brand hover:underline">Carteira</Link>.
              </span>
            )}
            <div className="flex shrink-0 items-center gap-3">
              <span className="text-xs text-muted">{input.length}/{MAX_MESSAGE_CHARS}</span>
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-fill text-brand-ink transition-all duration-200 ease-out hover:brightness-110 hover:shadow-[0_0_16px_-4px_var(--color-brand)] active:scale-90 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:shadow-none"
                aria-label="Enviar pergunta"
              >
                <ArrowUp size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
        <p className="mt-2 text-xs text-muted">
          Enter envia, Shift+Enter quebra a linha. Só o endereço público da carteira é enviado. As respostas são geradas por IA a partir de dados da CoinGecko e da Solana, podem conter erros e não são recomendação financeira.
        </p>
      </form>
    </section>
  );
}
