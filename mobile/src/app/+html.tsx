import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

import { palette } from '@/theme/tokens';

/**
 * What only a browser needs: its own parts (scrollbars, autofill) in the right scheme, no white flash
 * before the app loads, a focus ring for the keyboard, and a lift under the mouse.
 */
const css = `
:root { color-scheme: light dark; }
body { background: ${palette.light.bg}; }
:focus-visible { outline: 2px solid ${palette.light.accent}; outline-offset: 2px; }
@media (prefers-color-scheme: dark) {
  body { background: ${palette.dark.bg}; }
  :focus-visible { outline-color: ${palette.dark.accent}; }
}
@media (hover: hover) {
  button:not(:disabled):hover, [role="tab"]:hover { filter: brightness(1.1); }
}
`;

export default function Root({ children }: PropsWithChildren) {
  const { headNodes, bodyNodes, htmlAttributes, bodyAttributes } = useServerDocumentContext();
  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <title>Velora</title>
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: css }} />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
