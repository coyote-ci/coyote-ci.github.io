import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderLlmsIndex } from './llms.ts';

test('renders canonical links in manifest order for published approved docs only', () => {
  const index = renderLlmsIndex(
    new URL('https://docs.example.org'),
    [
      { slug: 'docs/install' },
      { slug: 'docs/pipeline' },
      { slug: 'docs/draft' },
      { slug: 'docs/missing' },
    ],
    [
      { id: 'docs/pipeline', data: { title: 'Pipeline', draft: false } },
      { id: 'docs/draft', data: { title: 'Draft', draft: true } },
      { id: 'docs/internal', data: { title: 'Internal', draft: false } },
      { id: 'docs', data: { title: 'Documentation', draft: false } },
      {
        id: 'docs/install',
        data: {
          title: 'Install',
          description: 'Install Coyote.',
          draft: false,
        },
      },
    ],
  );

  assert.match(index, /^# Coyote CI\n\n> Coyote CI is a CI control plane/);
  assert.equal(
    index.split('## Technical Documentation\n\n')[1],
    [
      '- [Documentation](https://docs.example.org/docs/)',
      '- [Install](https://docs.example.org/docs/install/): Install Coyote.',
      '- [Pipeline](https://docs.example.org/docs/pipeline/)',
      '',
    ].join('\n'),
  );
});
