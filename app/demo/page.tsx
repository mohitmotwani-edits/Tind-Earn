import { AuthForm } from '@/components/forms/auth-form';
import { demoEnabled } from '@/lib/auth/session';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Investor demo' };
export default function DemoPage() {
  return <AuthForm demo={demoEnabled()} />;
}
