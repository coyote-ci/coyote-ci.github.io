type DocsEntry = {
  id: string;
  data: { title: string; description?: string; draft: boolean };
};

export function renderLlmsIndex(
  site: URL,
  approvedPages: readonly { slug: string }[],
  entries: readonly DocsEntry[],
): string {
  const published = new Map(
    entries.filter(({ data }) => !data.draft).map((entry) => [entry.id, entry]),
  );
  const links = ['docs', ...approvedPages.map(({ slug }) => slug)].flatMap(
    (slug) => {
      const page = published.get(slug);
      if (!page) return [];
      const { title, description } = page.data;
      const url = new URL(`/${slug}/`, site);
      return `- [${title}](${url})${description ? `: ${description}` : ''}`;
    },
  );

  return [
    '# Coyote CI',
    '',
    '> Coyote CI is a CI control plane and artifact repository for running builds, inspecting results, and publishing versioned outputs.',
    '',
    '## Technical Documentation',
    '',
    ...links,
    '',
  ].join('\n');
}
