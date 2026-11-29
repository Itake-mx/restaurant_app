# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is currently not compatible with SWC. See [this issue](https://github.com/vitejs/vite-plugin-react/issues/428) for tracking the progress.

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

## Itake web branding

The refined client SVGs are bundled in `public/branding`; no external image host
is needed. Light/dark logos and the compact icon use Bézier contours instead of
the original pixel-traced polygons or the dark-mode PNG. The official wordmark
outlines, colors and layout are retained; there is no live font dependency.
The originals remain available as source material. `scripts/refine-brand-vectors.mjs`
documents the contour refinement and emits a patch for regenerating these assets.
Distinct `*-vector.svg` URLs avoid reusing cached, stepped versions.
`src/config/brand.ts` centralizes the display name (`VITE_APP_NAME`,
default `Itake`) and asset paths. Set `VITE_APP_NAME=Itake` in the web build
environment. The HTML entry point also carries Itake's favicon, app name and
forest theme color, so the initial tab is branded before JavaScript starts.

`src/index.css` defines the official forest `#0F3D2E`, lime `#7CB342`, white and
pearl `#F4F5F0` palette. Dark mode uses lighter interactive greens with dark
button labels to preserve contrast. Semantic success/warning/error colors and
restaurant-specific logos are intentionally retained. Graphs consume the same
theme tokens. Font stacks prefer Plus Jakarta Sans / Inter, with system
fallbacks; the supplied identity package includes no font binaries.

Deploy the service with `APP_NAME=Itake` too (remote environment variables are
not updated by a local `.env`). Domain URLs, Firebase identifiers, SMTP sender
address and other credentials are intentionally unchanged. The existing privacy
PDF remains the approved original; replace it with an approved Itake version
separately rather than changing legal copy as part of a visual refresh.
