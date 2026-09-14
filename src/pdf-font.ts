// Load Noto Sans Devanagari TTF for Marathi/Hindi Unicode in jsPDF
// Multiple fallback URLs — full TTF files with Devanagari glyphs
const FONT_URLS = [
  'https://fonts.gstatic.com/ea/notosansdevanagari/v3/NotoSansDevanagari-Regular.ttf',
  'https://raw.githubusercontent.com/openmaptiles/fonts/master/noto-sans/NotoSansDevanagari-Regular.ttf',
  'https://raw.githubusercontent.com/notofonts/noto-fonts/main/phaseIII_only/unhinted/ttf/NotoSansDevanagari/NotoSansDevanagari-Regular.ttf',
  'https://raw.githubusercontent.com/googlei18n/noto-fonts/master/hinted/NotoSansDevanagari-Regular.ttf',
];

let fontBase64: string | null = null;
let fontLoading: Promise<string | null> | null = null;

export async function loadDevanagariFont(): Promise<string | null> {
  if (fontBase64) return fontBase64;
  if (fontLoading) return fontLoading;
  
  fontLoading = (async () => {
    for (const url of FONT_URLS) {
      try {
        console.log('🔤 Trying font:', url.split('/').pop());
        const res = await fetch(url);
        if (!res.ok) { console.log('  ❌ HTTP', res.status); continue; }
        const buf = await res.arrayBuffer();
        if (buf.byteLength < 50000) { console.log('  ❌ Too small:', buf.byteLength); continue; }
        
        // Convert ArrayBuffer to base64 in chunks (avoids call stack overflow)
        const bytes = new Uint8Array(buf);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 4096) {
          const slice = bytes.subarray(i, Math.min(i + 4096, bytes.length));
          for (let j = 0; j < slice.length; j++) {
            binary += String.fromCharCode(slice[j]);
          }
        }
        fontBase64 = btoa(binary);
        console.log('✅ Devanagari font loaded:', Math.round(buf.byteLength / 1024) + 'KB from', url.split('/').pop());
        return fontBase64;
      } catch (e) {
        console.log('  ❌ Error:', e);
        continue;
      }
    }
    console.warn('⚠️ All Devanagari font URLs failed — PDF will use English only');
    return null;
  })();
  
  return fontLoading;
}

export function addDevanagariFont(doc: any, base64: string) {
  doc.addFileToVFS('NotoSansDevanagari-Regular.ttf', base64);
  doc.addFont('NotoSansDevanagari-Regular.ttf', 'NotoDevnagari', 'normal');
  doc.setFont('NotoDevnagari');
}
