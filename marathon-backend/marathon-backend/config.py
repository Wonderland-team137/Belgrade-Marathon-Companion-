from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    overpass_urls: str = (
        "https://overpass-api.de/api/interpreter,"
        "https://overpass.kumi.systems/api/interpreter"
    )
    overpass_timeout_s: float = 30.0
    cache_ttl_s: int = 600

    data_source: str = "overpass"  # "overpass" for live data, "sample" for local test data
    sample_data_path: str = "data/sample_places.json"

    rate_limit_per_minute: int = 30
    cors_origins: str = "http://localhost:5500,http://127.0.0.1:5500"

    @property
    def overpass_url_list(self) -> list[str]:
        return [u.strip() for u in self.overpass_urls.split(",") if u.strip()]

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
