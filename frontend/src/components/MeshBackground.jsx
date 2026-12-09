// Fundo decorativo: 3 manchas de cor desfocadas (roxo Solana, ciano, verde), se movendo bem
// devagar atrás do conteúdo da página. Puramente visual — `aria-hidden` e `pointer-events-none`,
// nunca intercepta clique nem é lido por leitor de tela. Opacidade e movimento ficam discretos de
// propósito (ver index.css) para não competir com os dados.
export default function MeshBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <span
        className="mesh-blob mesh-blob--a -left-[10%] -top-[10%] h-[60vmax] w-[60vmax]"
        style={{ background: 'var(--color-brand)', opacity: 'var(--mesh-opacity-a)' }}
      />
      <span
        className="mesh-blob mesh-blob--b -right-[15%] top-[5%] h-[55vmax] w-[55vmax]"
        style={{ background: 'var(--color-brand-2)', opacity: 'var(--mesh-opacity-b)' }}
      />
      <span
        className="mesh-blob mesh-blob--c -bottom-[20%] left-[15%] h-[50vmax] w-[50vmax]"
        style={{ background: 'var(--color-up)', opacity: 'var(--mesh-opacity-c)' }}
      />
    </div>
  );
}
