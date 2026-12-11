'use client';

import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { useApp } from '@/features/demo/appContext';

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { role, signedIn } = useApp();
  if (!signedIn || role !== 'admin') redirect('/login');
  return children;
}
