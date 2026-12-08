const tableWrapper = {
  type: 'element' as const,
  tagName: 'div',
  properties: {
    className: ['site-table-scroll'],
    role: 'region',
    ariaLabel: 'Scrollable table',
    tabIndex: 0,
  },
  children: [],
};

export function blogTables(directory: URL) {
  return ({ fileURL }: { fileURL: URL | undefined }) => {
    if (!fileURL?.href.startsWith(directory.href)) return;

    return {
      name: 'coyote-blog-tables',
      element: [
        {
          filter: ['table'],
          visit<Node>(
            node: Node,
            context: {
              wrapNode(node: Node, wrapper: typeof tableWrapper): void;
            },
          ) {
            context.wrapNode(node, tableWrapper);
          },
        },
      ],
    };
  };
}
