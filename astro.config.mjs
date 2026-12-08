import starlight from '@astrojs/starlight';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://coyote-ci.com',
  output: 'static',
  trailingSlash: 'always',
  integrations: [
    starlight({
      title: 'Coyote CI',
      description: 'Documentation for Coyote CI.',
      logo: { src: './src/assets/brand/coyote-emblem.svg' },
      favicon: '/brand/coyote-monogram.svg',
      customCss: ['./src/styles/global.css', './src/styles/starlight.css'],
      sidebar: [
        {
          label: 'Start Here',
          items: [
            'docs',
            'docs/install/docker-compose',
            'docs/getting-started',
          ],
        },
        {
          label: 'Guides',
          items: [
            'docs/guides/jobs-and-pipelines',
            'docs/guides/builds-and-notifications',
            'docs/guides/artifacts-and-releases',
          ],
        },
        { label: 'Reference', items: ['docs/reference/pipeline'] },
        {
          label: 'Coyote CI',
          items: [
            { label: 'Home', link: '/' },
            { label: 'Blog', link: '/blog/' },
            { label: 'Releases', link: '/releases/' },
            { label: 'Community', link: '/community/' },
          ],
        },
      ],
      components: {
        Footer: './src/components/docs/Footer.astro',
        ThemeProvider: './src/components/ThemeInit.astro',
        ThemeSelect: './src/components/ThemeSelect.astro',
      },
      social: [
        {
          label: 'Coyote CI on GitHub',
          icon: 'github',
          href: 'https://github.com/coyote-ci/coyote-ci',
        },
      ],
    }),
  ],
  vite: { plugins: [tailwindcss()] },
});
