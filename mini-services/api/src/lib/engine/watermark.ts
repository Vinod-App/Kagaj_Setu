/* ═══════════════════════════════════════════════════════════════
   eKagajSetu — DOCX text-watermark injector (Free plan).

   Free-plan documents must carry the eKagajSetu logo mark. This
   module injects the classic Word "text watermark" into ANY .docx
   bytes: a rotated, semi-transparent WordArt (VML) shape anchored
   in a page header, so it repeats on EVERY page — exactly the
   mechanism Microsoft Word itself uses for its built-in
   CONFIDENTIAL / DRAFT watermarks.

   Works on both engine outputs:
     • master-DOCX renders (the official government templates)
     • classic renderedDocToDocx output
   and therefore also on the DOCX→PDF conversion (LibreOffice
   renders VML header watermarks faithfully).

   The original bytes are never modified — every call works on its
   own in-memory copy.
   ═══════════════════════════════════════════════════════════════ */
import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';

const WATERMARK_TEXT_DEFAULT = 'eKagajSetu';

/** XML-escape a plain string. */
function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** The WordArt (shapetype t136) watermark run — the same markup
 *  Word emits for its built-in diagonal text watermarks. */
function watermarkParagraphXml(text: string): string {
  const safe = esc(text);
  return (
    '<w:p><w:pPr><w:pStyle w:val="Header"/><w:jc w:val="center"/></w:pPr>' +
    '<w:r><w:rPr><w:noProof/></w:rPr><w:pict>' +
    '<v:shapetype id="_x0000_t136" coordsize="21600,21600" o:spt="136" adj="10800" ' +
    'path="m@7,l@8,m@5,21600l@11,21600e">' +
    '<v:formulas>' +
    '<v:f eqn="sum #0 0 10800"/><v:f eqn="prod #0 2 1"/><v:f eqn="sum 21600 0 @1"/>' +
    '<v:f eqn="sum 0 0 @2"/><v:f eqn="sum 21600 0 @3"/><v:f eqn="if @0 @3 0"/>' +
    '<v:f eqn="if @0 21600 @1"/><v:f eqn="if @0 0 @2"/><v:f eqn="if @0 @4 21600"/>' +
    '<v:f eqn="mid @5 @6"/><v:f eqn="mid @8 @5"/><v:f eqn="mid @7 @8"/>' +
    '<v:f eqn="mid @6 @7"/><v:f eqn="sum @6 0 @5"/>' +
    '</v:formulas>' +
    '<v:path textpathok="t" o:connecttype="custom" ' +
    'o:connectlocs="@9,0;@10,10800;@11,21600;@12,10800" o:connectangles="270,180,90,0"/>' +
    '<v:textpath on="t" fitshape="t"/>' +
    '<v:handles><v:h position="#0,bottomRight" xrange="6629,14971"/></v:handles>' +
    '<o:lock v:ext="edit" text="t" shapetype="t"/>' +
    '</v:shapetype>' +
    '<v:shape id="KsWatermarkShape" o:spid="_x0000_s2049" type="#_x0000_t136" ' +
    'style="position:absolute;margin-left:0;margin-top:0;width:440pt;height:110pt;' +
    'rotation:315;z-index:-251654144;mso-position-horizontal:center;' +
    'mso-position-horizontal-relative:margin;mso-position-vertical:center;' +
    'mso-position-vertical-relative:margin" o:allowincell="f" fillcolor="silver" stroked="f">' +
    '<v:fill opacity=".45"/>' +
    `<v:textpath style="font-family:&quot;Arial&quot;;font-size:1pt" string="${safe}"/>` +
    '</v:shape>' +
    '</w:pict></w:r></w:p>'
  );
}

/** A complete standalone header part carrying only the watermark. */
function watermarkHeaderXml(text: string): string {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:o="urn:schemas-microsoft-com:office:office" ' +
    'xmlns:v="urn:schemas-microsoft-com:vml">' +
    watermarkParagraphXml(text) +
    '</w:hdr>'
  );
}

/** Namespaces the watermark VML needs that the host part may not
 *  declare (v = VML, o = Office VML extensions). */
function ensureVmlNamespaces(xml: string): string {
  let out = xml;
  const root = /<w:(hdr|ftr)\b[^>]*>/.exec(out);
  if (!root) return out;
  const tag = root[0];
  let patched = tag;
  if (!/xmlns:v=/.test(tag)) patched = patched.replace('<w:' + root[1], '<w:' + root[1] + ' xmlns:v="urn:schemas-microsoft-com:vml"');
  if (!/xmlns:o=/.test(tag)) patched = patched.replace('<w:' + root[1], '<w:' + root[1] + ' xmlns:o="urn:schemas-microsoft-com:office:office"');
  if (patched !== tag) out = out.replace(tag, patched);
  return out;
}

/** Pick an unused relationship id (rIds live in document.xml.rels). */
function unusedRelId(relsXml: string): string {
  let n = 1;
  while (relsXml.includes(`Id="rIdKsWm${n}"`)) n++;
  return `rIdKsWm${n}`;
}

/** Add the header part's content-type override if missing. */
function ensureContentType(xml: string, partName: string): string {
  const override = `<Override PartName="/${partName}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>`;
  if (xml.includes(override)) return xml;
  if (xml.includes('</Types>')) return xml.replace('</Types>', override + '</Types>');
  return xml + override;
}

/**
 * Inject a diagonal "eKagajSetu" text watermark into DOCX bytes.
 * Throws only on structurally unrecognizable packages — callers treat
 * the original bytes as fallback if that ever happens.
 */
export async function injectDocxTextWatermark(
  docxBytes: Uint8Array,
  text: string = WATERMARK_TEXT_DEFAULT
): Promise<Uint8Array> {
  const files = unzipSync(docxBytes);

  const documentKey = Object.keys(files).find((k) => k === 'word/document.xml');
  if (!documentKey) return docxBytes; /* not a Word package — leave untouched */
  let documentXml = strFromU8(files[documentKey]);

  /* Find the body-level (last) section properties. */
  const sectMatches = [...documentXml.matchAll(/<w:sectPr\b[^>]*>[\s\S]*?<\/w:sectPr>/g)];
  if (sectMatches.length === 0) return docxBytes; /* no section — nothing to anchor to */
  const sect = sectMatches[sectMatches.length - 1];
  const sectXml = sect[0];

  /* Case A — the section already has a default header: append the
     watermark paragraph into that header part (letterhead is kept). */
  const headerRef = /<w:headerReference\s+w:type="default"\s+r:id="([^"]+)"\s*\/>/.exec(sectXml)
    ?? /<w:headerReference\s+r:id="([^"]+)"\s+w:type="default"\s*\/>/.exec(sectXml);

  const relsKey = 'word/_rels/document.xml.rels';
  if (!files[relsKey]) return docxBytes; /* package without rels — give up safely */
  let relsXml = strFromU8(files[relsKey]);

  if (headerRef) {
    const relEntry = new RegExp(`Id="${headerRef[1]}"[^>]*Target="([^"]+)"`).exec(relsXml);
    if (relEntry) {
      const target = relEntry[1].replace(/^\//, '');
      const headerKey = target.startsWith('word/') ? target : `word/${target}`;
      const headerBytes = files[headerKey];
      if (headerBytes) {
        let headerXml = ensureVmlNamespaces(strFromU8(headerBytes));
        if (!headerXml.includes('KsWatermarkShape')) {
          headerXml = headerXml.replace(/<\/w:hdr>/, watermarkParagraphXml(text) + '</w:hdr>');
          files[headerKey] = strToU8(headerXml);
        }
        return zipSync(files);
      }
    }
  }

  /* Case B — no default header: create a dedicated watermark header
     part and reference it from the section. */
  const partName = 'word/headerKsWatermark.xml';
  const relId = unusedRelId(relsXml);

  files[partName] = strToU8(watermarkHeaderXml(text));

  relsXml = relsXml.replace(
    '</Relationships>',
    `<Relationship Id="${relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="headerKsWatermark.xml"/></Relationships>`
  );
  files[relsKey] = strToU8(relsXml);

  const ctKey = '[Content_Types].xml';
  if (files[ctKey]) {
    files[ctKey] = strToU8(ensureContentType(strFromU8(files[ctKey]), partName));
  }

  /* headerReference must be the FIRST child of sectPr (OOXML schema:
     EG_HdrFtrReferences precede everything else). */
  const patchedSect = sectXml.replace(/<w:sectPr\b([^>]*)>/, (open) => {
    if (/<w:headerReference/.test(sectXml.slice(sectXml.indexOf(open) + open.length))) {
      /* other header refs exist further in — park ours before them */
      return open;
    }
    return open + `<w:headerReference w:type="default" r:id="${relId}"/>`;
  });
  documentXml = documentXml.replace(sectXml, patchedSect);
  files[documentKey] = strToU8(documentXml);

  return zipSync(files);
}
