from datetime import timedelta

from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.models import (
    AuditLog,
    Book,
    Category,
    Loan,
    Reservation,
    Review,
    SystemSetting,
    User,
    utcnow_naive,
)

DEFAULT_SETTINGS = [
    (
        "library_name",
        "BiblioShelf — UITM Library",
        "string",
        "Library name",
        "Displayed in the navigation header, sign-in desk, and member cards.",
    ),
    (
        "max_active_loans_per_user",
        "3",
        "int",
        "Max active loans per user",
        "Maximum number of books a member can hold at the same time.",
    ),
    (
        "default_loan_days",
        "14",
        "int",
        "Default loan period (days)",
        "Number of days granted when borrowing an available book.",
    ),
    (
        "reservation_hold_days",
        "3",
        "int",
        "Reservation hold window (days)",
        "Days a returned copy is held for the next member in the reservation queue.",
    ),
    (
        "late_fee_per_day",
        "0.50",
        "float",
        "Late fee per overdue day ($)",
        "Estimated daily overdue charge calculated for late loans.",
    ),
    (
        "allow_self_registration",
        "true",
        "bool",
        "Allow member self-registration",
        "Controls whether new students or visitors can create accounts on the sign-in page.",
    ),
]


def seed_database(db: Session) -> None:
    """Populate initial demo settings, accounts, catalog, circulation, and reviews if empty."""
    now = utcnow_naive()

    for key, value, value_type, label, description in DEFAULT_SETTINGS:
        if not db.get(SystemSetting, key):
            db.add(
                SystemSetting(
                    key=key,
                    value=value,
                    value_type=value_type,
                    label=label,
                    description=description,
                    updated_at=now,
                )
            )
    db.commit()

    if db.query(User).count() > 0:
        return

    admin = User(
        email="admin@biblioshelf.edu",
        full_name="Dr. Anna Kowalska",
        student_id=None,
        card_number="LIB-0001",
        password_hash=hash_password("Admin123!"),
        role="admin",
        is_active=True,
        created_at=now - timedelta(days=90),
    )
    maksym = User(
        email="maksym@biblioshelf.edu",
        full_name="Maksym Likarchuk",
        student_id="73877",
        card_number="USR-73877",
        password_hash=hash_password("Member123!"),
        role="member",
        is_active=True,
        created_at=now - timedelta(days=45),
    )
    sviatoslav = User(
        email="sviatoslav@biblioshelf.edu",
        full_name="Sviatoslav Vus",
        student_id="72995",
        card_number="USR-72995",
        password_hash=hash_password("Member123!"),
        role="member",
        is_active=True,
        created_at=now - timedelta(days=44),
    )
    db.add_all([admin, maksym, sviatoslav])
    db.flush()

    categories_data = [
        ("Computer Science", "computer-science", "Algorithms, systems programming, and distributed computing."),
        ("Software Architecture", "software-architecture", "System design, clean code, and engineering practices."),
        ("Design & Typography", "design-typography", "Interaction design, grid systems, and editorial craft."),
        ("Mathematics & Logic", "mathematics-logic", "Discrete math, probability, and formal reasoning."),
        ("Science & History", "science-history", "History of computing, science, and research."),
        ("Fiction & Essays", "fiction-essays", "Literary fiction, essays, and cultural criticism."),
    ]
    categories: dict[str, Category] = {}
    for name, slug, desc in categories_data:
        cat = Category(name=name, slug=slug, description=desc)
        db.add(cat)
        categories[slug] = cat
    db.flush()

    books_spec = [
        (
            "Designing Data-Intensive Applications",
            "Martin Kleppmann",
            "978-1-4493-7332-0",
            "QA76.9 .K54",
            2017,
            "O'Reilly Media",
            611,
            "A comprehensive guide to the principles and trade-offs behind reliable, scalable, and maintainable distributed data systems.",
            3,
            2,
            "software-architecture",
        ),
        (
            "Clean Architecture",
            "Robert C. Martin",
            "978-0-13-449416-6",
            "QA76.76 .M37",
            2017,
            "Pearson",
            432,
            "Examines dependency rules, component boundaries, and structural patterns that keep large software systems adaptable over time.",
            2,
            2,
            "software-architecture",
        ),
        (
            "Structure and Interpretation of Computer Programs",
            "Harold Abelson, Gerald Jay Sussman",
            "978-0-262-51087-5",
            "QA76.6 .A25",
            1996,
            "MIT Press",
            657,
            "Foundational text exploring abstraction, metalinguistic design, and computational thinking through Scheme.",
            2,
            2,
            "computer-science",
        ),
        (
            "Operating Systems: Three Easy Pieces",
            "Remzi H. Arpaci-Dusseau",
            "978-1-9850-8659-3",
            "QA76.76 .A77",
            2018,
            "Arpaci-Dusseau Books",
            714,
            "Clear, practical exposition of virtualization, concurrency, and persistence in modern operating systems.",
            3,
            3,
            "computer-science",
        ),
        (
            "The Design of Everyday Things",
            "Don Norman",
            "978-0-465-05065-9",
            "TS171.4 .N67",
            2013,
            "Basic Books",
            368,
            "Explains how affordances, signifiers, conceptual models, and feedback govern human interaction with physical and digital objects.",
            1,
            0,
            "design-typography",
        ),
        (
            "Grid Systems in Graphic Design",
            "Josef Müller-Brockmann",
            "978-3-7212-0145-1",
            "Z246 .M84",
            1996,
            "Niggli Verlag",
            176,
            "Classic Swiss typographic handbook on proportional grids, hierarchy, and disciplined visual order.",
            2,
            2,
            "design-typography",
        ),
        (
            "The Elements of Typographic Style",
            "Robert Bringhurst",
            "978-0-88179-212-6",
            "Z246 .B74",
            2012,
            "Hartley & Marks",
            398,
            "Authoritative reference on letterform history, page proportion, rhythm, and editorial typography.",
            2,
            2,
            "design-typography",
        ),
        (
            "Introduction to Algorithms",
            "Thomas H. Cormen, Charles E. Leiserson",
            "978-0-262-04630-5",
            "QA76.6 .C66",
            2022,
            "MIT Press",
            1312,
            "Rigorous reference covering data structures, graph algorithms, dynamic programming, and amortized analysis.",
            1,
            0,
            "computer-science",
        ),
        (
            "Database Internals",
            "Alex Petrov",
            "978-1-4920-4034-7",
            "QA76.9 .P48",
            2019,
            "O'Reilly Media",
            376,
            "Deep dive into B-trees, LSM-trees, storage engines, and consensus protocols used in modern database systems.",
            2,
            2,
            "computer-science",
        ),
        (
            "A Philosophy of Software Design",
            "John Ousterhout",
            "978-1-7321-0221-7",
            "QA76.758 .O97",
            2021,
            "Yaknyam Press",
            190,
            "Concise principles for managing complexity through deep modules, information hiding, and thoughtful naming.",
            3,
            3,
            "software-architecture",
        ),
        (
            "Concrete Mathematics",
            "Ronald L. Graham, Donald E. Knuth",
            "978-0-201-55802-9",
            "QA39.2 .G73",
            1994,
            "Addison-Wesley",
            657,
            "Bridges continuous and discrete mathematics with recurrences, sums, number theory, and generating functions.",
            2,
            2,
            "mathematics-logic",
        ),
        (
            "How to Prove It",
            "Daniel J. Velleman",
            "978-1-108-43953-4",
            "QA9.54 .V45",
            2019,
            "Cambridge University Press",
            480,
            "Structured introduction to propositional logic, quantifiers, induction, and formal mathematical proof techniques.",
            2,
            2,
            "mathematics-logic",
        ),
        (
            "Gödel, Escher, Bach",
            "Douglas Hofstadter",
            "978-0-465-02656-2",
            "QA9.8 .H63",
            1999,
            "Basic Books",
            777,
            "Explores self-reference, formal systems, and emergent meaning across mathematics, art, and music.",
            2,
            2,
            "mathematics-logic",
        ),
        (
            "The Information: A History, a Theory, a Flood",
            "James Gleick",
            "978-0-375-42372-7",
            "Q360 .G54",
            2011,
            "Pantheon Books",
            527,
            "Traces human communication from talking drums and Babbage's engines to Shannon's information theory.",
            2,
            2,
            "science-history",
        ),
        (
            "Turing's Cathedral",
            "George Dyson",
            "978-0-375-42277-5",
            "QA76.17 .D97",
            2012,
            "Pantheon Books",
            401,
            "Chronicles the postwar birth of the stored-program digital computer at the Institute for Advanced Study.",
            2,
            2,
            "science-history",
        ),
        (
            "The Innovators",
            "Walter Isaacson",
            "978-1-4767-0869-0",
            "QA76.17 .I83",
            2014,
            "Simon & Schuster",
            542,
            "Portrait of the collaborative teams who shaped the digital revolution from Ada Lovelace to the open web.",
            2,
            2,
            "science-history",
        ),
        (
            "Invisible Cities",
            "Italo Calvino",
            "978-0-15-645380-6",
            "PQ4809 .A45",
            1974,
            "Harcourt",
            165,
            "Poetic dialogues between Marco Polo and Kublai Khan imagining fifty-five cities shaped by memory and desire.",
            3,
            3,
            "fiction-essays",
        ),
        (
            "Exhalation",
            "Ted Chiang",
            "978-1-101-94788-3",
            "PS3603 .H53",
            2019,
            "Alfred A. Knopf",
            352,
            "Nine measured speculative stories examining memory, free will, artificial intelligence, and time.",
            2,
            2,
            "fiction-essays",
        ),
    ]

    books: list[Book] = []
    for idx, spec in enumerate(books_spec):
        (
            title,
            author,
            isbn,
            call_num,
            year,
            publisher,
            pages,
            desc,
            total,
            avail,
            cat_slug,
        ) = spec
        book = Book(
            title=title,
            author=author,
            isbn=isbn,
            call_number=call_num,
            published_year=year,
            publisher=publisher,
            pages=pages,
            description=desc,
            total_copies=total,
            available_copies=avail,
            category_id=categories[cat_slug].id,
            is_archived=False,
            created_at=now - timedelta(days=60 - idx),
        )
        db.add(book)
        books.append(book)
    db.flush()

    # Active & historical loans matching available_copies above
    loan_maksym_active = Loan(
        user_id=maksym.id,
        book_id=books[0].id,  # Designing Data-Intensive Applications (3 total -> 2 avail)
        borrowed_at=now - timedelta(days=5),
        due_at=now + timedelta(days=9),
        returned_at=None,
        status="active",
    )
    loan_sviatoslav_overdue = Loan(
        user_id=sviatoslav.id,
        book_id=books[4].id,  # The Design of Everyday Things (1 total -> 0 avail)
        borrowed_at=now - timedelta(days=17),
        due_at=now - timedelta(days=3),
        returned_at=None,
        status="active",
    )
    loan_sviatoslav_active = Loan(
        user_id=sviatoslav.id,
        book_id=books[7].id,  # Introduction to Algorithms (1 total -> 0 avail)
        borrowed_at=now - timedelta(days=8),
        due_at=now + timedelta(days=6),
        returned_at=None,
        status="active",
    )
    loan_maksym_returned = Loan(
        user_id=maksym.id,
        book_id=books[11].id,  # How to Prove It
        borrowed_at=now - timedelta(days=32),
        due_at=now - timedelta(days=18),
        returned_at=now - timedelta(days=20),
        status="returned",
    )
    loan_sviatoslav_returned = Loan(
        user_id=sviatoslav.id,
        book_id=books[14].id,  # Turing's Cathedral
        borrowed_at=now - timedelta(days=28),
        due_at=now - timedelta(days=14),
        returned_at=now - timedelta(days=15),
        status="returned",
    )
    db.add_all(
        [
            loan_maksym_active,
            loan_sviatoslav_overdue,
            loan_sviatoslav_active,
            loan_maksym_returned,
            loan_sviatoslav_returned,
        ]
    )

    reservation_maksym = Reservation(
        user_id=maksym.id,
        book_id=books[4].id,  # Waiting for The Design of Everyday Things
        created_at=now - timedelta(days=1),
        expires_at=None,
        status="active",
    )
    db.add(reservation_maksym)

    reviews = [
        Review(
            user_id=maksym.id,
            book_id=books[0].id,
            rating=5,
            comment="Essential reference for replication, partitioning, and consensus trade-offs.",
            created_at=now - timedelta(days=4),
        ),
        Review(
            user_id=sviatoslav.id,
            book_id=books[0].id,
            rating=5,
            comment="Clear diagrams and real production failure modes explained without fluff.",
            created_at=now - timedelta(days=3),
        ),
        Review(
            user_id=maksym.id,
            book_id=books[11].id,
            rating=4,
            comment="Very systematic approach to structured proofs and induction exercises.",
            created_at=now - timedelta(days=19),
        ),
        Review(
            user_id=sviatoslav.id,
            book_id=books[4].id,
            rating=5,
            comment="Changed how I inspect signifiers and error states in UI work.",
            created_at=now - timedelta(days=10),
        ),
        Review(
            user_id=admin.id,
            book_id=books[6].id,
            rating=5,
            comment="Standard desk reference for typographic hierarchy and page measure.",
            created_at=now - timedelta(days=25),
        ),
    ]
    db.add_all(reviews)

    audit_entries = [
        AuditLog(
            actor_user_id=admin.id,
            actor_name=admin.full_name,
            action="seed_catalog",
            entity_type="system",
            entity_id="catalog",
            details="Initialized UITM Library catalog with 18 titles across 6 categories.",
            created_at=now - timedelta(days=30),
        ),
        AuditLog(
            actor_user_id=maksym.id,
            actor_name=maksym.full_name,
            action="borrow_book",
            entity_type="loan",
            entity_id="1",
            details="Borrowed 'Designing Data-Intensive Applications' (QA76.9 .K54).",
            created_at=now - timedelta(days=5),
        ),
        AuditLog(
            actor_user_id=maksym.id,
            actor_name=maksym.full_name,
            action="reserve_book",
            entity_type="reservation",
            entity_id="1",
            details="Reserved 'The Design of Everyday Things' (TS171.4 .N67).",
            created_at=now - timedelta(days=1),
        ),
    ]
    db.add_all(audit_entries)
    db.commit()
