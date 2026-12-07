import { currentUser } from '@/lib/auth/session';
import { redirect,notFound } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { WorkspaceProvider } from '@/components/layout/workspace-provider';
export const dynamic='force-dynamic';
export default async function RoleLayout({children,params}:{children:React.ReactNode;params:Promise<{role:string}>}){const {role}=await params;if(!['student','business','admin'].includes(role))notFound();const user=await currentUser();if(!user)redirect('/login');if(user.role.toLowerCase()!==role)redirect('/'+user.role.toLowerCase()+'/dashboard');return <WorkspaceProvider><AppShell role={role}>{children}</AppShell></WorkspaceProvider>;}
