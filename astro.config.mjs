import { URL } from 'node:url';
import starlight from '@astrojs/starlight';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import { blogTables } from './src/lib/blog-markdown.ts';

export default defineConfig({
  site: 'https://coyote-ci.com',
  output: 'static',
  trailingSlash: 'always',
  integrations: [
    {
      name: 'coyote-blog-tables',
      hooks: {
        'astro:config:setup': ({ config }) => {
          const processor = config.markdown.processor;
          if (processor.name !== 'satteri') return;
          processor.options.hastPlugins.push(
            blogTables(new URL('content/blog/', config.srcDir)),
          );
        },
      },
    },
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
          label: 'GitHub and Migration',
          items: [
            'docs/guides/migrate-from-github-actions',
            'docs/guides/github-app-integration',
          ],
        },
        {
          label: 'Pipeline Authoring',
          items: ['docs/guides/jobs-and-pipelines', 'docs/reference/pipeline'],
        },
        {
          label: 'Builds, Artifacts, and Releases',
          items: [
            'docs/guides/artifacts-and-releases',
            'docs/guides/builds-and-notifications',
            'docs/reference/execution-lifecycle',
          ],
        },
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
  vite: {
    plugins: [tailwindcss()],
    define: {
      'import.meta.env.BLOG_BUILD_DATE': JSON.stringify(
        new Date().toISOString().slice(0, 10),
      ),
    },
  },
});
