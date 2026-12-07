import { AuthForm } from '@/components/forms/auth-form';
import { demoEnabled } from '@/lib/auth/session';
export const dynamic='force-dynamic';
export default function Login(){return <AuthForm demo={demoEnabled()}/>;}
