import { defineConfig } from 'vite';

// base './' gjør at bygget fungerer på GitHub Pages under en undermappe.
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
});
