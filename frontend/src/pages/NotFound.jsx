import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <section className="mx-auto max-w-3xl text-center">
      <h1 className="text-3xl font-semibold">Página não encontrada</h1>
      <Link to="/" className="mt-4 inline-block text-brand hover:underline">Voltar ao início</Link>
    </section>
  );
}
