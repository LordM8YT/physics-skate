import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// Bygger alt inn i én HTML-fil (for rask deling/forhåndsvisning)
export default defineConfig({ plugins: [viteSingleFile()], build: { target: 'es2022', outDir: 'dist-single' } });
