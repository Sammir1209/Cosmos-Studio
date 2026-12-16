import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Cosmos Studio AI — Producción Audiovisual Inteligente',
  description:
    'Plataforma de producción y edición audiovisual asistida por IA: transforma grabaciones de voz en videos 1080p con Gemini, Whisper y Remotion.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className="dark h-full antialiased" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-[#060913] text-slate-100 selection:bg-violet-500/30 selection:text-sky-200"
      >
        {children}
      </body>
    </html>
  );
}
