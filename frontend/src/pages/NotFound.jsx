import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

export default function NotFound() {
  const { t } = useTranslation();
  return (
    <section className="mx-auto max-w-3xl text-center">
      <h1 className="text-3xl font-semibold">{t('notFound.title')}</h1>
      <Link to="/" className="mt-4 inline-block text-brand hover:underline">{t('notFound.backHome')}</Link>
    </section>
  );
}
