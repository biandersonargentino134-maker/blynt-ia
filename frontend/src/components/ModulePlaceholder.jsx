import { navItems } from '../config/navigation.js';

export default function ModulePlaceholder({ path }) {
  const { label, module, description, icon: Icon } = navItems.find((i) => i.path === path);
  return (
    <section className="mx-auto max-w-3xl">
      <p className="mb-2 text-xs uppercase tracking-widest text-neon">{module}</p>
      <h1 className="text-3xl font-semibold tracking-tight">{label}</h1>
      <p className="mt-2 text-muted">{description}</p>
      <div className="mt-8 flex items-center gap-4 rounded-xl border border-line bg-surface p-6">
        <Icon size={28} className="text-neon" />
        <div>
          <p className="font-medium">Em desenvolvimento</p>
          <p className="text-sm text-muted">Este módulo ainda não foi implementado.</p>
        </div>
      </div>
    </section>
  );
}
