import { notFound, redirect } from 'next/navigation';
export default async function WorkspaceRoot({ params }: { params: Promise<{ role: string }> }) {
  const { role } = await params;
  if (!['student', 'business', 'admin'].includes(role)) notFound();
  redirect(`/${role}/dashboard`);
}
