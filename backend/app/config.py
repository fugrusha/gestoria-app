from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://gestoria:gestoria@localhost:5432/gestoria"
    secret_key: str = "change-me"
    access_token_expire_minutes: int = 60 * 24

    telegram_bot_token: str | None = None
    anthropic_api_key: str | None = None


settings = Settings()
