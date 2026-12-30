"""Each provider's page is read in full, not just the few fields Nexus matches on."""
from pathlib import Path

from scraper.sources import get_parsers

FIXTURES = Path(__file__).parent / "fixtures"


def records(source, fixture, url):
    parser = get_parsers([source])[0]
    return parser.extract((FIXTURES / fixture).read_text(encoding="utf8"), url)


def titles(record):
    return [section["title"] for section in record.detail_sections]


def test_khazanah_keeps_every_panel_with_sub_headings():
    [record] = records(
        "khazanah",
        "khazanah_global.html",
        "https://www.yayasankhazanah.com.my/scholarship-programmes/khazanah-global-scholarship-programme",
    )
    assert titles(record) == ["General Information", "Eligibility", "Subject Areas", "Approved Universities"]
    eligibility = next(s for s in record.detail_sections if s["title"] == "Eligibility")
    assert "Foundation Studies:" in eligibility["items"]
    assert eligibility["key"] == "eligibility"
    # JSON-array subject lists read as plain text, not as brackets and quotes
    subjects = next(s for s in record.detail_sections if s["title"] == "Subject Areas")
    assert not any(item.startswith("[") for item in subjects["items"])


def test_mara_keeps_introduction_terms_and_other_conditions():
    found = records(
        "mara",
        "mara_diploma_degree.html",
        "https://www.mara.gov.my/en/index/education/education-financing/peringkat-diploma-ijazah-2/",
    )
    assert found
    for record in found:
        assert titles(record) == ["About This Programme", "Terms Of Application", "Others"]
        terms = next(s for s in record.detail_sections if s["title"] == "Terms Of Application")
        assert len(terms["items"]) >= 5


def test_ytn_gives_each_route_its_own_requirement_block_and_the_application_steps():
    found = records("ytn", "ytn_prime.html", "https://ytn.tnb.com.my/biasiswa-prime-scholarship/")
    foundation = next(r for r in found if r.name.endswith("(Foundation)"))
    assert foundation.detail_sections[0]["title"] == "How to apply"
    assert any(item.startswith("Apply:") for item in foundation.detail_sections[0]["items"])
    routes = [s for s in foundation.detail_sections if s["key"] == "eligibility"]
    assert len(routes) >= 2
    assert all(" entry" in s["title"] for s in routes)
    text = " ".join(" ".join(s["items"]) for s in routes)
    # conditions, fields and the compulsory-subject lists all come through
    assert "Age not exceeding" in text
    assert "Compulsory subjects:" in text
    assert "Mathematics" in text


def test_yayasan_selangor_reads_the_conditions_line_by_line():
    [record] = records(
        "yayasan_selangor",
        "yayasan_selangor_pinjaman.html",
        "https://yayasanselangor.org.my/pinjaman-pelajaran-2/",
    )
    items = [item for section in record.detail_sections for item in section["items"]]
    assert any(item.startswith("Syarat Kelayakan") for item in items)
    assert any("Umur pemohon tidak melebihi 30 tahun" in item for item in items)
    # the page's "last updated" stamp is not content
    assert not any(item.startswith("2026-") and "T" in item for item in items)
