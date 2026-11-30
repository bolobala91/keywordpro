import { localeRedirect } from '@/i18n/navigation';
import { Routes } from '@/routes';

export default async function KeywordPlannerPage({ params }: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  localeRedirect({ href: `${Routes.KeywordPro}?provider=google_ads`, locale });
}
