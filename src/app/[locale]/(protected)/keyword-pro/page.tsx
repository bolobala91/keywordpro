'use client';

import { ResearchConsole } from '@/components/research-console/ResearchConsole';
import { useBreadcrumbs } from '@/contexts/breadcrumb-context';
import { Suspense, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';

export default function ResearchDashboardPage() {
  return <Suspense><ResearchDashboard /></Suspense>;
}

function ResearchDashboard() {
  const searchParams = useSearchParams();
  const provider = searchParams.get('provider') === 'google_ads' ? 'google_ads' : undefined;
  const { setBreadcrumbs } = useBreadcrumbs();

  useEffect(() => {
    setBreadcrumbs([{ label: 'Keyword research', isCurrentPage: true }]);
  }, [setBreadcrumbs]);

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      <ResearchConsole key={provider ?? 'default'} initialProvider={provider} mode="article" />
    </div>
  );
}
