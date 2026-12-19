import localFont from 'next/font/local';

// Downloaded from https://fonts.google.com/specimen/Hanken+Grotesk.
export const hankenGrotesk = localFont({
  src: './_fonts/HankenGrotesk.ttf',
  variable: '--font-sans',
});

// Downloaded from https://fonts.google.com/specimen/Spline+Sans+Mono.
export const splineSansMono = localFont({
  src: './_fonts/SplineSansMono.ttf',
  variable: '--font-mono',
});
