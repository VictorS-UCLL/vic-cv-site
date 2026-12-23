import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// Static output is Astro's default, so there is nothing to set for it.
export default defineConfig({
  integrations: [react()],
  // The dev toolbar floats over the bottom of the page and gets in the way of the scene.
  devToolbar: { enabled: false },
});
