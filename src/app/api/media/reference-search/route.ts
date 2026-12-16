import { NextResponse } from 'next/server';

export interface ReferenceImageItem {
  id: string;
  title: string;
  thumbUrl: string;
  imageUrl: string;
  source: 'NASA' | 'Wikimedia';
}

async function searchNasa(query: string): Promise<ReferenceImageItem[]> {
  try {
    const url = `https://images-api.nasa.gov/search?q=${encodeURIComponent(query)}&media_type=image&page_size=6`;
    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      collection?: {
        items?: Array<{
          data?: Array<{ nasa_id?: string; title?: string }>;
          links?: Array<{ href?: string; render?: string }>;
        }>;
      };
    };

    const items: ReferenceImageItem[] = [];
    for (const item of data.collection?.items ?? []) {
      const meta = item.data?.[0];
      const link = item.links?.find((l) => l.href && (!l.render || l.render === 'image'));
      if (!link?.href) continue;
      items.push({
        id: `nasa-${meta?.nasa_id || items.length}`,
        title: meta?.title || 'Imagen NASA',
        thumbUrl: link.href,
        imageUrl: link.href,
        source: 'NASA',
      });
      if (items.length >= 6) break;
    }
    return items;
  } catch {
    return [];
  }
}

async function searchWikimedia(query: string): Promise<ReferenceImageItem[]> {
  try {
    const url =
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
      `&gsrnamespace=6&gsrsearch=${encodeURIComponent(query)}&gsrlimit=8` +
      `&prop=imageinfo&iiprop=url|mime&iiurlwidth=1280&format=json`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'CosmosStudioAI/1.0 (https://localhost)' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            pageid: number;
            title?: string;
            imageinfo?: Array<{ url?: string; thumburl?: string; mime?: string }>;
          }
        >;
      };
    };

    const items: ReferenceImageItem[] = [];
    for (const page of Object.values(data.query?.pages ?? {})) {
      const info = page.imageinfo?.[0];
      if (!info?.mime || !/^image\/(jpeg|png|webp)$/i.test(info.mime)) continue;
      const img = info.thumburl || info.url;
      if (!img) continue;
      items.push({
        id: `wiki-${page.pageid}`,
        title: (page.title || 'Wikimedia').replace(/^File:/i, '').replace(/\.[^.]+$/, ''),
        thumbUrl: info.thumburl || img,
        imageUrl: img,
        source: 'Wikimedia',
      });
      if (items.length >= 6) break;
    }
    return items;
  } catch {
    return [];
  }
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const query = (searchParams.get('q') || '').trim();
  if (!query) {
    return NextResponse.json({ error: 'Falta parámetro de búsqueda q' }, { status: 400 });
  }

  const [nasa, wikimedia] = await Promise.all([searchNasa(query), searchWikimedia(query)]);
  return NextResponse.json({ results: [...nasa, ...wikimedia] });
}
