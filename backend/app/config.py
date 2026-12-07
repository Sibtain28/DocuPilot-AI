from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    groq_api_key: str = ""
    groq_model: str = "openai/gpt-oss-120b"
    fastembed_model: str = "BAAI/bge-small-en-v1.5"
    data_dir: Path = Path("/tmp/docupilot_data")
    cors_origins: str = "https://docu-pilot-ai-tan.vercel.app,http://localhost:3000,http://127.0.0.1:3000"
    max_file_size_mb: int = 20

    @property
    def cors_origin_list(self) -> list[str]:
        default_origins = [
            "https://docu-pilot-ai-tan.vercel.app",
            "http://localhost:3000",
            "http://127.0.0.1:3000",
        ]
        env_origins = [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]
        if "*" in env_origins:
            return ["*"]
        merged = list(dict.fromkeys([*default_origins, *env_origins]))
        return merged


settings = Settings()
settings.data_dir.mkdir(parents=True, exist_ok=True)
