from app.core.config import Settings


def test_frontend_urls_are_parsed_as_a_comma_separated_list() -> None:
    settings = Settings(
        frontend_url="http://legacy.example",
        frontend_urls="https://app.example, https://admin.example/",
    )

    assert settings.allowed_origins == (
        "https://app.example",
        "https://admin.example",
    )


def test_frontend_url_remains_supported() -> None:
    settings = Settings(frontend_url="https://app.example")

    assert settings.allowed_origins == ("https://app.example",)
