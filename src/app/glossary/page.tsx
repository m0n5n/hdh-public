import type { Metadata } from 'next';
import { Glossary } from '@/features/glossary/components/Glossary';

export const metadata: Metadata = { title: '용어 사전 · HDH' };

export default function Page() {
  return <Glossary />;
}
