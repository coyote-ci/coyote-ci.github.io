import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blogTables } from './blog-markdown.ts';

test('adds a named, keyboard-accessible scroll region around native blog tables only', () => {
  const plugin = blogTables(new URL('file:///website/src/content/blog/'));
  assert.equal(plugin({ fileURL: undefined }), undefined);
  assert.equal(
    plugin({ fileURL: new URL('file:///website/src/content/docs/table.md') }),
    undefined,
  );
  assert.equal(
    plugin({
      fileURL: new URL('file:///website/src/content/blog-other/table.md'),
    }),
    undefined,
  );

  const transform = plugin({
    fileURL: new URL('file:///website/src/content/blog/nested/post.md'),
  });
  assert.ok(transform);
  const [visitor] = transform.element;
  assert.deepEqual(visitor.filter, ['table']);
  const table = { type: 'element', tagName: 'table' };
  let wrapped = false;
  visitor.visit(table, {
    wrapNode(node, wrapper) {
      assert.equal(node, table);
      assert.equal(wrapper.tagName, 'div');
      assert.deepEqual(wrapper.properties, {
        className: ['site-table-scroll'],
        role: 'region',
        ariaLabel: 'Scrollable table',
        tabIndex: 0,
      });
      wrapped = true;
    },
  });
  assert.equal(wrapped, true);
});
