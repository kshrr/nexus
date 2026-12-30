"""
Everything else a scholarship page says, as readable sections.

The per-provider parsers pull out the few fields Nexus matches on (name, level,
amount, deadline, conditions). A student reading the detail page also wants the
rest: what the award covers, how to apply, which documents to send, how the
selection works, bonds and contact points. This module lifts those from the page
body as an ordered list of sections, without any provider-specific selectors:

    [{"key": "benefits", "title": "Faedah penajaan", "items": ["…", "…"]}, …]

How a page is read:
  * a heading (h1-h6), an accordion/tab title or a <summary> starts a section
  * paragraphs, list items, table rows and definition lists add items to it
  * text before the first heading goes under "Overview"
  * site chrome (nav, header, footer, forms, share bars, cookie banners) is skipped

Every string goes through the same sanitiser as the other scraped fields, so the
prompt-injection defence applies here too. Sizes are bounded (sections, items per
section, characters per item). Nothing is invented: a page with no readable body
returns an empty list.
"""

from __future__ import annotations

import re

from bs4 import BeautifulSoup, Tag

from ..sanitise import clean_text

MAX_SECTIONS = 20
MAX_ITEMS = 60
MAX_TITLE = 120
MAX_ITEM = 600

_HEADING = re.compile(r"^h[1-6]$")
_TITLE_CLASS = re.compile(r"accordion[-_ ]?(title|header|button|toggle)|tab[-_ ]?title|panel[-_ ]?title|card[-_ ]?title", re.I)
_SKIP_TAGS = ("script", "style", "noscript", "nav", "header", "footer", "aside", "form", "svg", "iframe", "button", "select")
_SKIP_CLASS = re.compile(
    r"breadcrumb|share|social|cookie|newsletter|related|sidebar|pagination|skip-link|menu|"
    r"print|toolbar|search|login|modal",
    re.I,
)
_BOILERPLATE_TITLE = re.compile(
    r"^(share|related|menu|search|follow us|newsletter|cookie|navigation|quick links|"
    r"kongsi|carian|ikuti kami|pautan)\b",
    re.I,
)
_CHROME_LINE = re.compile(
    r"^(skip to|share (this|on)|print|back to top|read more|click here|baca lagi|"
    r"kembali|home|laman utama|©|copyright|all rights reserved)",
    re.I,
)

# (key, pattern on the section title) — first match wins. English and Malay.
_KINDS: list[tuple[str, re.Pattern]] = [
    ("how_to_apply", re.compile(r"how to apply|cara (memohon|permohonan)|application (process|procedure|guide)|prosedur|proses permohonan|apply|mohon|permohonan|daftar", re.I)),
    ("documents", re.compile(r"document|dokumen|checklist|senarai semak|attachment|lampiran", re.I)),
    ("eligibility", re.compile(r"eligib|criteria|requirement|qualif|syarat|kelayakan|kriteria|who can|siapa", re.I)),
    ("benefits", re.compile(r"benefit|coverage|cover|allowance|what you|offer|award|faedah|manfaat|tawaran|elaun|bentuk penajaan|penajaan|funding|tuition|yuran|\bpayment|assistance|bantuan|\bamount", re.I)),
    ("selection", re.compile(r"selection|shortlist|interview|assessment|process|pemilihan|temu duga|saringan|penilaian|keputusan", re.I)),
    ("bond", re.compile(r"bond|service obligation|obligation|agreement|ikatan|perjanjian|tanggungjawab|repay|bayaran balik", re.I)),
    ("dates", re.compile(r"date|deadline|timeline|intake|schedule|closing|tarikh|jadual|tempoh|pengambilan", re.I)),
    ("contact", re.compile(r"contact|enquir|hubungi|pertanyaan|faq|soalan", re.I)),
    ("about", re.compile(r"about|overview|introduction|background|description|mengenai|pengenalan|latar|tentang|objektif|objective", re.I)),
]


def _kind(title: str) -> str:
    for key, pattern in _KINDS:
        if pattern.search(title):
            return key
    return "other"


def _skipped(node: Tag, root: Tag) -> bool:
    # Only elements between the node and the content root count: <body> and
    # <html> carry page-wide classes ("menu-open", "search-page") that say
    # nothing about this node.
    for parent in [node, *node.parents]:
        if parent is root or parent.name in ("body", "html", "[document]"):
            return False
        if not isinstance(parent, Tag):
            continue
        if parent.name in _SKIP_TAGS:
            return True
        # attribute lookups on the document root are harmless; classes decide the rest
        classes = " ".join(parent.get("class") or []) + " " + (parent.get("id") or "")
        if classes.strip() and _SKIP_CLASS.search(classes):
            # An accordion/tab title lives in an element called "...menu"-like names
            # rarely; keep content blocks that merely contain "tab" or "panel".
            if not _TITLE_CLASS.search(classes) and "content" not in classes.lower():
                return True
    return False


def _is_title(node: Tag) -> bool:
    if _HEADING.match(node.name or ""):
        return True
    if node.name == "summary":
        return True
    classes = " ".join(node.get("class") or [])
    if classes and _TITLE_CLASS.search(classes):
        return True
    if node.get("role") == "tab":
        return True
    if node.name in ("a", "div", "span", "li", "dt") and node.get("data-toggle") in ("collapse", "tab"):
        return True
    return False


_BLOCKS = ("p", "li", "div", "ul", "ol", "table", "dl", "section", "article", "form", *["h%d" % i for i in range(1, 7)])


def _is_leaf_block(node: Tag) -> bool:
    """A div/span that holds only text and inline markup (page builders put body
    copy in bare divs rather than <p>)."""
    if node.find(list(_BLOCKS)) is not None:
        return False
    return len(node.get_text(" ", strip=True)) >= 12


def _unjson(text: str | None) -> str | None:
    """Some pages embed lists as JSON arrays; show them as comma-separated text."""
    if text and text.startswith("[") and text.endswith("]"):
        try:
            import json

            parsed = json.loads(text)
            if isinstance(parsed, list) and all(isinstance(x, str) for x in parsed):
                return ", ".join(parsed)
        except ValueError:
            pass
    return text


_MARKER = re.compile(r"^\s*(?:\d{1,3}[.)]|[a-z][.)]|\([a-z0-9]{1,3}\)|[•●·*-])\s*", re.I)
_TIMESTAMP = re.compile(r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}")


def _lines(node: Tag) -> list[str]:
    """Lines of a block whose text is split by <br> tags. A line that does not
    start with a list marker continues the previous one when that has not ended
    a sentence ("… adalah" / "WARGANEGARA")."""
    clone = BeautifulSoup(str(node), "html.parser")
    for br in clone.find_all("br"):
        br.replace_with("\n")
    out: list[str] = []
    for raw in clone.get_text(" ").split("\n"):
        line = re.sub(r"\s+", " ", raw).strip()
        if not line:
            continue
        if out and not _MARKER.match(line) and not re.search(r"[.:;!?]$", out[-1]):
            out[-1] = f"{out[-1]} {line}"
        else:
            out.append(line)
    return out


def _add_lines(current: dict, lines: list[str]) -> None:
    for line in lines:
        value, _ = clean_text(line, "description")
        value = _unjson(value)
        if not value or len(value) < 3 or _CHROME_LINE.match(value) or _TIMESTAMP.match(value):
            continue
        current["items"].append(value[:MAX_ITEM])


def _text(node: Tag, field: str = "description") -> str | None:
    raw = node.get_text(" ", strip=True)
    value, _ = clean_text(raw, field)
    return value


def _own_item(node: Tag) -> str | None:
    """Text of a list item without the text of nested lists (those are items too)."""
    clone = BeautifulSoup(str(node), "html.parser")
    root = clone.find(node.name)
    if root is None:
        return None
    for nested in root.find_all(["ul", "ol"]):
        nested.decompose()
    return _text(root)


def _row_item(row: Tag) -> str | None:
    cells = [c.get_text(" ", strip=True) for c in row.find_all(["th", "td"], recursive=False)]
    cells = [c for c in cells if c]
    if not cells:
        return None
    value, _ = clean_text(": ".join(cells) if len(cells) == 2 else " | ".join(cells), "label")
    return value


def _norm(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (value or "").lower()).strip()


def _names_match(heading: str, name: str) -> bool:
    a, b = _norm(heading), _norm(name)
    if not a or not b:
        return False
    if a == b:
        return True
    # "Sarawak Foundation Tun Taib Scholarship (BYSTT)": a heading may carry just the acronym.
    for acronym in re.findall(r"\(([A-Za-z0-9&\- ]{3,12})\)", name or ""):
        key = _norm(acronym)
        if key and (a == key or (key in a.split() and len(a) <= len(key) + 24)):
            return True
    plain_a = _norm(re.sub(r"\([^)]*\)", " ", heading or ""))
    plain_b = _norm(re.sub(r"\([^)]*\)", " ", name or ""))
    if plain_a and plain_a == plain_b:
        return True
    shorter, longer = (a, b) if len(a) <= len(b) else (b, a)
    return len(shorter) >= 8 and shorter in longer


def extract_sections(
    scope: BeautifulSoup | Tag, name: str | None = None, others: tuple[str, ...] | list[str] = ()
) -> list[dict]:
    """Ordered content sections from the page body inside `scope`.

    With `name`, reading starts at the heading that names this programme and
    stops at the heading of any of the `others` (the page's other programmes), so
    a page that lists several awards gives each its own text. If that heading is
    not found: a page with no other programmes falls back to the whole body; a
    page with several returns nothing rather than another programme's text.
    """
    if scope is None:
        return []
    root = _content_root(scope)
    whole = _read(root, None, []) or []
    if not name:
        return whole
    found = _read(root, name, list(others))
    if others:
        return found or []
    # One programme on the page: trust the heading that names it only when it
    # leaves most of the page's text in (a footer link with the same words would
    # otherwise cut the real content off).
    size = lambda sections: sum(len(s["items"]) for s in sections or [])  # noqa: E731
    return found if found and size(found) * 2 >= size(whole) else whole


def _content_root(scope: BeautifulSoup | Tag) -> Tag:
    """The <main>/<article> that holds the page body, or the whole document when
    those tags are missing or only wrap a small part of it (a cookie dialog, a
    sidebar article)."""
    total = len(scope.get_text(" ", strip=True)) or 1
    best = None
    for candidate in scope.find_all(["main", "article"]):
        size = len(candidate.get_text(" ", strip=True))
        if best is None or size > best[0]:
            best = (size, candidate)
    if best and best[0] / total >= 0.5:
        return best[1]
    return scope


def _read(root: Tag, name: str | None, others: list[str]) -> list[dict] | None:
    sections: list[dict] = []
    current = {"title": "Overview", "items": []}
    active = name is None
    started = False

    def flush() -> None:
        items = []
        for item in current["items"]:
            if item not in items:
                items.append(item)
        # A fragment that is only part of a longer line in the same section (inline
        # markup split it off) adds nothing.
        items = [
            item
            for item in items
            if not any(other != item and len(other) > len(item) + 3 and item.rstrip(" ;:.") in other for other in items)
        ]
        if items:
            sections.append({"title": current["title"], "items": items[:MAX_ITEMS]})

    consumed: set[int] = set()
    for node in root.find_all(True):
        if id(node) in consumed or _skipped(node, root):
            continue
        tag = node.name
        if _is_title(node):
            title = _text(node, "name")
            if name and title:
                if not active and _names_match(title, name):
                    active = started = True
                    current = {"title": "Overview", "items": []}
                    for inner in node.find_all(True):
                        consumed.add(id(inner))
                    continue
                if active and any(_names_match(title, other) for other in others):
                    break
            if not active:
                continue
            if not title or len(title) > MAX_TITLE:
                # An over-long "title" is a paragraph styled as one.
                if title:
                    current["items"].append(title[:MAX_ITEM])
                continue
            if _BOILERPLATE_TITLE.search(title):
                flush()
                current = {"title": "", "items": []}
                continue
            flush()
            current = {"title": title.rstrip(":"), "items": []}
            for inner in node.find_all(True):
                consumed.add(id(inner))
            continue
        if not active or not current["title"]:
            continue
        if tag == "li":
            # Skip li that only wraps a block already read as a paragraph or list.
            text = _own_item(node)
        elif tag == "p":
            if node.find_parent("li") is not None:
                continue
            text = _text(node)
            if node.find("br") is not None:
                _add_lines(current, _lines(node))
                continue
        elif tag == "tr":
            text = _row_item(node)
            for cell in node.find_all(["th", "td"]):
                consumed.add(id(cell))
                for inner in cell.find_all(True):
                    consumed.add(id(inner))
        elif tag == "dt":
            term = _text(node)
            definition = node.find_next_sibling("dd")
            text = term
            if definition is not None:
                body = _text(definition)
                text = f"{term}: {body}" if term and body else (body or term)
                consumed.add(id(definition))
                for inner in definition.find_all(True):
                    consumed.add(id(inner))
        elif (
            tag in ("div", "section", "span")
            and node.find_parent(["li", "p", "tr", "dt", "dd", "td", "th", "a", "button"]) is None
            and _is_leaf_block(node)
        ):
            text = _text(node)
            if node.find("br") is not None:
                _add_lines(current, _lines(node))
                continue
        else:
            continue
        _add_lines(current, [text])
    flush()
    if name and not started:
        return None

    # Drop leading chrome-only sections and cap the total.
    cleaned = []
    for section in sections:
        if len(cleaned) >= MAX_SECTIONS:
            break
        section["key"] = _kind(section["title"])
        cleaned.append({"key": section["key"], "title": section["title"], "items": section["items"]})
    return cleaned


def from_labelled(labelled: dict[str, list[str]]) -> list[dict]:
    """Sections from a parser that already read a page as label -> lines."""
    out: list[dict] = []
    for label, lines in labelled.items():
        title, _ = clean_text(label.replace("_", " ").title(), "name")
        items = []
        for line in lines:
            value, _ = clean_text(line, "description")
            if value and len(value) >= 3 and value not in items:
                items.append(value[:MAX_ITEM])
        if title and items:
            out.append({"key": _kind(title), "title": title[:MAX_TITLE], "items": items[:MAX_ITEMS]})
        if len(out) >= MAX_SECTIONS:
            break
    return out


def from_text_blocks(blocks: dict[str, str], leads: tuple[str, ...] = ()) -> list[dict]:
    """Sections from a parser that read each panel as one block of newline-separated
    text. Lines in `leads` become sub-headings, bare numbers are dropped."""
    out: list[dict] = []
    for title, text in blocks.items():
        current = {"items": []}
        lines = []
        for raw in (text or "").split("\n"):
            line = raw.strip()
            if not line or line.isdigit():
                continue
            lines.append(f"{line}:" if line in leads else line)
        _add_lines(current, lines)
        items = list(dict.fromkeys(current["items"]))
        name, _ = clean_text(title, "name")
        if name and items:
            out.append({"key": _kind(name), "title": name[:MAX_TITLE], "items": items[:MAX_ITEMS]})
        if len(out) >= MAX_SECTIONS:
            break
    return out
