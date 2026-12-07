import type { Metadata } from 'next';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import './globals.css';
export const metadata:Metadata={title:{default:'TindEarn — Swipe. Work. Earn.',template:'%s · TindEarn'},description:'Your skills. Your schedule. Your earnings. Flexible local micro-shifts in Jaipur. A demonstration marketplace.'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en" data-scroll-behavior="smooth"><body>{children}</body></html>;}
import './public.css';
import './readability.css';
