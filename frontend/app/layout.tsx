import {hankenGrotesk, splineSansMono} from '@/app/fonts';
import {isProd} from '@/lib/util/env';
import {cn} from '@/lib/utils';
import '@/styles/global.css';
import {Metadata} from 'next';

export const metadata: Metadata = {
  title: 'Prosper',
  description: 'Personal expense tracking app.',
  applicationName: 'Prosper',
  authors: {name: 'Gregory Kalabin'},
  robots: 'noindex, nofollow',
};

// Render every route dynamically and never store fetch responses so each
// request reads the current state from the backend.
export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head />
      <body
        data-env={isProd() ? undefined : 'staging'}
        className={cn(
          'min-h-screen bg-background font-sans antialiased',
          hankenGrotesk.variable,
          splineSansMono.variable
        )}
      >
        {children}
      </body>
    </html>
  );
}
