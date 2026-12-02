async function readAsset(path: string) {
  const response = await fetch(new URL(path, location.origin), {
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Не удалось получить ' + path);
  return response.text();
}

const escapeAttribute = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');

export async function downloadOfflineReport(
  data: unknown,
  sourceName: string,
  sourceSheet: string,
) {
  let html = await readAsset('/l2-report.html');
  const embedded = JSON.stringify(data).replaceAll('<', '\\u003c');
  html = html.replace(
    /(<script type="application\/json" id="ld-source-data")>[\s\S]*?(<\/script>)/,
    (_, start: string, end: string) =>
      `${start} data-source-name="${escapeAttribute(sourceName)}" data-source-sheet="${escapeAttribute(sourceSheet)}">${embedded}${end}`,
  );
  html = html
    .replace("script-src 'self';", "script-src 'unsafe-inline';")
    .replace("connect-src 'self';", "connect-src 'none';");
  const stylesheets = [
    ...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g),
  ];
  const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)];
  const assets = [
    ...stylesheets.map(([tag, path]) => ({ tag, path, element: 'style' })),
    ...scripts.map(([tag, path]) => ({ tag, path, element: 'script' })),
  ];
  const inline = await Promise.all(assets.map(({ path }) => readAsset(path)));
  for (const [index, { tag, element }] of assets.entries()) {
    const content = inline[index].replace(/<\/(style|script)/gi, '<\\/$1');
    html = html.replace(tag, () => `<${element}>${content}</${element}>`);
  }

  const url = URL.createObjectURL(
    new Blob([html], { type: 'text/html;charset=utf-8' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Аналитика_L2.html';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
