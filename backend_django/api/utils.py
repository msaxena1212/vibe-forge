def is_valid_email(email: str) -> bool:
    if not email or "@" not in email:
        return False  # invalid email

    temp_domains = {
        "mailinator.com",
        "tempmail.com",
        "10minutemail.com",
        "guerrillamail.com",
        "yopmail.com",
        "dispostable.com",
        "trashmail.com",
        "fakeinbox.com",
        "getnada.com",
        "temp-mail.org",
        "sharklasers.com",
        "throwawaymail.com",
        "maildrop.cc",
        "mintemail.com",
        "moakt.com",
    }

    domain = email.split("@")[-1].lower()
    return domain not in temp_domains



def is_elitemindz_email(email: str) -> bool:
    if not email:
        return False

    email = email.strip().lower()
    return email.endswith("@elitemindz.co")
