'use client';
import { Button } from '@/components/ui/primitives';
import Link from 'next/link';
export default function ErrorPage({reset}:{reset:()=>void}){return <main className="error-page"><h1>Let’s get you back on track.</h1><p>This page could not load. Your saved records are still in the database.</p><Button onClick={reset}>Try again</Button><Link href="/">Back to TindEarn</Link></main>;}
