import re
import io
from threading import Lock
from PIL import Image
from fastapi import HTTPException

# Comprehensive dictionary of abusive, vulgar, and cuss words in Hindi/Hinglish
HINDI_EXPLICIT_WORDS = {
    # Genitalia / Sexual anatomy
    "chut", "choot", "chuut", "chute",
    "lund", "lond", "loda", "lauda", "lowda", "lode", "lowde", "lawde", "lavda", "lavde", "lundtop",
    "gaand", "gand", "gandu", "gaandu", "gandoo", "gandfat", "gandfati", "gandwe",
    "bhosda", "bhosada", "bhosdi", "bhosdee", "bhosdike", "bhosdika", "bhosdiwala", "bhosdiwale", "bhosadchod", "bhosadi",
    "tatte", "tatta", "jhat", "jhaat", "jhaatu", "jhatu",

    # Abusive slurs & insults
    "raand", "randi", "raandi", "randwa", "randwe", "randbaaz", "randibaaz", "chinal", "chinnal",
    "chutiya", "chutiye", "chutye", "chutya", "chutiyapa", "chutmarika", "chutmarike",
    "madarchod", "madarchodh", "maderchod", "madarxhod", "madrchod", "madarchodo",
    "behenchod", "bhenchod", "bhenchodd", "behanchod", "bhenchodon", "bhenkelode", "bhenkeloda",
    "harami", "haraami", "harramzada", "haramzada", "haramzade", "haramkhor",
    "kameena", "kamina", "kamine", "kameene",
    "kutta", "kutti", "kutiya", "kutte", "kutto",
    "suar", "bhadva", "bhadwa", "bhadwe", "hijra", "hijda", "chhakka",
    "saala", "saale",

    # Sexual acts & vulgar verbs
    "chod", "choda", "chodna", "chodne", "chudo", "chudai", "chudwana", "chudvaye", "chudaye", "chudao", "chudwao",
    "chus", "chuso", "chusna", "chusta", "chusti", "chuste",
    "muth", "mutth", "muthal", "mutthal",
}

# Comprehensive dictionary of English vulgarities, curses, adult and hate terms
ENGLISH_EXPLICIT_WORDS = {
    # Pornographic & adult explicit terms
    "porn", "porno", "pornography", "xxx", "nsfw", "hentai", "nude", "nudes",
    "nudity", "naked", "sex", "sexy", "boobs", "tits", "vagina", "penis",
    "cock", "dick", "pussy", "asshole", "blowjob", "handjob", "cum", "masturbate",
    "masturbation", "erotic", "stripper", "milf", "dildo", "slut",
    "whore", "escort", "onlyfans", "leakeds", "camgirl", "incest",

    # Swearing, profanity & curses
    "fuck", "fucker", "fucking", "fucked", "fuckoff", "motherfucker", "motherfucking", "fuckhead", "fucks",
    "bitch", "bitches", "bitching", "bitchy",
    "cunt", "cunts",
    "dickhead", "dicks", "cockhead", "cocksucker",
    "assholes", "dumbass", "jackass", "dipshit", "shithead", "bullshit", "shitty",
    "bastard", "bastards",
    "deepthroat", "threesome", "gangbang",

    # Slurs
    "nigger", "nigga", "faggot", "retard",
}

ALL_EXPLICIT_WORDS = HINDI_EXPLICIT_WORDS | ENGLISH_EXPLICIT_WORDS

# Unambiguous stems that should be detected even inside concatenated usernames or handles
UNAMBIGUOUS_STEMS = [
    "chutka", "chootka", "raand", "bhosd", "madarchod", "behenchod", "bhenchod",
    "lauda", "lowde", "lawde", "gaandu", "gandfat", "chutiya",
    "motherfuck", "asshole", "cocksuck", "dickhead", "cunt", "nigger", "faggot",
]

# Regex to normalize obfuscated text:
# Replaces leetspeak: 0->o, 1->i, @->a, $->s, 3->e, etc.
LEET_MAP = str.maketrans({
    "0": "o", "1": "i", "!": "i", "@": "a", "3": "e", "$": "s", "5": "s", "7": "t", "4": "a"
})

# Lazy-loaded NudeNet detector
_nude_detector = None
_detector_lock = Lock()

EXPLICIT_IMAGE_CLASSES = {
    "FEMALE_GENITALIA_EXPOSED",
    "FEMALE_BREAST_EXPOSED",
    "BUTTOCKS_EXPOSED",
    "MALE_GENITALIA_EXPOSED",
    "ANUS_EXPOSED",
}


def get_nude_detector():
    """Lazy loads NudeNet YOLOv8 ONNX model once."""
    global _nude_detector
    with _detector_lock:
        if _nude_detector is None:
            try:
                from nudenet import NudeDetector
                _nude_detector = NudeDetector()
            except Exception as exc:
                raise HTTPException(503, "Image checks unavailable. Try again later.") from exc
    return _nude_detector


def is_explicit_text(text: str | None) -> tuple[bool, str | None]:
    """
    Scans text for profanity, abusive cuss words (Hindi / English),
    and 18+ explicit, adult, or pornographic content.
    Returns (is_explicit, matched_word).
    """
    if not text or not text.strip():
        return False, None

    # Step 1: Clean and lowercase
    raw = text.lower()

    # Step 2: Remove zero-width spaces and non-printable characters
    cleaned = re.sub(r"[\u200B-\u200D\uFEFF]", "", raw)

    # Step 3: De-obfuscate leetspeak
    deobfuscated = cleaned.translate(LEET_MAP)

    # Step 4: Tokenize words by alphanumeric boundaries (handles underscores, spaces, hyphens, dots)
    tokens = set(re.findall(r"[a-z0-9]+", deobfuscated))

    # Detect spaced single-letter obfuscation (e.g. 'c h u t', 'r_a_a_n_d', 'f - u - c - k')
    spaced_blocks = re.findall(
        r"(?:(?<=[^a-z0-9])|^)[a-z0-9](?:[\s\W_]+[a-z0-9])+(?:(?=[^a-z0-9])|$)",
        deobfuscated
    )
    for block in spaced_blocks:
        collapsed_block = re.sub(r"[\s\W_]+", "", block)
        if len(collapsed_block) >= 3:
            tokens.add(collapsed_block)

    for token in tokens:
        if token in ALL_EXPLICIT_WORDS:
            return True, token
        # Check repeated characters (e.g. chuuuut -> chut, fuuuuck -> fuck)
        collapsed = re.sub(r"(.)\1{2,}", r"\1", token)
        if collapsed in ALL_EXPLICIT_WORDS:
            return True, collapsed
        # Check unambiguous stems within single compound tokens (e.g. "ankurraand", "chutkasaudagar", "motherfucker")
        for stem in UNAMBIGUOUS_STEMS:
            if stem in token:
                return True, stem

    return False, None


def assert_safe_content(text: str | None, content_type: str = "Post") -> None:
    """
    Validates that content does not violate community guidelines (no cuss words, abusive language, or 18+ explicit content).
    Raises HTTPException 400 if explicit or abusive content is found.
    """
    flagged, match = is_explicit_text(text)
    if flagged:
        raise HTTPException(
            status_code=400,
            detail=(
                f"{content_type} rejected: Content violates CampusConnect community guidelines "
                "(profanity, abusive language, or 18+ explicit content is strictly not permitted on this campus network)."
            ),
        )


def is_explicit_image(image_bytes: bytes, threshold: float = 0.40) -> tuple[bool, str | None, float | None]:
    """
    Runs local ONNX visual model to detect 18+ explicit nudity in image bytes.
    Returns (is_explicit, detected_class, confidence_score).
    """
    import numpy as np
    from PIL import ImageSequence

    try:
        with Image.open(io.BytesIO(image_bytes)) as image:
            if image.format not in {"JPEG", "PNG", "WEBP", "GIF"}:
                raise HTTPException(400, "Choose a JPEG, PNG, WEBP or GIF image.")
            detector = get_nude_detector()
            for index, frame in enumerate(ImageSequence.Iterator(image), start=1):
                if index * frame.width * frame.height > 25_000_000 or index > 100:
                    raise HTTPException(400, "Choose a smaller image or shorter animation.")
                pixels = np.asarray(frame.convert("RGB"))[:, :, ::-1]
                try:
                    detections = detector.detect(pixels)
                except Exception as exc:
                    raise HTTPException(503, "Image checks unavailable. Try again later.") from exc
                for item in detections:
                    cls = item.get("class")
                    score = float(item.get("score", 0.0))
                    if cls in EXPLICIT_IMAGE_CLASSES and score >= threshold:
                        return True, cls, score
    except (ValueError, OSError, Image.DecompressionBombError) as exc:
        raise HTTPException(400, "Cannot read this image. Choose a valid photo.") from exc
    return False, None, None


def assert_safe_image(image_bytes: bytes, filename: str = "Image") -> None:
    """
    Scans image bytes for 18+ explicit nudity before cloud upload.
    Raises HTTPException 400 if explicit nudity is detected.
    """
    is_explicit, cls, score = is_explicit_image(image_bytes)
    if is_explicit:
        cls_clean = cls.replace("_", " ").lower() if cls else "explicit content"
        raise HTTPException(
            status_code=400,
            detail=(
                f"Photo rejected: '{filename}' contains 18+ explicit or adult content ({cls_clean}). "
                "Uploading adult or sexually explicit media is strictly prohibited on CampusConnect."
            ),
        )

