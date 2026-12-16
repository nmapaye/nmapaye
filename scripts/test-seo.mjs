import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';

const canonicalUrl = 'https://nmapaye.com/';
const outputRoot = new URL('../dist/', import.meta.url);
const articleUrl =
  'https://nmapaye.com/writing/aurora-private-caffeine-tracking/';
const archiveArticleUrl =
  'https://nmapaye.com/writing/ai-olympic-offo-technohome-public-archive/';
const socialImageUrl = 'https://nmapaye.com/og.png';
const socialImageWidth = 1731;
const socialImageHeight = 909;
const socialImageAlt = 'Nathaniel Mapaye | Systems and Embedded Engineer portfolio';
const approvedProfiles = [
  'https://www.linkedin.com/in/nmapaye',
  'https://github.com/nmapaye',
];

async function readOutput(path) {
  return readFile(new URL(`../dist/${path}`, import.meta.url), 'utf8');
}

function getJsonLdDocuments(html) {
  return [...html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )].map((match) => JSON.parse(match[1]));
}

function getGraphNode(documents, type) {
  return documents
    .flatMap((document) => document['@graph'] ?? [document])
    .find((node) => node['@type'] === type);
}

async function getHtmlFiles(directory = outputRoot) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryUrl = new URL(`${entry.name}${entry.isDirectory() ? '/' : ''}`, directory);

    if (entry.isDirectory()) {
      files.push(...(await getHtmlFiles(entryUrl)));
    } else if (entry.name.endsWith('.html')) {
      files.push(entryUrl);
    }
  }

  return files;
}

function getHtmlAttribute(tag, attribute) {
  const match = tag.match(
    new RegExp(`\\s${attribute}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\`]+))`, 'i'),
  );

  return match?.[1] ?? match?.[2] ?? match?.[3];
}

function getMetaValues(html, attribute, name) {
  return [...html.matchAll(/<meta\b[^>]*>/gi)]
    .filter((match) => getHtmlAttribute(match[0], attribute)?.toLowerCase() === name)
    .map((match) => getHtmlAttribute(match[0], 'content'));
}

function assertSingleMetaValue(html, attribute, name, expected, message) {
  const values = getMetaValues(html, attribute, name);

  assert.equal(values.length, 1, `${message}: expected exactly one ${name} meta tag`);
  assert.equal(values[0], expected, `${message}: ${name} must match the shared value`);
}

function decodeHtml(value) {
  return value
    .replace(/&#38;|&#x26;|&amp;/gi, '&')
    .replace(/&#39;|&#x27;|&apos;/gi, "'")
    .replace(/&#34;|&#x22;|&quot;/gi, '"');
}

function getTitle(html) {
  const match = html.match(/<title>([\s\S]*?)<\/title>/i);
  return match ? decodeHtml(match[1]) : undefined;
}

function getVisibleText(html) {
  return decodeHtml(
    html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  ).replace(/\s+/g, ' ').trim();
}

test('all public pages publish distinct recruiter-focused metadata without meta keywords', async () => {
  const pages = [
    {
      path: 'index.html',
      title: 'Nathaniel Mapaye | Bay Area Systems & Embedded Software Engineer',
      description: 'Bay Area systems and embedded software engineer building C++ concurrency libraries, FreeRTOS telemetry prototypes, application security tools, and AI evaluations.',
    },
    {
      path: 'about/index.html',
      title: 'Nathaniel Mapaye | Systems and Embedded Engineer',
      description: 'Nathaniel Mapaye is a systems and embedded engineer based in Santa Cruz, California. He develops SysLib, a C++20 systems library with an SPSC ring buffer and a blocking MPMC queue, and EmbNode, a C++17 telemetry prototype with FreeRTOS task scaffolding and host-tested packet, power-accounting, and OTA coordination code. He is pursuing a B.S. in Technology & Information Management at the University of California, Santa Cruz, with graduation expected in June 2027.',
    },
    {
      path: 'writing/index.html',
      title: 'Systems and Embedded Software Notes | Nathaniel Mapaye',
      description: 'First-hand engineering case studies by Nathaniel Mapaye on embedded systems, C++ concurrency, iOS apps, application security, and private on-device software.',
    },
    {
      path: 'writing/ai-olympic-offo-technohome-public-archive/index.html',
      title: 'AI Materials for Olympic, OFFO, and Technohome | Nathaniel Mapaye',
      description: 'Four publicly accessible AI presentation PDFs for Olympic, OFFO Living, and Technohome, preserved in their original form on Google Drive.',
    },
    {
      path: 'writing/aurora-private-caffeine-tracking/index.html',
      title: 'Building AURORA, a Private React Native iOS App | Nathaniel Mapaye',
      description: 'How AURORA uses React Native, Swift, HealthKit, MMKV, caffeine logging, sleep data, and a vigilance test in a private iOS app.',
    },
    {
      path: 'tools/tiktok-face/index.html',
      title: 'What TikTok Sees — On-Device Face Model Inspector | Nathaniel Mapaye',
      description:
        "Client-side MediaPipe facial landmark alignment and 16-bit fixed-point neural network inspector showing the attractiveness, age, gender, and mood scores TikTok's on-device models compute.",
    },
  ];
  const titles = new Set();
  const descriptions = new Set();

  for (const page of pages) {
    const html = await readOutput(page.path);
    const title = getTitle(html);
    const description = decodeHtml(getMetaValues(html, 'name', 'description')[0] ?? '');
    const message = `metadata mismatch in ${page.path}`;

    assert.equal(title, page.title, `${message}: title`);
    assert.equal(description, page.description, `${message}: description`);
    assert.equal(decodeHtml(getMetaValues(html, 'property', 'og:title')[0] ?? ''), page.title, `${message}: Open Graph title`);
    assert.equal(decodeHtml(getMetaValues(html, 'property', 'og:description')[0] ?? ''), page.description, `${message}: Open Graph description`);
    assert.equal(decodeHtml(getMetaValues(html, 'name', 'twitter:title')[0] ?? ''), page.title, `${message}: X title`);
    assert.equal(decodeHtml(getMetaValues(html, 'name', 'twitter:description')[0] ?? ''), page.description, `${message}: X description`);
    assert.equal(getMetaValues(html, 'name', 'keywords').length, 0, `${message}: meta keywords must be absent`);

    titles.add(title);
    descriptions.add(description);
  }

  assert.equal(titles.size, pages.length, 'page titles must be unique');
  assert.equal(descriptions.size, pages.length, 'page descriptions must be unique');
});

test('branded social image is copied with the approved PNG dimensions', async () => {
  const image = await readFile(new URL('../dist/og.png', import.meta.url));

  assert.deepEqual(
    image.subarray(0, 8),
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    'social image must be a PNG',
  );
  assert.equal(image.readUInt32BE(8), 13, 'IHDR chunk must be present');
  assert.equal(image.toString('ascii', 12, 16), 'IHDR');
  assert.equal(image.readUInt32BE(16), socialImageWidth);
  assert.equal(image.readUInt32BE(20), socialImageHeight);
});

test('all public pages publish the branded social preview', async () => {
  const htmlFiles = await getHtmlFiles();

  assert.ok(htmlFiles.length > 0, 'expected generated HTML files');

  for (const file of htmlFiles) {
    const html = await readFile(file, 'utf8');
    const message = `missing branded social preview metadata in ${file.pathname}`;

    assertSingleMetaValue(html, 'property', 'og:image', socialImageUrl, message);
    assertSingleMetaValue(html, 'property', 'og:image:width', String(socialImageWidth), message);
    assertSingleMetaValue(html, 'property', 'og:image:height', String(socialImageHeight), message);
    assertSingleMetaValue(html, 'property', 'og:image:alt', socialImageAlt, message);
    assertSingleMetaValue(html, 'name', 'twitter:card', 'summary_large_image', message);
    assertSingleMetaValue(html, 'name', 'twitter:image', socialImageUrl, message);
    assertSingleMetaValue(html, 'name', 'twitter:image:alt', socialImageAlt, message);
  }
});

test('homepage publishes one canonical professional identity', async () => {
  const html = await readOutput('index.html');
  const documents = getJsonLdDocuments(html);
  const profilePage = getGraphNode(documents, 'ProfilePage');
  const person = getGraphNode(documents, 'Person');
  const projectList = getGraphNode(documents, 'ItemList');

  assert.match(
    html,
    /<link rel="canonical" href="https:\/\/nmapaye\.com\/">/,
    'homepage must use the nmapaye.com canonical URL',
  );
  assert.match(
    html,
    /<meta property="og:url" content="https:\/\/nmapaye\.com\/">/,
    'Open Graph URL must match the canonical URL',
  );
  assert.ok(profilePage, 'homepage must publish a ProfilePage JSON-LD node');
  assert.ok(person, 'homepage must publish a Person JSON-LD node');
  assert.equal(profilePage['@id'], `${canonicalUrl}#profile`);
  assert.deepEqual(profilePage.mainEntity, { '@id': `${canonicalUrl}#person` });
  assert.equal(person['@id'], `${canonicalUrl}#person`);
  assert.equal(person.name, 'Nathaniel Mapaye');
  assert.equal(person.alternateName, 'Nathaniel Fransiscus Mapaye');
  assert.equal(person.jobTitle, 'Systems and Embedded Engineer');
  assert.deepEqual(person.sameAs, approvedProfiles);
  assert.ok(person.knowsAbout.includes('Lock-free concurrency'));
  assert.ok(person.knowsAbout.includes('AI evaluation'));
  assert.ok(person.knowsAbout.includes('ESP32'));
  assert.ok(person.knowsAbout.includes('STM32'));
  assert.ok(person.knowsAbout.includes('Application security'));
  assert.ok(person.knowsAbout.includes('Kubernetes'));
  assert.ok(person.knowsAbout.includes('React Native'));
  assert.ok(person.knowsAbout.includes('Apple HealthKit'));
  assert.equal(projectList.itemListElement.length, 4);
  assert.match(projectList.itemListElement[3].item.codeRepository, /github\.com\/nmapaye\/aurora/);
  assert.equal(projectList.itemListElement[0].item['@type'], 'SoftwareSourceCode');
  assert.match(projectList.itemListElement[0].item.codeRepository, /github\.com\/nmapaye\/embnode/);
  assert.deepEqual(projectList.itemListElement[0].item.keywords, [
    'C++17 FreeRTOS telemetry prototype',
    'C++17',
    'FreeRTOS',
    'ESP32 / STM32',
    'MQTT / HTTP',
    'OTA / Watchdog',
    'CMake / CTest',
  ]);

  const visibleText = getVisibleText(html).toLowerCase();

  for (const topic of person.knowsAbout) {
    assert.ok(
      visibleText.includes(topic.toLowerCase()),
      `structured topic must appear in visible homepage copy: ${topic}`,
    );
  }

  for (const entry of projectList.itemListElement) {
    for (const keyword of entry.item.keywords) {
      assert.ok(
        visibleText.includes(keyword.toLowerCase()),
        `structured project keyword must appear in visible homepage copy: ${keyword}`,
      );
    }
  }
});

test('all public pages omit private and legacy identity details', async () => {
  const htmlFiles = await getHtmlFiles();

  assert.ok(htmlFiles.length > 0, 'expected generated HTML files');

  for (const file of htmlFiles) {
    const html = await readFile(file, 'utf8');
    const message = `unexpected private or legacy detail in ${file.pathname}`;

    assert.doesNotMatch(
      html,
      /(?:\+?1[\s.-]*)?(?:\(\d{3}\)|\d{3})[\s.-]+\d{3}[\s.-]+\d{4}/,
      message,
    );
    assert.doesNotMatch(html, /\bGPA\b/i, message);
    assert.doesNotMatch(
      html,
      /https:\/\/nmapaye\.github\.io\/nmapaye(?:\/|["'])/i,
      message,
    );
    assert.doesNotMatch(
      html,
      /"(?:birthDate|telephone|streetAddress)"\s*:/i,
      message,
    );
  }
});

test('homepage describes AURORA using its current on-device implementation', async () => {
  const html = await readOutput('index.html');

  assert.match(html, /Apple Health access is optional/i);
  assert.match(html, /Native SwiftUI/);
  assert.match(html, /href="https:\/\/aurora\.nmapaye\.com"/);
  assert.match(html, /href="https:\/\/github\.com\/nmapaye\/aurora"/);
  assert.doesNotMatch(html, /React Native iOS caffeine/);
  assert.doesNotMatch(html, /60-second|60 sec|long drives/i);
  assert.doesNotMatch(html, /MMKV/);
});

test('crawler discovery files point at the canonical domain', async () => {
  const [robots, sitemap, flatSitemap, writing] = await Promise.all([
    readOutput('robots.txt'),
    readOutput('sitemap-index.xml'),
    readOutput('sitemap.xml'),
    readOutput('writing/index.html'),
  ]);

  assert.match(robots, /^User-agent: \*\nAllow: \/\n/m);
  assert.match(robots, /Sitemap: https:\/\/nmapaye\.com\/sitemap-index\.xml/);
  assert.match(sitemap, /https:\/\/nmapaye\.com\/sitemap-0\.xml/);
  assert.match(robots, /^Sitemap: https:\/\/nmapaye\.com\/sitemap\.xml$/m);
  assert.match(flatSitemap, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  const locations = [...flatSitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => decodeHtml(url));
  const publishedPosts = [...new Set([...writing.matchAll(/href="(\/writing\/[^"]+\/)"/g)]
    .map(([, path]) => decodeHtml(path)))];
  assert.ok(publishedPosts.length > 0, 'writing index must supply at least one published note');
  const expected = ['/', '/about/', '/writing/', ...publishedPosts]
    .map((path) => new URL(path, canonicalUrl).href)
    .sort();
  assert.deepEqual(locations.sort(), expected, 'flat sitemap must contain only canonical main and published writing routes');
});

test('writing index publishes the public archive note and the AURORA case study', async () => {
  const html = await readOutput('writing/index.html');

  assert.match(
    html,
    /href="\/writing\/ai-olympic-offo-technohome-public-archive\/?"/,
    'writing index must link to the public archive note',
  );
  assert.match(html, /AI materials for Olympic, OFFO Living, and Technohome/);
  assert.match(
    html,
    /href="\/writing\/aurora-private-caffeine-tracking\/?"/,
    'writing index must link to the AURORA case study',
  );
  assert.match(html, /Building AURORA/);
});

test('public archive note records the shared PDFs and folder as a BlogPosting', async () => {
  const html = await readOutput(
    'writing/ai-olympic-offo-technohome-public-archive/index.html',
  );
  const documents = getJsonLdDocuments(html);
  const article = getGraphNode(documents, 'BlogPosting');

  assert.match(
    html,
    /<link rel="canonical" href="https:\/\/nmapaye\.com\/writing\/ai-olympic-offo-technohome-public-archive\/">/,
  );
  assert.ok(article, 'public archive note must publish a BlogPosting JSON-LD node');
  assert.equal(article['@id'], `${archiveArticleUrl}#article`);
  assert.equal(article.headline, 'AI materials for Olympic, OFFO Living, and Technohome');
  assert.equal(article.datePublished, '2026-08-28T00:00:00.000Z');
  assert.equal(article.mainEntityOfPage, archiveArticleUrl);
  assert.match(
    html,
    /href="https:\/\/drive\.google\.com\/drive\/folders\/1SQIFiL1dMYHlsRJAZjIGK5RunMxWDTG7"/,
  );
  for (const filename of [
    'Design.pdf',
    'AI_untuk_Olympic_OFFO_Technohome.pdf',
    'AI_untuk_Olympic_OFFO_Technohome_v2.pdf',
    'AI_untuk_Olympic_OFFO_Technohome_v3.pdf',
  ]) {
    assert.match(html, new RegExp(filename.replaceAll('.', '\\.')));
  }
});

test('AURORA case study publishes grounded BlogPosting authorship', async () => {
  const html = await readOutput(
    'writing/aurora-private-caffeine-tracking/index.html',
  );
  const documents = getJsonLdDocuments(html);
  const article = getGraphNode(documents, 'BlogPosting');

  assert.match(
    html,
    /<link rel="canonical" href="https:\/\/nmapaye\.com\/writing\/aurora-private-caffeine-tracking\/">/,
  );
  assert.ok(article, 'case study must publish a BlogPosting JSON-LD node');
  assert.equal(article['@id'], `${articleUrl}#article`);
  assert.equal(
    article.headline,
    'Building AURORA',
  );
  assert.equal(article.datePublished, '2026-07-27T00:00:00.000Z');
  assert.equal(article.dateModified, '2026-11-20T00:00:00.000Z');
  assert.equal(article.image, `${canonicalUrl}profile.jpg`);
  assert.deepEqual(article.author, {
    '@type': 'Person',
    '@id': `${canonicalUrl}#person`,
    name: 'Nathaniel Mapaye',
    url: `${canonicalUrl}about/`,
  });
  assert.equal(article.mainEntityOfPage, articleUrl);
  assert.match(
    html,
    />\s*By\s*<a[^>]+rel="author"[^>]*>Nathaniel Mapaye<\/a>/,
  );
  assert.match(html, /HealthKit access is optional and read-only/);
  assert.match(html, /MMKV/);
  assert.doesNotMatch(html, /SQLite/);
});

test('biography and engineering articles share the established person identity', async () => {
  const about = await readOutput('about/index.html');
  const documents = getJsonLdDocuments(about);
  const page = getGraphNode(documents, 'ProfilePage');
  const person = getGraphNode(documents, 'Person');
  const homepagePerson = getGraphNode(getJsonLdDocuments(await readOutput('index.html')), 'Person');
  assert.equal(page.url, `${canonicalUrl}about/`);
  assert.equal(page['@id'], `${canonicalUrl}about/#profile`);
  assert.equal(page.mainEntity['@id'], homepagePerson['@id']);
  assert.equal(person['@id'], homepagePerson['@id']);
  assert.equal(person.name, homepagePerson.name);
  assert.equal(person.alternateName, homepagePerson.alternateName);
  assert.deepEqual(person.sameAs, homepagePerson.sameAs);
  assert.ok(getVisibleText(about).includes(person.description));
  assert.ok(getVisibleText(about).includes(person.alternateName));
  assert.equal(getTitle(about), 'Nathaniel Mapaye | Systems and Embedded Engineer');

  const sitemap = await readOutput('sitemap-0.xml');
  const index = await readOutput('writing/index.html');
  for (const slug of ['syslib-concurrency-design', 'embnode-telemetry-design']) {
    const path = `writing/${slug}/`;
    const html = await readOutput(`${path}index.html`);
    const article = getGraphNode(getJsonLdDocuments(html), 'BlogPosting');
    assert.equal(article.author['@id'], person['@id']);
    assert.equal(article.author.url, `${canonicalUrl}about/`);
    assert.equal(article.mainEntityOfPage, `${canonicalUrl}${path}`);
    assert.ok(html.includes('href="/about/" rel="author"'));
    assert.ok(html.includes('https://github.com/nmapaye/'));
    assert.ok(html.includes('/blob/'), 'engineering claims must link to pinned source');
    assert.ok(sitemap.includes(`${canonicalUrl}${path}`));
    assert.ok(index.includes(`href="/${path}"`));
    assert.ok(about.includes(`href="/${path}"`));
  }
});

test('sitemap includes both original public notes', async () => {
  const sitemap = await readOutput('sitemap-0.xml');

  assert.match(sitemap, /https:\/\/nmapaye\.com\/writing\/<\/loc>/);
  assert.match(
    sitemap,
    /https:\/\/nmapaye\.com\/writing\/ai-olympic-offo-technohome-public-archive\/<\/loc>/,
  );
  assert.match(
    sitemap,
    /https:\/\/nmapaye\.com\/writing\/aurora-private-caffeine-tracking\/<\/loc>/,
  );
});

test('all pages publish the deer favicon assets', async () => {
  const htmlFiles = await getHtmlFiles();

  for (const file of htmlFiles) {
    const html = await readFile(file, 'utf8');

    assert.match(html, /<link rel="icon" href="\/favicon\.ico" sizes="any">/);
    assert.match(
      html,
      /<link rel="icon" type="image\/png" sizes="32x32" href="\/favicon-32\.png">/,
    );
    assert.match(
      html,
      /<link rel="apple-touch-icon" sizes="180x180" href="\/apple-touch-icon\.png">/,
    );
    assert.doesNotMatch(html, /favicon\.svg/);
  }
});
