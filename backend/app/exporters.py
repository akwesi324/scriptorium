import html
import io
import textwrap
import zipfile
from typing import Dict, List


def _pdf_escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def generate_pdf_bytes(work: Dict, chapters: List[Dict]) -> bytes:
    """
    Generate a clean, standards-compliant PDF 1.4 document readable by
    Foxit PDF Reader, Adobe Acrobat Reader, Edge, Chrome, and mobile viewers.
    """
    pages_lines: List[List[str]] = []

    # Cover / Title Page
    cover = [
        work["title"],
        f"By {work['author_name']} ({work['lifespan']})",
        f"Edition: {work['edition_name']} | Type: {work['work_type']}",
        f"Era: {work['era_name']} | Scripture: {work['scripture_refs']}",
        "",
        "Synopsis:",
    ]
    cover.extend(textwrap.wrap(work["synopsis"], width=82))
    if work.get("translator_notes"):
        cover.append("")
        cover.append("Translator & Manuscript Notes:")
        cover.extend(textwrap.wrap(work["translator_notes"], width=82))
    pages_lines.append(cover)

    # Chapter pages (chunked at 42 lines per page)
    for ch in chapters:
        ch_lines = [f"Chapter {ch['chapter_number']}: {ch['title']}"]
        if ch.get("scripture_anchor"):
            ch_lines.append(f"Scripture Anchor: {ch['scripture_anchor']}")
        ch_lines.append("-" * 60)
        for para in ch["content"].split("\n\n"):
            ch_lines.extend(textwrap.wrap(para.strip(), width=84))
            ch_lines.append("")
        for i in range(0, len(ch_lines), 42):
            pages_lines.append(ch_lines[i : i + 42])

    objects: List[bytes] = []

    def add_obj(body: bytes) -> int:
        objects.append(body)
        return len(objects)

    font_id = add_obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    page_ids: List[int] = []
    pages_placeholder_id = add_obj(b"")  # will fill later

    for lines in pages_lines:
        stream_cmds = ["BT", "/F1 11 Tf", "50 755 Td", "15 TL"]
        for line in lines:
            safe = line.encode("latin-1", "replace").decode("latin-1")
            stream_cmds.append(f"({_pdf_escape(safe)}) Tj T*")
        stream_cmds.append("ET")
        stream_bytes = "\n".join(stream_cmds).encode("latin-1")
        content_id = add_obj(
            f"<< /Length {len(stream_bytes)} >>\nstream\n".encode("latin-1")
            + stream_bytes
            + b"\nendstream"
        )
        page_id = add_obj(
            f"<< /Type /Page /Parent {pages_placeholder_id} 0 R "
            f"/MediaBox [0 0 612 792] /Contents {content_id} 0 R "
            f"/Resources << /Font << /F1 {font_id} 0 R >> >> >>".encode("latin-1")
        )
        page_ids.append(page_id)

    kids = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects[pages_placeholder_id - 1] = (
        f"<< /Type /Pages /Kids [{kids}] /Count {len(page_ids)} >>".encode("latin-1")
    )
    catalog_id = add_obj(f"<< /Type /Catalog /Pages {pages_placeholder_id} 0 R >>".encode("latin-1"))

    out = io.BytesIO()
    out.write(b"%PDF-1.4\n")
    offsets = [0]
    for idx, obj in enumerate(objects, start=1):
        offsets.append(out.tell())
        out.write(f"{idx} 0 obj\n".encode("latin-1"))
        out.write(obj)
        out.write(b"\nendobj\n")

    xref_pos = out.tell()
    out.write(f"xref\n0 {len(objects) + 1}\n".encode("latin-1"))
    out.write(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        out.write(f"{off:010d} 00000 n \n".encode("latin-1"))
    out.write(
        f"trailer\n<< /Size {len(objects) + 1} /Root {catalog_id} 0 R >>\n"
        f"startxref\n{xref_pos}\n%%EOF\n".encode("latin-1")
    )
    return out.getvalue()


def generate_epub_bytes(work: Dict, chapters: List[Dict]) -> bytes:
    """
    Generate a valid EPUB 2.0/3.0 archive compatible with Aquile Reader, Lithium,
    Calibre, Apple Books, and Windows/Android EPUB handlers.
    """
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        # 1. mimetype must be uncompressed and first
        zf.writestr("mimetype", "application/epub+zip", compress_type=zipfile.ZIP_STORED)

        # 2. META-INF/container.xml
        zf.writestr(
            "META-INF/container.xml",
            """<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>""",
            compress_type=zipfile.ZIP_DEFLATED,
        )

        # 3. Chapters XHTML
        manifest_items = []
        spine_items = []
        nav_points = []

        for ch in chapters:
            fname = f"ch_{ch['chapter_number']}.xhtml"
            paras = "".join(
                f"<p>{html.escape(p.strip())}</p>"
                for p in ch["content"].split("\n\n")
                if p.strip()
            )
            anchor_html = (
                f"<p><em>Scripture: {html.escape(ch['scripture_anchor'])}</em></p>"
                if ch.get("scripture_anchor")
                else ""
            )
            xhtml = f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head><title>{html.escape(ch['title'])}</title></head>
<body>
  <h2>Chapter {ch['chapter_number']}: {html.escape(ch['title'])}</h2>
  {anchor_html}
  {paras}
</body>
</html>"""
            zf.writestr(f"OEBPS/{fname}", xhtml, compress_type=zipfile.ZIP_DEFLATED)
            item_id = f"ch{ch['chapter_number']}"
            manifest_items.append(f'<item id="{item_id}" href="{fname}" media-type="application/xhtml+xml"/>')
            spine_items.append(f'<itemref idref="{item_id}"/>')
            nav_points.append(
                f"""<navPoint id="navPoint-{ch['chapter_number']}" playOrder="{ch['chapter_number']}">
      <navLabel><text>{html.escape(ch['title'])}</text></navLabel>
      <content src="{fname}"/>
    </navPoint>"""
            )

        # 4. toc.ncx
        zf.writestr(
            "OEBPS/toc.ncx",
            f"""<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head><meta name="dtb:uid" content="scriptorium-{work['id']}"/></head>
  <docTitle><text>{html.escape(work['title'])}</text></docTitle>
  <navMap>
    {''.join(nav_points)}
  </navMap>
</ncx>""",
            compress_type=zipfile.ZIP_DEFLATED,
        )

        # 5. content.opf
        zf.writestr(
            "OEBPS/content.opf",
            f"""<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookId" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>{html.escape(work['title'])}</dc:title>
    <dc:creator>{html.escape(work['author_name'])}</dc:creator>
    <dc:language>en</dc:language>
    <dc:identifier id="BookId">scriptorium-{work['id']}</dc:identifier>
  </metadata>
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    {''.join(manifest_items)}
  </manifest>
  <spine toc="ncx">
    {''.join(spine_items)}
  </spine>
</package>""",
            compress_type=zipfile.ZIP_DEFLATED,
        )

    return buf.getvalue()
