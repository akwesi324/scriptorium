import hashlib
from datetime import datetime, timezone
from .db import HOSTED, db_session


def hash_password(password: str) -> str:
    return hashlib.sha256(f"scriptorium::{password}".encode("utf-8")).hexdigest()


def seed_database() -> None:
    with db_session() as conn:
        if conn.execute("SELECT COUNT(*) FROM eras").fetchone()[0] > 0:
            return

        now = datetime.now(timezone.utc).isoformat()

        # 1. Eras
        eras = [
            ("patristic", "Patristic & Early Church", "100 – 451 AD", "Apostolic Fathers, Nicene theologians, and Cappadocian & Latin Doctors of the Church."),
            ("puritan", "English Puritan Era", "1558 – 1689", "Pastoral theology, covenantal treatises, and expository sermons of the Westminster and Nonconformist divines."),
            ("scottish", "Scottish Presbyterian Era", "1560 – 1700", "Covenanter letters, devotional treatises, and ecclesiastical theology from Scotland."),
        ]
        conn.executemany("INSERT INTO eras (slug, name, period, description) VALUES (?, ?, ?, ?)", eras)
        era_ids = {r["slug"]: r["id"] for r in conn.execute("SELECT id, slug FROM eras")}

        # 2. Authors
        authors = [
            ("augustine", "Augustine of Hippo", "354 – 430 AD", era_ids["patristic"], "Latin Patristic", "Bishop of Hippo Regius whose Confessions and City of God shaped Western theology.", "AH"),
            ("athanasius", "Athanasius of Alexandria", "296 – 373 AD", era_ids["patristic"], "Alexandrian Patristic", "Defender of Nicene orthodoxy and author of On the Incarnation.", "AA"),
            ("chrysostom", "John Chrysostom", "347 – 407 AD", era_ids["patristic"], "Antiochene Patristic", "Archbishop of Constantinople celebrated for his golden-mouthed expository homilies.", "JC"),
            ("gregory-nazianzus", "Gregory of Nazianzus", "329 – 390 AD", era_ids["patristic"], "Cappadocian Patristic", "Theologian of the Trinity and author of the Five Theological Orations.", "GN"),
            ("john-owen", "John Owen", "1616 – 1683", era_ids["puritan"], "English Congregational Puritan", "Vice-Chancellor of Oxford and foremost Puritan theologian of the Spirit and the cross.", "JO"),
            ("richard-sibbes", "Richard Sibbes", "1577 – 1635", era_ids["puritan"], "English Puritan", "The 'heavenly doctor' of Cambridge known for tender pastoral comfort.", "RS"),
            ("thomas-goodwin", "Thomas Goodwin", "1600 – 1680", era_ids["puritan"], "Westminster Divine", "President of Magdalen College, Oxford, exploring the heart of Christ in heaven.", "TG"),
            ("samuel-rutherford", "Samuel Rutherford", "1600 – 1661", era_ids["scottish"], "Scottish Covenanter", "Principal of St. Mary's College, St. Andrews, famed for his Letters from Aberdeen.", "SR"),
        ]
        conn.executemany(
            "INSERT INTO authors (slug, name, lifespan, era_id, tradition, biography, initials) VALUES (?, ?, ?, ?, ?, ?, ?)",
            authors,
        )
        author_ids = {r["slug"]: r["id"] for r in conn.execute("SELECT id, slug FROM authors")}

        # 3. Works & Chapters
        works_data = [
            {
                "slug": "mortification-of-sin",
                "title": "The Mortification of Sin in Believers",
                "author": "john-owen",
                "era": "puritan",
                "work_type": "Book",
                "scripture_refs": "Romans 8:13, Colossians 3:5",
                "topics": "Sanctification, Indwelling Sin, Holy Spirit",
                "synopsis": "Owen's classic exposition of Romans 8:13 on putting to death the deeds of the body by the Spirit.",
                "edition_name": "Public Domain Classic Edition",
                "is_free": 1,
                "price_cents": 0,
                "is_featured": 1,
                "is_unseen": 0,
                "translator_notes": None,
                "manuscript_source": "Oxford Bodleian 1656 First Quarto",
                "published_year": "1656",
                "cover_accent": "#1B4332",
                "chapters": [
                    ("The Foundation in Romans 8:13", "Romans 8:13", "If you live after the flesh, you shall die; but if through the Spirit you mortify the deeds of the body, you shall live.\n\nOwen demonstrates that the choicest believers, who are assuredly freed from the condemning power of sin, ought yet to make it their business all their days to mortify the indwelling power of sin."),
                    ("The Spirit Alone Performs This Work", "Romans 8:13; Galatians 5:17", "All other ways of mortification are vain, all helps leave us helpless; it must be done by the Spirit. Men may attempt outward austerities, yet the root of bitterness remains untouched unless the Spirit of Christ applies the cross to the heart."),
                    ("Setting Faith on the Cross of Christ", "Romans 6:6", "Let faith look upon Christ crucified as the fountain of all spiritual strength. Bring your lust to the gospel, not merely to the law; the law shows the disease, but the blood of Christ heals it."),
                ],
            },
            {
                "slug": "bruised-reed",
                "title": "The Bruised Reed and Smoking Flax",
                "author": "richard-sibbes",
                "era": "puritan",
                "work_type": "Book",
                "scripture_refs": "Matthew 12:20, Isaiah 42:3",
                "topics": "Assurance, Gentleness of Christ, Pastoral Care",
                "synopsis": "Sibbes's beloved treatise on Christ's tender care for weak, struggling believers.",
                "edition_name": "Annotated Critical Edition",
                "is_free": 0,
                "price_cents": 799,
                "is_featured": 1,
                "is_unseen": 0,
                "translator_notes": "Includes modernized spelling notes and Cambridge 1630 textual apparatus.",
                "manuscript_source": "Cambridge St. Catharine's 1630 Edition",
                "published_year": "1630",
                "cover_accent": "#7C2D12",
                "chapters": [
                    ("A Bruised Reed Shall He Not Break", "Matthew 12:20", "Christ will not quench the smallest spark of grace. A bruised reed is weak and easily trodden down, yet Christ binds it up with the gentleness of a Physician who came not to destroy but to heal."),
                    ("Smoking Flax Shall He Not Quench", "Isaiah 42:3", "Where there is smoke, there is fire. Though faith be mingled with much corruption and weakness, Christ fans the ember until judgment is brought forth unto victory."),
                ],
            },
            {
                "slug": "heart-of-christ-in-heaven",
                "title": "The Heart of Christ in Heaven Towards Sinners on Earth",
                "author": "thomas-goodwin",
                "era": "puritan",
                "work_type": "Book",
                "scripture_refs": "Romans 8:34, Hebrews 4:15",
                "topics": "Ascension, Intercession of Christ, Sympathy",
                "synopsis": "Goodwin reveals that Christ's glorification in heaven has not cooled His tender compassion for believers on earth.",
                "edition_name": "Public Domain Classic Edition",
                "is_free": 1,
                "price_cents": 0,
                "is_featured": 1,
                "is_unseen": 0,
                "translator_notes": None,
                "manuscript_source": "London 1642 Edition",
                "published_year": "1642",
                "cover_accent": "#1E3A8A",
                "chapters": [
                    ("Christ's Heart Unchanged by Glory", "Hebrews 4:15", "We have not a high priest who cannot be touched with the feeling of our infirmities. His human nature in heaven still remembers every sorrow of Galilee and Gethsemane."),
                    ("Our Sins Move His Pity Rather Than Wrath", "Romans 8:34", "Who is he that condemns? It is Christ that died, yea rather, that is risen again, who is even at the right hand of God, who also makes intercession for us."),
                ],
            },
            {
                "slug": "on-the-incarnation",
                "title": "On the Incarnation (De Incarnatione)",
                "author": "athanasius",
                "era": "patristic",
                "work_type": "Book",
                "scripture_refs": "John 1:1-14, Hebrews 2:14",
                "topics": "Christology, Incarnation, Nicene Faith",
                "synopsis": "Athanasius's foundational fourth-century treatise explaining why the Eternal Word took human flesh.",
                "edition_name": "Public Domain Classic Edition",
                "is_free": 1,
                "price_cents": 0,
                "is_featured": 1,
                "is_unseen": 0,
                "translator_notes": None,
                "manuscript_source": "Alexandrian Greek Recension",
                "published_year": "318 AD",
                "cover_accent": "#4C1D95",
                "chapters": [
                    ("Creation and the Fall into Corruption", "Genesis 1:27; John 1:3", "God made man in His own image through His Word, our Lord Jesus Christ. Yet turning toward nothingness, humanity fell under the law of death and corruption."),
                    ("The Word Takes a Mortal Body", "John 1:14; Hebrews 2:14", "None could renew the corrupted image save the Image of the Father Himself. Therefore He took a body like ours, and surrendered it to death in place of all."),
                ],
            },
            {
                "slug": "confessions-augustine",
                "title": "The Confessions of St. Augustine",
                "author": "augustine",
                "era": "patristic",
                "work_type": "Book",
                "scripture_refs": "Psalm 23:1, Romans 13:13-14",
                "topics": "Conversion, Grace, Memory, Prayer",
                "synopsis": "Augustine's spiritual autobiography addressed directly to God in prayer and thanksgiving.",
                "edition_name": "Critical Latin-English Edition",
                "is_free": 0,
                "price_cents": 999,
                "is_featured": 1,
                "is_unseen": 0,
                "translator_notes": "Features marginal cross-references to the Psalms and Pauline epistles.",
                "manuscript_source": "Codex Sessorianus",
                "published_year": "397 AD",
                "cover_accent": "#065F46",
                "chapters": [
                    ("Restless Hearts Until They Rest in Thee", "Psalm 145:3", "Great art Thou, O Lord, and greatly to be praised. Thou hast made us for Thyself, and our heart is restless until it rests in Thee."),
                    ("Tolle, Lege — The Garden at Milan", "Romans 13:13-14", "Take up and read! I snatched the volume, opened, and in silence read that chapter on which my eyes first fell: 'Not in rioting and drunkenness... but put ye on the Lord Jesus Christ.'"),
                ],
            },
            {
                "slug": "chrysostom-homilies-romans-8",
                "title": "Homilies on Romans 8: No Condemnation",
                "author": "chrysostom",
                "era": "patristic",
                "work_type": "Sermon",
                "scripture_refs": "Romans 8:1-17, Romans 8:28-39",
                "topics": "Justification, Adoption, Assurance, Preaching",
                "synopsis": "Chrysostom's Antiochene sermons expounding life in the Spirit and the golden chain of Romans 8.",
                "edition_name": "Public Domain Sermon Edition",
                "is_free": 1,
                "price_cents": 0,
                "is_featured": 1,
                "is_unseen": 0,
                "translator_notes": None,
                "manuscript_source": "Antioch Homiletic Codex",
                "published_year": "391 AD",
                "cover_accent": "#92400E",
                "chapters": [
                    ("Homily XIII: The Law of the Spirit of Life", "Romans 8:1-4", "After showing the fierce struggle of the soul under the law, Paul sounds the trumpet of triumph: 'There is therefore now no condemnation to them which are in Christ Jesus.'"),
                    ("Homily XV: All Things Work Together for Good", "Romans 8:28-39", "Even afflictions, perils, and the sword become instruments of victory for those who love God."),
                ],
            },
            {
                "slug": "sibbes-sermon-romans-8-31",
                "title": "Sermon on Romans 8:31: If God Be For Us",
                "author": "richard-sibbes",
                "era": "puritan",
                "work_type": "Sermon",
                "scripture_refs": "Romans 8:31-32",
                "topics": "Providence, Comfort, Faith",
                "synopsis": "Preached at Gray's Inn, London, unfolding the unshakable security of the believer when God is for us.",
                "edition_name": "Public Domain Sermon Edition",
                "is_free": 1,
                "price_cents": 0,
                "is_featured": 0,
                "is_unseen": 0,
                "translator_notes": None,
                "manuscript_source": "Gray's Inn Sermon Notes",
                "published_year": "1634",
                "cover_accent": "#115E59",
                "chapters": [
                    ("If God Be For Us, Who Can Be Against Us?", "Romans 8:31", "The Apostle makes a holy challenge to earth and hell. If the Judge Himself is our Advocate and Father, every adversary is already disarmed."),
                ],
            },
            {
                "slug": "rutherford-letters-aberdeen",
                "title": "Letters from Aberdeen Prison",
                "author": "samuel-rutherford",
                "era": "scottish",
                "work_type": "Letter",
                "scripture_refs": "Song of Solomon 2:16, Psalm 23:4",
                "topics": "Suffering, Devotion, Communion with Christ",
                "synopsis": "Rutherford's famous pastoral letters written during his exile in Aberdeen for faithfulness to the Kirk.",
                "edition_name": "Public Domain Classic Edition",
                "is_free": 1,
                "price_cents": 0,
                "is_featured": 0,
                "is_unseen": 0,
                "translator_notes": None,
                "manuscript_source": "1664 Joshua Redivivus",
                "published_year": "1637",
                "cover_accent": "#3730A3",
                "chapters": [
                    ("Letter to Lady Kenmure: Christ's Cross Paved with Love", "Psalm 23:4", "Madame, I find Christ's cross is the sweetest burden that ever I bare; it is such a burden as wings are to a bird, or sails to a ship, to carry me forward to my harbor."),
                ],
            },
            {
                "slug": "gregory-homily-on-the-nativity-newly-translated",
                "title": "Newly Translated: Gregory of Nazianzus — Scholia on the Divine Light",
                "author": "gregory-nazianzus",
                "era": "patristic",
                "work_type": "Sermon",
                "scripture_refs": "John 1:4-9, 1 John 1:5",
                "topics": "Trinity, Unseen Manuscripts, Illumination",
                "synopsis": "Previously untranslated marginalia and festal homily fragments preserved in a 10th-century Mount Athos codex.",
                "edition_name": "Unseen Manuscript First English Edition",
                "is_free": 1,
                "price_cents": 0,
                "is_featured": 1,
                "is_unseen": 1,
                "translator_notes": "Translated from Greek Codex Athous Vatopedi 109 with apparatus noting parallels to Oration 38.",
                "manuscript_source": "Codex Athous Vatopedi 109 (10th Century)",
                "published_year": "380 AD (Trans. 2026)",
                "cover_accent": "#0F766E",
                "chapters": [
                    ("Folio 14r: The Unapproachable Light Entering Time", "John 1:4-5", "He who dwells in light unapproachable becomes a lamp for our clay; not by losing His deity, but by assuming our darkness to transfigure it."),
                ],
            },
            {
                "slug": "owen-unpublished-lectures-oxford-1654",
                "title": "Newly Digitized: John Owen's Oxford Divinity Lectures on Romans 8",
                "author": "john-owen",
                "era": "puritan",
                "work_type": "Sermon",
                "sermon_visibility": "Private",
                "scripture_refs": "Romans 8:14-16, Galatians 4:6",
                "topics": "Adoption, Spirit of Adoption, Unseen Manuscripts",
                "synopsis": "Newly transcribed student notebook from Owen's 1654 Oxford evening lectures on the Spirit of adoption.",
                "edition_name": "Unseen Manuscript Critical Edition",
                "is_free": 0,
                "price_cents": 650,
                "is_featured": 1,
                "is_unseen": 1,
                "translator_notes": "Transcribed from shorthand manuscript MS Rawlinson D.1104 in the Bodleian Library.",
                "manuscript_source": "Bodleian MS Rawlinson D.1104 (1654)",
                "published_year": "1654 (Digitized 2026)",
                "cover_accent": "#14532D",
                "chapters": [
                    ("Lecture I: The Witness of the Spirit with Our Spirit", "Romans 8:16", "The Spirit does not merely leave us to deduce our adoption from dry syllogisms, but shines upon His own graces within the soul so that we cry, Abba, Father."),
                ],
            },
            {
                "slug": "sibbes-private-sermon-psalm-42",
                "title": "Private Chamber Sermon: Why Art Thou Cast Down, O My Soul?",
                "author": "richard-sibbes",
                "era": "puritan",
                "work_type": "Sermon",
                "sermon_visibility": "Private",
                "scripture_refs": "Psalm 42:5-11",
                "topics": "Spiritual Depression, Private Devotion, Hope",
                "synopsis": "A private pastoral exhortation delivered in a household chamber on answering spiritual despondency with gospel hope.",
                "edition_name": "Public Domain Private Sermon Edition",
                "is_free": 1,
                "price_cents": 0,
                "is_featured": 0,
                "is_unseen": 0,
                "translator_notes": None,
                "manuscript_source": "Cambridge Household Notebook (1633)",
                "published_year": "1633",
                "cover_accent": "#5C4033",
                "chapters": [
                    ("Hope Thou in God", "Psalm 42:5", "We must chide our own souls gently and reason them out of darkness into the light of God's countenance."),
                ],
            },
            {
                "slug": "codex-athous-patristic-manuscript",
                "title": "Critical Manuscript: Athos Florilegium on the Nicene Creed",
                "author": "athanasius",
                "era": "patristic",
                "work_type": "Manuscript",
                "sermon_visibility": "Public",
                "scripture_refs": "John 1:1, Colossians 1:15-17",
                "topics": "Nicene Creed, Patristic Manuscripts, Christology",
                "synopsis": "Diplomatic transcription and apparatus of a 9th-century parchment florilegium preserving Nicene excerpts.",
                "edition_name": "Paid Critical Manuscript Edition",
                "is_free": 0,
                "price_cents": 1250,
                "is_featured": 1,
                "is_unseen": 1,
                "translator_notes": "Includes folio plates, paleographic apparatus, and Greek-English facing notes.",
                "manuscript_source": "Mount Athos Codex Gr. 44 (9th Century)",
                "published_year": "325 AD (Codex 9th C.)",
                "cover_accent": "#78350F",
                "chapters": [
                    ("Folio 1r: Light of Light, True God of True God", "John 1:1; Colossians 1:15", "The Fathers at Nicaea guarded the mystery of the Son's eternal generation from the Father's own essence."),
                ],
            },
            {
                "slug": "augustine-letter-to-proba-on-prayer",
                "title": "Letter 130: To Proba on Constant Prayer",
                "author": "augustine",
                "era": "patristic",
                "work_type": "Letter",
                "scripture_refs": "1 Thessalonians 5:17, Matthew 6:9-13",
                "topics": "Prayer, Lord's Prayer, Desire",
                "synopsis": "Augustine's pastoral letter instructing the Roman noblewoman Proba on how to pray without ceasing.",
                "edition_name": "Public Domain Letter Edition",
                "is_free": 1,
                "price_cents": 0,
                "is_featured": 0,
                "is_unseen": 0,
                "translator_notes": None,
                "manuscript_source": "Patrologia Latina Vol. 33",
                "published_year": "412 AD",
                "cover_accent": "#3F6212",
                "chapters": [
                    ("Praying Without Ceasing Through Holy Desire", "1 Thessalonians 5:17", "Your longing itself is your prayer; and if your longing is continuous, your prayer is continuous also."),
                ],
            },
        ]

        if HOSTED:
            # These name manuscripts and shelfmarks that have not been checked, so they are not shown to the public.
            works_data = [w for w in works_data if not w["is_unseen"] and w.get("sermon_visibility") != "Private"]

        for w in works_data:
            cur = conn.execute(
                """
                INSERT INTO works (
                    slug, title, author_id, era_id, work_type, sermon_visibility, scripture_refs, topics,
                    synopsis, edition_name, is_free, price_cents, is_featured, is_unseen,
                    translator_notes, manuscript_source, published_year, cover_accent
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    w["slug"],
                    w["title"],
                    author_ids[w["author"]],
                    era_ids[w["era"]],
                    w["work_type"],
                    w.get("sermon_visibility", "Public"),
                    w["scripture_refs"],
                    w["topics"],
                    w["synopsis"],
                    w["edition_name"],
                    w["is_free"],
                    w["price_cents"],
                    w["is_featured"],
                    w["is_unseen"],
                    w["translator_notes"],
                    w["manuscript_source"],
                    w["published_year"],
                    w["cover_accent"],
                ),
            )
            wid = cur.lastrowid
            body_parts = []
            for idx, (ctitle, anchor, content) in enumerate(w["chapters"], start=1):
                conn.execute(
                    "INSERT INTO chapters (work_id, chapter_number, title, scripture_anchor, content) VALUES (?, ?, ?, ?, ?)",
                    (wid, idx, ctitle, anchor, content),
                )
                body_parts.append(f"{ctitle} {anchor} {content}")

            author_name = conn.execute("SELECT name FROM authors WHERE id = ?", (author_ids[w["author"]],)).fetchone()["name"]
            conn.execute(
                "INSERT INTO works_fts (work_id, title, author_name, scripture_refs, topics, synopsis, body_text) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (wid, w["title"], author_name, w["scripture_refs"], w["topics"], w["synopsis"], " ".join(body_parts)),
            )

        if HOSTED:
            return

        # 4. Demo user account (works across both Web and Mobile)
        cur = conn.execute(
            "INSERT INTO users (email, full_name, password_hash, created_at) VALUES (?, ?, ?, ?)",
            ("scholar@scriptorium.org", "Demo Scholar", hash_password("grace1517"), now),
        )
        demo_uid = cur.lastrowid
        # Pre-claim 2 free works for Demo Scholar
        free_works = conn.execute("SELECT id FROM works WHERE is_free = 1 LIMIT 2").fetchall()
        for fw in free_works:
            conn.execute(
                "INSERT INTO library_items (user_id, work_id, acquired_via, acquired_at) VALUES (?, ?, 'free', ?)",
                (demo_uid, fw["id"], now),
            )
